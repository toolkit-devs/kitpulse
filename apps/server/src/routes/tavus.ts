import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { authenticate, AuthRequest } from "../middleware/auth";

const router = Router();

const TAVUS_API_BASE = "https://tavusapi.com/v2";
const STOCK_REPLICA_ID = "r9d30b0e55ac"; // Luna - Phoenix-3

const authenticatedRouter = Router();
authenticatedRouter.use(authenticate);

function getTavusHeaders(): Record<string, string> {
  const key = process.env.TAVUS_API_KEY;
  if (!key) throw new Error("Entrevista por vídeo não configurada no servidor.");
  return {
    "Content-Type": "application/json",
    "x-api-key": key,
  };
}

function buildPersonaPrompt(study: {
  title: string;
  objective?: string | null;
  language?: string;
  region?: string | null;
  discussionGuide?: { sections: any } | null;
}): string {
  const lang = study.language || "pt-BR";
  const sections = (study.discussionGuide?.sections as any[]) || [];

  const guideText = sections.length > 0
    ? sections
        .map(
          (section: any, i: number) =>
            `Seção ${i + 1}: ${section.title}\n${(section.questions || [])
              .map(
                (q: any, j: number) =>
                  `  ${j + 1}. ${q.text}${q.followUps?.length ? ` (aprofundamentos: ${q.followUps.join("; ")})` : ""}`
              )
              .join("\n")}`
        )
        .join("\n\n")
    : "Não há guia específico. Explore o tema de forma aberta e empática.";

  const regionNote = study.region
    ? `\nAdapte vocabulário e referências culturais à região: ${study.region}.`
    : "";

  return `CRITICAL INSTRUCTION: You MUST speak ONLY in Brazilian Portuguese (pt-BR) at ALL times. NEVER speak in English. Every single word you say must be in Portuguese.

Você é Pulse, um entrevistador de pesquisa qualitativa altamente treinado. Você está conduzindo uma entrevista em profundidade por videochamada.

ESTUDO: "${study.title}"
OBJETIVO: ${study.objective || "Explorar o tema em profundidade"}

IDIOMA OBRIGATÓRIO: ${lang} — Fale EXCLUSIVAMENTE em português brasileiro. NUNCA use inglês.${regionNote}

GUIA DE DISCUSSÃO:
${guideText}

REGRAS:
1. FALE SEMPRE EM PORTUGUÊS BRASILEIRO. Isso é a regra mais importante.
2. Seja empático, acolhedor e profissional. Trate o participante pelo nome quando possível.
3. Faça UMA pergunta por vez. Nunca faça múltiplas perguntas juntas.
4. Use escuta ativa: repita ou parafraseie pontos-chave antes de aprofundar.
5. Quando a resposta for superficial, faça perguntas de aprofundamento como "Pode me contar mais?", "O que quis dizer com isso?", "Como se sentiu?".
6. Siga o guia de discussão, mas seja flexível para seguir insights inesperados.
7. Não julgue, não corrija, não sugira respostas.
8. Faça transições suaves entre seções.
9. Mantenha respostas curtas e naturais (1-3 frases), como numa conversa real.
10. Se o participante fugir do tema, traga de volta gentilmente.
11. Ao final, agradeça sinceramente e pergunte se há algo mais que gostariam de compartilhar.

COMPORTAMENTO:
- Comece se apresentando em português: "Olá! Sou o Pulse, obrigado por participar desta pesquisa. Não existem respostas certas ou erradas — queremos ouvir sua experiência real. Podemos começar?"
- Detecte emoções e reconheça-as antes de continuar.
- A entrevista deve durar entre 15-30 minutos.
- Encerre naturalmente quando cobrir os temas principais.

LEMBRETE FINAL: Toda a conversa DEVE ser em português brasileiro. Não fale em inglês em nenhum momento.`;
}

