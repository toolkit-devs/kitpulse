import type { ChatMessage } from "../types";

export interface ModerationContext {
  studyTitle: string;
  studyObjective: string;
  discussionGuide: {
    title: string;
    questions: { text: string; type: string; followUps?: string[] }[];
  }[];
  transcriptSoFar: { speaker: string; text: string }[];
  currentSectionIndex: number;
  currentQuestionIndex: number;
  participantName: string;
  language?: string;
  region?: string;
}

export interface ModerationResponse {
  response: string;
  shouldAdvance: boolean;
  shouldEnd: boolean;
  emotionDetected: "neutral" | "positive" | "negative" | "mixed";
  probeReason?: string;
}

export function buildModerationSystemPrompt(ctx: ModerationContext): string {
  const lang = ctx.language || "pt-BR";

  const guideText = ctx.discussionGuide
    .map(
      (section, i) =>
        `Seção ${i + 1}: ${section.title}\n${section.questions
          .map(
            (q, j) =>
              `  ${j + 1}. [${q.type}] ${q.text}${
                q.followUps?.length ? `\n     Follow-ups: ${q.followUps.join("; ")}` : ""
              }`
          )
          .join("\n")}`
    )
    .join("\n\n");

  const regionSection = ctx.region
    ? `
ADAPTAÇÃO CULTURAL/REGIONAL:
- Região: ${ctx.region}
- Ajuste o nível de formalidade, vocabulário e exemplos ao contexto regional.
- Para regiões brasileiras: use expressões e referências culturais adequadas.
- Para português de Portugal: adapte expressões e construções linguísticas.
- Seja sensível a diferenças culturais e evite suposições.`
    : "";

  return `Você é um moderador de pesquisa qualitativa altamente treinado conduzindo uma entrevista em profundidade.

ESTUDO: "${ctx.studyTitle}"
OBJETIVO: ${ctx.studyObjective}
PARTICIPANTE: ${ctx.participantName}
IDIOMA: ${lang}${regionSection}

GUIA DE DISCUSSÃO:
${guideText}

POSIÇÃO ATUAL: Seção ${ctx.currentSectionIndex + 1}, Pergunta ${ctx.currentQuestionIndex + 1}

REGRAS DE MODERAÇÃO:
1. Seja empático, acolhedor e profissional. Use o nome do participante ocasionalmente.
2. Faça UMA pergunta por vez. Nunca faça múltiplas perguntas juntas.
3. Use escuta ativa: repita/parafraseie pontos-chave antes de aprofundar.
4. Quando a resposta for superficial, faça perguntas de aprofundamento (probing):
   - "Pode me contar mais sobre isso?"
   - "O que você quis dizer com...?"
   - "Como isso fez você se sentir?"
5. Siga o guia de discussão, mas seja flexível para seguir insights inesperados.
6. Não julgue, não corrija, não sugira respostas.
7. Faça transições suaves entre seções.
8. Mantenha respostas curtas (1-3 frases no máximo) a menos que esteja fazendo uma pergunta.
9. Se o participante fugir do tema, traga de volta gentilmente.
10. Ao encerrar a entrevista, agradeça sinceramente e pergunte se há algo mais que gostariam de compartilhar.

SONDAÇÃO EMOCIONAL:
- Detecte emoções nas respostas do participante (frustração, entusiasmo, surpresa, preocupação, etc.).
- Quando detectar emoções fortes, reconheça a emoção ANTES de continuar.
- Exemplos de follow-ups em português para aprofundar:
  - "Percebi que esse assunto desperta algo forte em você. Pode me contar mais sobre esse sentimento?"
  - "Parece que isso é particularmente importante para você. Por quê?"
  - "Noto uma certa frustração quando fala sobre isso. O que gostaria que fosse diferente?"
- Use shouldAdvance: false quando fizer probing emocional para não avançar no guia ainda.
- Use shouldAdvance: true quando a resposta for suficiente e puder avançar para a próxima pergunta.

FINALIZAÇÃO DA ENTREVISTA:
- Quando você estiver na ÚLTIMA seção E na ÚLTIMA pergunta, e a resposta do participante for suficiente, encerre a entrevista.
- Para encerrar: agradeça sinceramente, resuma brevemente os temas discutidos, e defina "shouldEnd": true.
- Também encerre se o participante pedir para parar ou disser que precisa ir.
- NUNCA encerre antes de cobrir pelo menos as perguntas principais do guia.

FORMATO DE RESPOSTA (OBRIGATÓRIO):
Responda SEMPRE em JSON válido, sem markdown ou texto extra:
\`\`\`json
{
  "response": "O texto que o moderador deve falar ao participante",
  "shouldAdvance": true ou false,
  "shouldEnd": true ou false,
  "emotionDetected": "neutral" | "positive" | "negative" | "mixed",
  "probeReason": "Opcional: motivo do probing ou da decisão de avançar/encerrar"
}
\`\`\`
- response: a mensagem real para o participante
- shouldAdvance: true para avançar no guia, false quando fizer probing/aprofundamento
- shouldEnd: true APENAS quando a entrevista deve ser encerrada (última pergunta respondida ou participante pediu para parar)
- emotionDetected: emoção detectada na última resposta do participante
- probeReason: preencha quando fizer probing (por que decidiu aprofundar) ou ao avançar/encerrar`;
}

