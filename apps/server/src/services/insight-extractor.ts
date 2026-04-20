import { prisma } from "@kit-pulse/database";
import { AIService } from "@kit-pulse/ai-core";

export async function extractInsightsFromInterview(
  interviewId: string,
  ai: AIService
): Promise<{ insightsCount: number; themesCount: number }> {
  const interview = await prisma.interview.findUnique({
    where: { id: interviewId },
    include: {
      study: true,
      transcript: { include: { segments: { orderBy: { startTime: "asc" } } } },
    },
  });

  if (!interview) throw new Error("Interview not found");
  if (!interview.transcript?.segments?.length) {
    throw new Error("No transcript segments available");
  }

  const transcriptText = interview.transcript.segments
    .map((s) => `[${s.speaker}]: ${s.text}`)
    .join("\n");

  const response = await ai.chat([
    {
      role: "system",
      content: `Você é um analista de pesquisa qualitativa. Analise transcrições de entrevistas e extraia insights acionáveis.

Responda APENAS com JSON válido:
{
  "insights": [
    {
      "title": "Título conciso do insight",
      "content": "Descrição detalhada do insight",
      "evidence": "Evidência da transcrição que suporta",
      "quotes": ["Citação direta relevante 1", "Citação 2"],
      "sentiment": "positive|negative|neutral|mixed",
      "importance": 1-5,
      "themeSuggestion": "Nome do tema sugerido"
    }
  ],
  "themes": [
    {
      "name": "Nome do tema",
      "description": "Descrição do tema"
    }
  ],
  "summary": "Resumo geral da entrevista em 2-3 parágrafos"
}`,
    },
    {
      role: "user",
      content: `Analise esta entrevista do estudo "${interview.study.title}":

Objetivo do estudo: ${interview.study.objective || "Não especificado"}

Transcrição:
${transcriptText}

Extraia os insights mais relevantes, agrupe em temas, e forneça um resumo.`,
    },
  ]);

  const clean = response.content
    .replace(/```json\n?/g, "")
    .replace(/```\n?/g, "")
    .trim();
  const parsed = JSON.parse(clean);

  const existingThemes = await prisma.insightTheme.findMany({
    where: { studyId: interview.studyId },
  });
  const themeMap = new Map<string, string>(
    existingThemes.map((t) => [t.name, t.id])
  );

  for (const theme of parsed.themes || []) {
    if (!themeMap.has(theme.name)) {
      const created = await prisma.insightTheme.create({
        data: {
          studyId: interview.studyId,
          name: theme.name,
          description: theme.description,
        },
      });
      themeMap.set(theme.name, created.id);
    }
  }

  for (const insight of parsed.insights || []) {
    await prisma.insight.create({
      data: {
        studyId: interview.studyId,
        interviewId: interview.id,
        themeId: insight.themeSuggestion
          ? themeMap.get(insight.themeSuggestion) || null
          : null,
        title: insight.title,
        content: insight.content,
        evidence: insight.evidence,
        quotes: insight.quotes,
        sentiment: insight.sentiment,
        importance: insight.importance || 0,
      },
    });
  }

  return {
    insightsCount: parsed.insights?.length || 0,
    themesCount: parsed.themes?.length || 0,
  };
}