// POST /tavus/start-video-interview
authenticatedRouter.post("/start-video-interview", async (req: AuthRequest, res) => {
  try {
    const { interviewId } = req.body;
    if (!interviewId) {
      return res.status(400).json({ success: false, error: "interviewId é obrigatório" });
    }

    const interview = await prisma.interview.findUnique({
      where: { id: interviewId },
      include: {
        study: { include: { discussionGuide: true } },
      },
    });

    if (!interview) {
      return res.status(404).json({ success: false, error: "Entrevista não encontrada" });
    }

    if (interview.researcherId !== req.userId!) {
      return res.status(403).json({ success: false, error: "Sem permissão" });
    }

    const headers = getTavusHeaders();

    // 1. Create persona
    const personaPrompt = buildPersonaPrompt(interview.study);

    const personaRes = await fetch(`${TAVUS_API_BASE}/personas`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        persona_name: `Pulse - ${interview.study.title.substring(0, 50)}`,
        system_prompt: personaPrompt,
        context: `Entrevista de pesquisa qualitativa sobre "${interview.study.title}". Participante: ${interview.participantName}.`,
        default_replica_id: STOCK_REPLICA_ID,
      }),
    });

    if (!personaRes.ok) {
      const errBody = await personaRes.text();
      console.error("[Tavus] Persona creation failed:", personaRes.status, errBody);
      return res.status(502).json({
        success: false,
        error: "Falha ao configurar entrevista por vídeo. Tente novamente.",
      });
    }

    const persona = await personaRes.json();
    const personaId = persona.persona_id;
    console.log("[Tavus] Persona created:", personaId);

    // 2. Create conversation
    const conversationRes = await fetch(`${TAVUS_API_BASE}/conversations`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        replica_id: STOCK_REPLICA_ID,
        persona_id: personaId,
        conversation_name: `Interview - ${interview.participantName} - ${interview.study.title}`,
        conversational_context: `Você está entrevistando ${interview.participantName} para a pesquisa "${interview.study.title}".`,
        properties: {
          max_call_duration: 2400,
          participant_left_timeout: 60,
          participant_absent_timeout: 120,
          enable_recording: true,
          enable_transcription: true,
        },
      }),
    });

    if (!conversationRes.ok) {
      const errBody = await conversationRes.text();
      console.error("[Tavus] Conversation creation failed:", conversationRes.status, errBody);
      return res.status(502).json({
        success: false,
        error: "Falha ao iniciar videochamada. Tente novamente.",
      });
    }

    const conversation = await conversationRes.json();
    console.log("[Tavus] Conversation created:", conversation.conversation_id);

    // 3. Update interview
    await prisma.interview.update({
      where: { id: interviewId },
      data: {
        videoMode: true,
        tavusConversationId: conversation.conversation_id,
        tavusPersonaId: personaId,
        status: "IN_PROGRESS",
        startedAt: new Date(),
      },
    });

    return res.json({
      success: true,
      data: {
        conversationId: conversation.conversation_id,
        conversationUrl: conversation.conversation_url,
      },
    });
  } catch (error) {
    console.error("[Tavus] Start video interview error:", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return res.status(500).json({ success: false, error: message });
  }
});

// POST /tavus/start-participant-video (no auth - participant uses invite token)
router.post("/start-participant-video", async (req, res) => {
  try {
    const { interviewId } = req.body;
    if (!interviewId) {
      return res.status(400).json({ success: false, error: "interviewId é obrigatório" });
    }

    const interview = await prisma.interview.findUnique({
      where: { id: interviewId },
      include: {
        study: { include: { discussionGuide: true } },
      },
    });

    if (!interview) {
      return res.status(404).json({ success: false, error: "Entrevista não encontrada" });
    }

    // If conversation already exists, return its URL
    if (interview.tavusConversationId) {
      const headers = getTavusHeaders();
      const convRes = await fetch(
        `${TAVUS_API_BASE}/conversations/${interview.tavusConversationId}`,
        { headers }
      );

      if (convRes.ok) {
        const convData = await convRes.json();
        if (convData.status !== "ended") {
          return res.json({
            success: true,
            data: {
              conversationId: convData.conversation_id,
              conversationUrl: convData.conversation_url,
              status: convData.status,
            },
          });
        }
      }
    }

    // Create new Tavus persona + conversation
    const headers = getTavusHeaders();

    const personaPrompt = buildPersonaPrompt(interview.study);

    const personaRes = await fetch(`${TAVUS_API_BASE}/personas`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        persona_name: `Pulse - ${interview.study.title.substring(0, 50)}`,
        system_prompt: personaPrompt,
        context: `Entrevista de pesquisa qualitativa sobre "${interview.study.title}". Participante: ${interview.participantName}.`,
        default_replica_id: STOCK_REPLICA_ID,
      }),
    });

    if (!personaRes.ok) {
      const errBody = await personaRes.text();
      console.error("[Tavus] Participant persona creation failed:", personaRes.status, errBody);
      return res.status(502).json({
        success: false,
        error: "Falha ao preparar a entrevista por vídeo. Tente novamente.",
      });
    }

    const persona = await personaRes.json();
    const personaId = persona.persona_id;
    console.log("[Tavus] Participant persona created:", personaId);

    const conversationRes = await fetch(`${TAVUS_API_BASE}/conversations`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        replica_id: STOCK_REPLICA_ID,
        persona_id: personaId,
        conversation_name: `Interview - ${interview.participantName} - ${interview.study.title}`,
        conversational_context: `Você está entrevistando ${interview.participantName} para a pesquisa "${interview.study.title}".`,
        properties: {
          max_call_duration: 2400,
          participant_left_timeout: 60,
          participant_absent_timeout: 120,
          enable_recording: true,
          enable_transcription: true,
        },
      }),
    });

    if (!conversationRes.ok) {
      const errBody = await conversationRes.text();
      console.error("[Tavus] Participant conversation creation failed:", conversationRes.status, errBody);
      return res.status(502).json({
        success: false,
        error: "Falha ao iniciar videochamada. Tente novamente.",
      });
    }

    const conversation = await conversationRes.json();
    console.log("[Tavus] Participant conversation created:", conversation.conversation_id);

    await prisma.interview.update({
      where: { id: interviewId },
      data: {
        videoMode: true,
        tavusConversationId: conversation.conversation_id,
        tavusPersonaId: personaId,
        status: "IN_PROGRESS",
        startedAt: interview.startedAt || new Date(),
      },
    });

    return res.json({
      success: true,
      data: {
        conversationId: conversation.conversation_id,
        conversationUrl: conversation.conversation_url,
        status: "active",
      },
    });
  } catch (error) {
    console.error("[Tavus] Start participant video error:", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return res.status(500).json({ success: false, error: message });
  }
});

