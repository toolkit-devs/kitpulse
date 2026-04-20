import { prisma } from "@kit-pulse/database";
import { AIService } from "@kit-pulse/ai-core";
import {
  buildModerationMessages,
  buildOpeningMessage,
  parseModerationResponse,
  type ModerationContext,
} from "@kit-pulse/ai-core";

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
  metadata?: { emotionDetected?: string };
}

export class InterviewSession {
  private interviewId: string;
  private ai: AIService;
  private transcript: TranscriptEntry[] = [];
  private moderationContext: ModerationContext | null = null;
  private currentSectionIndex = 0;
  private currentQuestionIndex = 0;
  private isActive = false;

  constructor(interviewId: string, ai: AIService) {
    this.interviewId = interviewId;
    this.ai = ai;
  }

  async initialize(): Promise<string> {
    const interview = await prisma.interview.findUnique({
      where: { id: this.interviewId },
      include: {
        study: {
          include: { discussionGuide: true },
        },
      },
    });

    if (!interview) throw new Error("Interview not found");

    let sections = ((interview.study.discussionGuide?.sections as any[]) || []);

    if (sections.length === 0) {
      console.log(`[interview] No guide found for study "${interview.study.title}", auto-generating...`);
      sections = await this.autoGenerateGuide(
        interview.study.id,
        interview.study.title,
        interview.study.objective || "",
        interview.study.brief || ""
      );
    }

    this.moderationContext = {
      studyTitle: interview.study.title,
      studyObjective: interview.study.objective || "",
      discussionGuide: sections.map((s: any) => ({
        title: s.title,
        questions: s.questions.map((q: any) => ({
          text: q.text,
          type: q.type,
          followUps: q.followUps,
        })),
      })),
      transcriptSoFar: [],
      currentSectionIndex: 0,
      currentQuestionIndex: 0,
      participantName: interview.participantName,
      language: interview.study.language,
      region: interview.study.region ?? undefined,
    };

    this.isActive = true;

    await prisma.interview.update({
      where: { id: this.interviewId },
      data: { status: "IN_PROGRESS", startedAt: new Date() },
    });

    await prisma.transcript.upsert({
      where: { interviewId: this.interviewId },
      update: {},
      create: { interviewId: this.interviewId },
    });

    const openingMessage = buildOpeningMessage(this.moderationContext);
    this.addToTranscript("AI", openingMessage);

    return openingMessage;
  }

  async resume(): Promise<TranscriptEntry[]> {
    const interview = await prisma.interview.findUnique({
      where: { id: this.interviewId },
      include: {
        study: { include: { discussionGuide: true } },
        transcript: {
          include: { segments: { orderBy: { startTime: "asc" } } },
        },
      },
    });

    if (!interview) throw new Error("Interview not found");

    let sections = ((interview.study.discussionGuide?.sections as any[]) || []);

    if (sections.length === 0) {
      console.log(`[interview-resume] No guide found, auto-generating...`);
      sections = await this.autoGenerateGuide(
        interview.study.id,
        interview.study.title,
        interview.study.objective || "",
        interview.study.brief || ""
      );
    }

    this.moderationContext = {
      studyTitle: interview.study.title,
      studyObjective: interview.study.objective || "",
      discussionGuide: sections.map((s: any) => ({
        title: s.title,
        questions: s.questions.map((q: any) => ({
          text: q.text,
          type: q.type,
          followUps: q.followUps,
        })),
      })),
      transcriptSoFar: [],
      currentSectionIndex: 0,
      currentQuestionIndex: 0,
      participantName: interview.participantName,
      language: interview.study.language,
      region: interview.study.region ?? undefined,
    };

    this.isActive = true;

    if (interview.transcript?.segments?.length) {
      const baseTime = Date.now();
      for (const seg of interview.transcript.segments) {
        this.transcript.push({
          speaker: seg.speaker,
          text: seg.text,
          timestamp: baseTime + seg.startTime * 1000,
          ...(seg.metadata && typeof seg.metadata === "object" && "emotionDetected" in seg.metadata
            ? { metadata: { emotionDetected: (seg.metadata as { emotionDetected?: string }).emotionDetected } }
            : {}),
        });
      }

      const participantCount = this.transcript.filter(
        (t) => t.speaker === "Participant"
      ).length;
      this.estimateGuidePosition(participantCount);
    }

    if (this.transcript.length === 0) {
      const openingMessage = buildOpeningMessage(this.moderationContext);
      this.addToTranscript("AI", openingMessage);
    }

    await prisma.interview.update({
      where: { id: this.interviewId },
      data: { status: "IN_PROGRESS" },
    });

    return this.transcript;
  }