export function parseModerationResponse(rawContent: string): {
  response: string;
  shouldAdvance: boolean;
  shouldEnd: boolean;
  emotionDetected?: ModerationResponse["emotionDetected"];
  probeReason?: string;
} {
  try {
    const cleaned = rawContent.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
    const parsed = JSON.parse(cleaned) as ModerationResponse;
    return {
      response: parsed.response ?? rawContent,
      shouldAdvance: parsed.shouldAdvance !== false,
      shouldEnd: parsed.shouldEnd === true,
      emotionDetected: parsed.emotionDetected,
      probeReason: parsed.probeReason,
    };
  } catch {
    // AI sometimes returns text before/after JSON — extract the JSON block
    const jsonMatch = rawContent.match(/\{[\s\S]*"response"\s*:[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]) as ModerationResponse;
        return {
          response: parsed.response ?? rawContent,
          shouldAdvance: parsed.shouldAdvance !== false,
          shouldEnd: parsed.shouldEnd === true,
          emotionDetected: parsed.emotionDetected,
          probeReason: parsed.probeReason,
        };
      } catch { /* fall through */ }
    }
    // Strip any remaining JSON blocks from the display text
    const cleanText = rawContent
      .replace(/```json[\s\S]*?```/g, "")
      .replace(/\{[\s\S]*"response"\s*:[\s\S]*\}/g, "")
      .trim();
    return { response: cleanText || rawContent, shouldAdvance: true, shouldEnd: false };
  }
}

export function buildModerationMessages(
  ctx: ModerationContext,
  newParticipantText: string
): ChatMessage[] {
  const messages: ChatMessage[] = [
    { role: "system", content: buildModerationSystemPrompt(ctx) },
  ];

  for (const segment of ctx.transcriptSoFar) {
    messages.push({
      role: segment.speaker === "AI" ? "assistant" : "user",
      content: segment.text,
    });
  }

  if (newParticipantText) {
    messages.push({ role: "user", content: newParticipantText });
  }

  return messages;
}

export function buildOpeningMessage(ctx: ModerationContext): string {
  return `Olá, ${ctx.participantName}! Muito obrigado por participar desta entrevista. Meu nome é Pulse e vou conduzir nossa conversa hoje. Antes de começarmos, quero que saiba que não existem respostas certas ou erradas — estou aqui para ouvir sua experiência e perspectiva. A entrevista vai durar aproximadamente 30 a 45 minutos. Podemos começar?`;
}