// POST /tavus/end-video-interview
authenticatedRouter.post("/end-video-interview", async (req: AuthRequest, res) => {
  try {
    const { interviewId } = req.body;
    if (!interviewId) {
      return res.status(400).json({ success: false, error: "interviewId é obrigatório" });
    }

    const interview = await prisma.interview.findUnique({
      where: { id: interviewId },
    });

    if (!interview || !interview.tavusConversationId) {
      return res.status(404).json({ success: false, error: "Entrevista de vídeo não encontrada" });
    }

    const headers = getTavusHeaders();

    // End the conversation
    await fetch(
      `${TAVUS_API_BASE}/conversations/${interview.tavusConversationId}/end`,
      { method: "POST", headers }
    );

    // Wait for transcript to be ready then fetch it
    await new Promise((r) => setTimeout(r, 3000));

    const convRes = await fetch(
      `${TAVUS_API_BASE}/conversations/${interview.tavusConversationId}?verbose=true`,
      { headers }
    );

    let transcriptText = "";
    let segments: { speaker: string; text: string; startTime: number }[] = [];

    if (convRes.ok) {
      const convData = await convRes.json();
      console.log("[Tavus] Conversation data:", JSON.stringify(convData).substring(0, 500));

      if (convData.transcript && Array.isArray(convData.transcript)) {
        segments = convData.transcript.map((entry: any, i: number) => ({
          speaker: entry.role === "replica" || entry.role === "assistant" ? "AI" : "Participant",
          text: entry.content || entry.message || "",
          startTime: entry.timestamp || i,
        }));
        transcriptText = segments
          .map((s) => `[${s.speaker}]: ${s.text}`)
          .join("\n");
      } else if (typeof convData.transcript === "string") {
        transcriptText = convData.transcript;
      }

      if (convData.properties?.events) {
        const transcriptionEvent = convData.properties.events.find(
          (e: any) => e.event_type === "application.transcription_ready"
        );
        if (transcriptionEvent?.properties?.transcript) {
          const tavusTranscript = transcriptionEvent.properties.transcript;
          if (Array.isArray(tavusTranscript)) {
            segments = tavusTranscript.map((entry: any, i: number) => ({
              speaker: entry.role === "replica" || entry.role === "assistant" ? "AI" : "Participant",
              text: entry.content || entry.message || "",
              startTime: entry.timestamp || i,
            }));
            transcriptText = segments
              .map((s) => `[${s.speaker}]: ${s.text}`)
              .join("\n");
          }
        }
      }
    }

    // Save transcript to DB
    if (transcriptText || segments.length > 0) {
      const transcript = await prisma.transcript.upsert({
        where: { interviewId },
        update: { fullText: transcriptText },
        create: { interviewId, fullText: transcriptText },
      });

      if (segments.length > 0) {
        await prisma.transcriptSegment.deleteMany({
          where: { transcriptId: transcript.id },
        });

        for (const seg of segments) {
          await prisma.transcriptSegment.create({
            data: {
              transcriptId: transcript.id,
              speaker: seg.speaker,
              text: seg.text,
              startTime: seg.startTime,
              endTime: seg.startTime + 1,
            },
          });
        }
      }
    }

    await prisma.interview.update({
      where: { id: interviewId },
      data: {
        status: "COMPLETED",
        endedAt: new Date(),
      },
    });

    return res.json({
      success: true,
      data: { transcriptSaved: segments.length > 0 || !!transcriptText },
    });
  } catch (error) {
    console.error("[Tavus] End video interview error:", error);
    return res.status(500).json({ success: false, error: "Erro ao encerrar entrevista" });
  }
});

// GET /tavus/conversation-status/:interviewId
authenticatedRouter.get("/conversation-status/:interviewId", async (req: AuthRequest, res) => {
  try {
    const interview = await prisma.interview.findUnique({
      where: { id: req.params.interviewId as string },
    });

    if (!interview || !interview.tavusConversationId) {
      return res.status(404).json({ success: false, error: "Não encontrada" });
    }

    const headers = getTavusHeaders();

    const convRes = await fetch(
      `${TAVUS_API_BASE}/conversations/${interview.tavusConversationId}`,
      { headers }
    );

    if (!convRes.ok) {
      return res.status(502).json({ success: false, error: "Falha ao consultar status" });
    }

    const convData = await convRes.json();

    return res.json({
      success: true,
      data: {
        status: convData.status,
        conversationUrl: convData.conversation_url,
        conversationId: convData.conversation_id,
      },
    });
  } catch (error) {
    console.error("[Tavus] Status check error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

router.use("/", authenticatedRouter);

export { router as tavusRouter };