  private estimateGuidePosition(participantResponses: number) {
    if (!this.moderationContext) return;

    let count = 0;
    for (let s = 0; s < this.moderationContext.discussionGuide.length; s++) {
      const section = this.moderationContext.discussionGuide[s];
      for (let q = 0; q < section.questions.length; q++) {
        if (count >= participantResponses) {
          this.currentSectionIndex = s;
          this.currentQuestionIndex = q;
          return;
        }
        count++;
      }
    }

    const lastSection = this.moderationContext.discussionGuide.length - 1;
    if (lastSection >= 0) {
      this.currentSectionIndex = lastSection;
      this.currentQuestionIndex =
        this.moderationContext.discussionGuide[lastSection].questions.length - 1;
    }
  }

  async processParticipantResponse(text: string): Promise<{ response: string; shouldEnd: boolean }> {
    if (!this.isActive || !this.moderationContext) {
      throw new Error("Session not active");
    }

    this.addToTranscript("Participant", text);

    this.moderationContext.transcriptSoFar = this.transcript.slice(0, -1).map((t) => ({
      speaker: t.speaker,
      text: t.text,
    }));
    this.moderationContext.currentSectionIndex = this.currentSectionIndex;
    this.moderationContext.currentQuestionIndex = this.currentQuestionIndex;

    const messages = buildModerationMessages(this.moderationContext, text);

    try {
      const response = await this.ai.chat(messages, { temperature: 0.7, maxTokens: 800 });
      const parsed = parseModerationResponse(response.content);
      this.addToTranscript("AI", parsed.response, {
        emotionDetected: parsed.emotionDetected,
      });

      if (parsed.shouldEnd) {
        console.log(`[interview] AI decided to end interview ${this.interviewId}`);
        return { response: parsed.response, shouldEnd: true };
      }

      if (parsed.shouldAdvance) {
        this.advanceGuide();
      }

      const isAtEnd = this.isGuideComplete();
      return { response: parsed.response, shouldEnd: isAtEnd };
    } catch (error) {
      console.error("AI chat error in interview session:", error);
      throw new Error(
        `Falha na resposta da IA: ${error instanceof Error ? error.message : "erro desconhecido"}`
      );
    }
  }

  private isGuideComplete(): boolean {
    if (!this.moderationContext) return false;
    const guide = this.moderationContext.discussionGuide;
    if (guide.length === 0) return false;
    const lastSection = guide.length - 1;
    const lastQuestion = guide[lastSection].questions.length - 1;
    return this.currentSectionIndex >= lastSection && this.currentQuestionIndex >= lastQuestion;
  }

  private addToTranscript(speaker: string, text: string, metadata?: { emotionDetected?: string }) {
    this.transcript.push({
      speaker,
      text,
      timestamp: Date.now(),
      ...(metadata && Object.keys(metadata).length > 0 ? { metadata } : {}),
    });
  }

