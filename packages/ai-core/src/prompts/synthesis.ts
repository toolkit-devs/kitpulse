import type { ChatMessage } from "../types";

export interface SynthesisContext {
  studyTitle: string;
  studyObjective: string;
  transcripts: {
    participantName: string;
    segments: { speaker: string; text: string }[];
  }[];
}

export function buildSynthesisMessages(ctx: SynthesisContext): ChatMessage[] {
  const transcriptTexts = ctx.transcripts
    .map(
      (t) =>
        `--- Entrevista com ${t.participantName} ---\n${t.segments
          .map((s) => `[${s.speaker}]: ${s.text}`)
          .join("\n")}`
    )
    .join("\n\n");

  return [
    {
      role: "system",
      content: `Você é um analista sênior de pesquisa qualitativa com experiência em síntese de dados qualitativos.

Sua tarefa é analisar transcrições de entrevistas em profundidade e produzir uma síntese estruturada de insights.

PRINCÍPIOS:
1. Baseie cada insight em evidências diretas das transcrições.
2. Inclua citações verbatim dos participantes como evidência.
3. Identifique padrões e temas recorrentes entre entrevistas.
4. Classifique os insights por importância (1-5).
5. Identifique sentimentos (positivo, negativo, neutro, misto).
6. Separe fatos de interpretações.
7. Destaque contradições e tensões entre participantes.
8. Sugira implicações práticas para cada insight.

FORMATO DE RESPOSTA (JSON válido):
{
  "summary": "Resumo executivo de 2-3 parágrafos",
  "themes": [
    {
      "name": "Nome do tema",
      "description": "Descrição do tema",
      "prevalence": "Quantos participantes mencionaram (ex: 4 de 6)"
    }
  ],
  "insights": [
    {
      "title": "Título conciso e acionável",
      "content": "Descrição detalhada do insight",
      "evidence": "Contexto e evidência que sustenta o insight",
      "quotes": ["Citação direta 1", "Citação direta 2"],
      "sentiment": "positive|negative|neutral|mixed",
      "importance": 1-5,
      "themeSuggestion": "Nome do tema relacionado",
      "implication": "Implicação prática/recomendação"
    }
  ],
  "contradictions": [
    {
      "description": "Descrição da contradição encontrada",
      "participants": ["Participante A", "Participante B"]
    }
  ],
  "recommendations": [
    "Recomendação acionável 1",
    "Recomendação acionável 2"
  ]
}`,
    },
    {
      role: "user",
      content: `Analise as seguintes entrevistas do estudo "${ctx.studyTitle}":

Objetivo: ${ctx.studyObjective}

${transcriptTexts}

Produza uma síntese completa com insights, temas, contradições e recomendações.`,
    },
  ];
}

export function buildSingleInterviewSynthesisMessages(
  studyTitle: string,
  studyObjective: string,
  participantName: string,
  segments: { speaker: string; text: string }[]
): ChatMessage[] {
  return buildSynthesisMessages({
    studyTitle,
    studyObjective,
    transcripts: [{ participantName, segments }],
  });
}
