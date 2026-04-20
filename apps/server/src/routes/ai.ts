import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { AIService } from "@kit-pulse/ai-core";
import { authenticate, AuthRequest } from "../middleware/auth";
import { extractInsightsFromInterview } from "../services/insight-extractor";
import { z } from "zod";

export const aiRouter = Router();
aiRouter.use(authenticate);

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

const generateGuideSchema = z.object({
  studyId: z.string(),
  brief: z.string().min(1),
  objective: z.string().nullable().optional(),
  numberOfSections: z.number().min(1).max(10).optional(),
});

aiRouter.post("/generate-guide", async (req: AuthRequest, res) => {
  try {
    const body = generateGuideSchema.parse(req.body);
    const ai = getAIService();

    if (!ai) {
      res.status(400).json({
        success: false,
        error: "IA não configurada. Verifique as configurações do servidor.",
      });
      return;
    }

    const numSections = body.numberOfSections || 4;

    const response = await ai.chat([
      {
        role: "system",
        content: `Você é um especialista em pesquisa qualitativa. Gere guias de discussão profissionais para entrevistas em profundidade.

Responda APENAS com JSON válido no formato abaixo, sem texto adicional:
{
  "sections": [
    {
      "id": "section-1",
      "title": "Título da seção",
      "description": "Descrição breve",
      "order": 1,
      "questions": [
        {
          "id": "q-1-1",
          "text": "Pergunta aberta",
          "type": "open",
          "followUps": ["Possível follow-up 1", "Possível follow-up 2"],
          "notes": "Nota para o moderador",
          "order": 1
        }
      ]
    }
  ]
}

Tipos de pergunta: "open" (abertas/exploratórias), "probing" (aprofundamento), "closing" (fechamento).
Cada seção deve ter 2-4 perguntas. Inclua sempre uma seção de aquecimento no início e uma de fechamento no final.`,
      },
      {
        role: "user",
        content: `Gere um guia de discussão com ${numSections} seções para o seguinte estudo:

Brief: ${body.brief}
${body.objective ? `Objetivo: ${body.objective}` : ""}

O guia deve ser adequado para entrevistas em profundidade de 30-45 minutos.`,
      },
    ]);

    let parsed;
    try {
      const cleanContent = response.content
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();
      parsed = JSON.parse(cleanContent);
    } catch {
      res.status(500).json({
        success: false,
        error: "Erro ao processar resposta da IA. Tente novamente.",
      });
      return;
    }

    const guide = await prisma.discussionGuide.upsert({
      where: { studyId: body.studyId },
      update: { sections: parsed.sections },
      create: { studyId: body.studyId, sections: parsed.sections },
    });

    res.json({ success: true, data: guide });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Generate guide error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar guia" });
  }
});

const designStudySchema = z.object({
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  objective: z.string().nullable().optional(),
  decisionContext: z.string().nullable().optional(),
  uncertainties: z.string().nullable().optional(),
  targetAudience: z.array(z.object({
    segment: z.string(),
    criteria: z.string(),
    quota: z.string(),
  })).nullable().optional(),
  hypotheses: z.array(z.object({
    text: z.string(),
    confidence: z.string(),
  })).nullable().optional(),
  region: z.string().nullable().optional(),
});

aiRouter.post("/design-study", async (req: AuthRequest, res) => {
  try {
    const body = designStudySchema.parse(req.body);
    const ai = getAIService();

    if (!ai) {
      res.status(400).json({
        success: false,
        error: "IA não configurada. Verifique as configurações do servidor.",
      });
      return;
    }

    const prompt = `Você é um especialista em pesquisa qualitativa. Com base nas informações abaixo, sugira uma metodologia, um brief e o número recomendado de entrevistas.

Título: ${body.title}
${body.description ? `Descrição: ${body.description}` : ""}
${body.objective ? `Objetivo: ${body.objective}` : ""}
${body.decisionContext ? `Contexto de decisão: ${body.decisionContext}` : ""}
${body.uncertainties ? `Incertezas: ${body.uncertainties}` : ""}
${body.targetAudience?.length ? `Público-alvo: ${JSON.stringify(body.targetAudience)}` : ""}
${body.hypotheses?.length ? `Hipóteses: ${JSON.stringify(body.hypotheses)}` : ""}
${body.region ? `Região/cultura: ${body.region}` : ""}

Responda APENAS com JSON válido no formato abaixo, sem texto adicional:
{
  "methodology": "Descrição da metodologia sugerida",
  "brief": "Brief completo e detalhado para o estudo",
  "suggestedInterviews": número inteiro recomendado de entrevistas (entre 8 e 30)
}`;

    const response = await ai.chat([
      { role: "system", content: "Você é um especialista em pesquisa qualitativa. Responda apenas com JSON válido." },
      { role: "user", content: prompt },
    ]);

    let parsed: { methodology: string; brief: string; suggestedInterviews: number };
    try {
      const cleanContent = response.content
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();
      parsed = JSON.parse(cleanContent);
    } catch {
      res.status(500).json({
        success: false,
        error: "Erro ao processar resposta da IA. Tente novamente.",
      });
      return;
    }

    res.json({
      success: true,
      data: {
        methodology: parsed.methodology || "",
        brief: parsed.brief || "",
        suggestedInterviews: typeof parsed.suggestedInterviews === "number" ? parsed.suggestedInterviews : 12,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Design study error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar design" });
  }
});

const synthesizeSchema = z.object({
  interviewId: z.string(),
});

aiRouter.post("/synthesize", async (req: AuthRequest, res) => {
  try {
    const body = synthesizeSchema.parse(req.body);
    const ai = getAIService();

    if (!ai) {
      res.status(400).json({
        success: false,
        error: "IA não configurada. Verifique as configurações do servidor.",
      });
      return;
    }

    const interview = await prisma.interview.findFirst({
      where: { id: body.interviewId, researcherId: req.userId },
    });

    if (!interview) {
      res.status(404).json({ success: false, error: "Entrevista não encontrada" });
      return;
    }

    const result = await extractInsightsFromInterview(body.interviewId, ai);

    res.json({ success: true, data: result });
  } catch (error) {
    console.error("Synthesize error:", error);
    const msg = error instanceof Error ? error.message : "Erro ao sintetizar insights";
    res.status(500).json({ success: false, error: msg });
  }
});