  private async autoGenerateGuide(
    studyId: string,
    title: string,
    objective: string,
    brief: string
  ): Promise<any[]> {
    const defaultSections = [
      {
        id: "auto-1",
        title: "Aquecimento",
        description: "Conhecer o participante e criar rapport",
        order: 1,
        questions: [
          { id: "aq-1", text: "Me conte um pouco sobre você e seu dia a dia.", type: "open", followUps: ["O que mais gosta de fazer?"], order: 1 },
          { id: "aq-2", text: `Como foi que você se interessou por ${title.toLowerCase()}?`, type: "open", followUps: [], order: 2 },
        ],
      },
      {
        id: "auto-2",
        title: "Exploração Principal",
        description: "Investigar o tema central do estudo",
        order: 2,
        questions: [
          { id: "ep-1", text: `Qual é a sua experiência com ${title.toLowerCase()}?`, type: "open", followUps: ["Pode dar um exemplo concreto?", "Como isso impacta seu dia a dia?"], order: 1 },
          { id: "ep-2", text: "O que funciona bem e o que poderia melhorar?", type: "probing", followUps: ["Por que você acha isso?"], order: 2 },
          { id: "ep-3", text: "Conte sobre alguma situação marcante relacionada a isso.", type: "probing", followUps: ["Como se sentiu nesse momento?", "O que mudou depois?"], order: 3 },
        ],
      },
      {
        id: "auto-3",
        title: "Aprofundamento",
        description: "Explorar motivações e sentimentos",
        order: 3,
        questions: [
          { id: "ap-1", text: "O que é mais importante para você nesse contexto?", type: "probing", followUps: ["Por quê?"], order: 1 },
          { id: "ap-2", text: "Se pudesse mudar uma coisa, o que seria?", type: "probing", followUps: ["Como você imagina a solução ideal?"], order: 2 },
        ],
      },
      {
        id: "auto-4",
        title: "Fechamento",
        description: "Encerrar a entrevista",
        order: 4,
        questions: [
          { id: "fc-1", text: "Tem algo mais que gostaria de compartilhar sobre o assunto?", type: "closing", followUps: [], order: 1 },
          { id: "fc-2", text: "Como você resumiria o que conversamos hoje em uma frase?", type: "closing", followUps: [], order: 2 },
        ],
      },
    ];

    // Use defaults immediately so the interview starts fast
    console.log("[interview] Using default guide template (instant start)");
    prisma.discussionGuide.upsert({
      where: { studyId },
      update: { sections: defaultSections },
      create: { studyId, sections: defaultSections },
    }).catch((err) => console.error("[interview] Failed to save default guide:", err));

    return defaultSections;
  }

  private advanceGuide() {
    if (!this.moderationContext) return;

    const currentSection =
      this.moderationContext.discussionGuide[this.currentSectionIndex];
    if (!currentSection) return;

    if (this.currentQuestionIndex < currentSection.questions.length - 1) {
      this.currentQuestionIndex++;
    } else if (
      this.currentSectionIndex <
      this.moderationContext.discussionGuide.length - 1
    ) {
      this.currentSectionIndex++;
      this.currentQuestionIndex = 0;
    }
  }

  async end(): Promise<void> {
    this.isActive = false;

    const transcript = await prisma.transcript.findUnique({
      where: { interviewId: this.interviewId },
    });

    if (transcript) {
      await prisma.transcriptSegment.deleteMany({
        where: { transcriptId: transcript.id },
      });

      const startTime = this.transcript[0]?.timestamp || Date.now();

      for (const entry of this.transcript) {
        await prisma.transcriptSegment.create({
          data: {
            transcriptId: transcript.id,
            speaker: entry.speaker,
            text: entry.text,
            startTime: (entry.timestamp - startTime) / 1000,
            endTime: (entry.timestamp - startTime) / 1000 + 1,
            metadata: entry.metadata ?? undefined,
          },
        });
      }

      await prisma.transcript.update({
        where: { id: transcript.id },
        data: {
          fullText: this.transcript
            .map((t) => `[${t.speaker}]: ${t.text}`)
            .join("\n"),
        },
      });
    }

    const startedAt = this.transcript[0]?.timestamp;
    const endedAt = this.transcript[this.transcript.length - 1]?.timestamp;

    await prisma.interview.update({
      where: { id: this.interviewId },
      data: {
        status: "COMPLETED",
        endedAt: new Date(),
        duration: startedAt && endedAt ? Math.round((endedAt - startedAt) / 1000) : null,
      },
    });
  }

  getTranscript() {
    return this.transcript;
  }
}
