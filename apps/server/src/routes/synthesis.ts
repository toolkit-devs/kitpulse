import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { AIService } from "@kit-pulse/ai-core";
import { authenticate, AuthRequest, verifyStudyOwnership } from "../middleware/auth";
import { z } from "zod";

export const synthesisRouter = Router();
synthesisRouter.use(authenticate);

function getAIService(): AIService | null {
  const openaiKey = process.env.OPENAI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (!openaiKey && !anthropicKey) return null;
  return new AIService({
    defaultProvider: openaiKey ? "openai" : "anthropic",
    openai: openaiKey ? { apiKey: openaiKey } : undefined,
    anthropic: anthropicKey ? { apiKey: anthropicKey } : undefined,
  });
}

// Obter síntese de um estudo
synthesisRouter.get("/:studyId", async (req: AuthRequest, res) => {
  try {
    const study = await verifyStudyOwnership(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const synthesis = await prisma.studySynthesis.findUnique({
      where: { studyId: req.params.studyId as string },
    });
    if (!synthesis) {
      res.status(404).json({ success: false, error: "Síntese não encontrada" });
      return;
    }
    res.json({ success: true, data: synthesis });
  } catch (error) {
    console.error("Get synthesis error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Gerar síntese cruzada de todas as entrevistas de um estudo
synthesisRouter.post("/generate", async (req: AuthRequest, res) => {
  try {
    const { studyId } = z.object({ studyId: z.string() }).parse(req.body);
    const study = await verifyStudyOwnership(studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    console.log(`[Synthesis] Generating for study ${studyId}, user ${req.userId}`);
    const ai = getAIService();

    if (!ai) {
      console.log("[Synthesis] AI not configured");
      res.status(400).json({
        success: false,
        error: "IA não configurada. Verifique as configurações do servidor.",
      });
      return;
    }

    const studyData = await prisma.study.findFirst({
      where: { id: studyId, createdById: req.userId },
      include: {
        interviews: {
          where: { status: "COMPLETED" },
          include: {
            transcript: { include: { segments: { orderBy: { startTime: "asc" } } } },
          },
        },
        insights: { include: { theme: true } },
        insightThemes: true,
      },
    });

    if (!studyData) {
      console.log(`[Synthesis] Study not found: ${studyId}`);
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    console.log(`[Synthesis] Study "${studyData.title}": ${studyData.interviews.length} completed interviews, ${studyData.insights.length} insights`);

    if (studyData.interviews.length === 0) {
      const allInterviews = await prisma.interview.findMany({
        where: { studyId },
        select: { id: true, status: true, participantName: true },
      });
      console.log(`[Synthesis] No COMPLETED interviews. All interviews:`, allInterviews.map(i => `${i.participantName}(${i.status})`).join(", "));
      res.status(400).json({
        success: false,
        error: `Nenhuma entrevista concluída nesta pesquisa. ${allInterviews.length > 0 ? `Encontradas ${allInterviews.length} entrevistas com status: ${allInterviews.map(i => i.status).join(", ")}` : "Nenhuma entrevista encontrada."}`,
      });
      return;
    }

    let dataContext = "";

    for (const interview of studyData.interviews) {
      dataContext += `\n--- Entrevista: ${interview.participantName} ---\n`;
      if (interview.transcript?.segments?.length) {
        for (const seg of interview.transcript.segments) {
          dataContext += `[${seg.speaker}]: ${seg.text}\n`;
        }
      }
    }

    if (studyData.insights.length > 0) {
      dataContext += "\n=== INSIGHTS JÁ EXTRAÍDOS ===\n";
      for (const insight of studyData.insights) {
        const quotes = insight.quotes as string[] | null;
        dataContext += `- [${insight.theme?.name || "N/A"}] ${insight.title}: ${insight.content}`;
        if (quotes?.length) dataContext += ` | Citações: ${quotes.join("; ")}`;
        dataContext += "\n";
      }
    }

    const response = await ai.chat([
      {
        role: "system",
        content: `Você é um diretor de pesquisa sênior realizando uma síntese cruzada de múltiplas entrevistas qualitativas.

Analise TODAS as entrevistas e insights e produza uma síntese consolidada que identifique padrões entre participantes.

Responda APENAS com JSON válido:
{
  "executiveSummary": "Resumo executivo de 3-5 parágrafos. Linguagem de relatório executivo C-level. Comece com a conclusão principal, depois detalhe as descobertas mais relevantes, e termine com as implicações estratégicas.",
  "keyFindings": [
    {
      "title": "Descoberta principal",
      "description": "Descrição detalhada",
      "prevalence": "Ex: 4 de 6 participantes",
      "evidence": ["Citação 1", "Citação 2"],
      "implication": "Implicação para o negócio"
    }
  ],
  "recommendations": [
    {
      "title": "Recomendação acionável",
      "description": "Detalhamento da recomendação",
      "priority": "high|medium|low",
      "basedOn": "Quais descobertas sustentam esta recomendação"
    }
  ],
  "contradictions": [
    {
      "description": "Descrição da contradição ou tensão encontrada",
      "participants": ["Nome1", "Nome2"],
      "implication": "O que isso pode significar"
    }
  ]
}`,
      },
      {
        role: "user",
        content: `Faça a síntese cruzada do estudo "${studyData.title}":

Objetivo: ${studyData.objective || "N/A"}
Total de entrevistas: ${studyData.interviews.length}
Participantes: ${studyData.interviews.map((i) => i.participantName).join(", ")}

${dataContext}`,
      },
    ], { maxTokens: 4096 });

    console.log(`[Synthesis] AI response received (${response.content.length} chars)`);

    let parsed;
    try {
      const clean = response.content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      parsed = JSON.parse(clean);
    } catch (parseErr) {
      console.error("[Synthesis] JSON parse error:", parseErr, "Raw content:", response.content.substring(0, 500));
      res.status(500).json({ success: false, error: "Erro ao processar resposta da IA. Tente novamente." });
      return;
    }

    const synthesis = await prisma.studySynthesis.upsert({
      where: { studyId },
      update: {
        executiveSummary: parsed.executiveSummary,
        keyFindings: parsed.keyFindings,
        recommendations: parsed.recommendations,
        contradictions: parsed.contradictions,
        metadata: {
          totalInterviews: studyData.interviews.length,
          totalInsights: studyData.insights.length,
          totalThemes: studyData.insightThemes.length,
          generatedAt: new Date().toISOString(),
        },
      },
      create: {
        studyId,
        executiveSummary: parsed.executiveSummary,
        keyFindings: parsed.keyFindings,
        recommendations: parsed.recommendations,
        contradictions: parsed.contradictions,
        metadata: {
          totalInterviews: studyData.interviews.length,
          totalInsights: studyData.insights.length,
          totalThemes: studyData.insightThemes.length,
          generatedAt: new Date().toISOString(),
        },
      },
    });

    res.json({ success: true, data: synthesis });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Generate synthesis error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar síntese" });
  }
});
