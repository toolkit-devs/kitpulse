import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { AIService } from "@kit-pulse/ai-core";
import { authenticate, AuthRequest } from "../middleware/auth";
import { z } from "zod";

export const agentRouter = Router();
agentRouter.use(authenticate);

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

async function buildStudyContext(studyId: string): Promise<string> {
  const study = await prisma.study.findUnique({
    where: { id: studyId },
    include: {
      interviews: {
        where: { status: "COMPLETED" },
        include: {
          transcript: { include: { segments: { orderBy: { startTime: "asc" } } } },
        },
      },
      insights: { include: { theme: true } },
      insightThemes: true,
      synthesis: true,
    },
  });

  if (!study) throw new Error("Study not found");

  let context = `ESTUDO: "${study.title}"\n`;
  context += `OBJETIVO: ${study.objective || "Não especificado"}\n`;
  context += `BRIEF: ${study.brief || "Não especificado"}\n\n`;

  if (study.synthesis?.executiveSummary) {
    context += `=== SÍNTESE EXECUTIVA ===\n${study.synthesis.executiveSummary}\n\n`;
  }

  if (study.insightThemes.length > 0) {
    context += `=== TEMAS IDENTIFICADOS (${study.insightThemes.length}) ===\n`;
    for (const theme of study.insightThemes) {
      context += `- ${theme.name}: ${theme.description || ""}\n`;
    }
    context += "\n";
  }

  if (study.insights.length > 0) {
    context += `=== INSIGHTS (${study.insights.length}) ===\n`;
    for (const insight of study.insights) {
      context += `[${insight.theme?.name || "Sem tema"}] ${insight.title}\n`;
      context += `  ${insight.content}\n`;
      if (insight.evidence) context += `  Evidência: ${insight.evidence}\n`;
      const quotes = insight.quotes as string[] | null;
      if (quotes?.length) {
        context += `  Citações: ${quotes.map((q) => `"${q}"`).join("; ")}\n`;
      }
      context += `  Sentimento: ${insight.sentiment || "N/A"} | Importância: ${insight.importance}/5\n\n`;
    }
  }

  if (study.interviews.length > 0) {
    context += `=== TRANSCRIÇÕES (${study.interviews.length} entrevistas) ===\n`;
    for (const interview of study.interviews) {
      context += `\n--- Entrevista: ${interview.participantName} ---\n`;
      if (interview.transcript?.segments) {
        for (const seg of interview.transcript.segments) {
          context += `[${seg.speaker}]: ${seg.text}\n`;
        }
      } else if (interview.transcript?.fullText) {
        context += interview.transcript.fullText + "\n";
      }
    }
  }

  return context;
}

async function buildDesignContext(studyId: string): Promise<string> {
  const study = await prisma.study.findUnique({
    where: { id: studyId },
    include: {
      discussionGuide: true,
      interviews: {
        where: { status: "COMPLETED" },
        include: {
          transcript: { include: { segments: { orderBy: { startTime: "asc" } } } },
        },
      },
      insights: { include: { theme: true } },
      insightThemes: true,
      synthesis: true,
    },
  });

  if (!study) throw new Error("Study not found");

  let context = `ESTUDO: "${study.title}"\n`;
  context += `OBJETIVO: ${study.objective || "Não especificado"}\n`;
  context += `BRIEF: ${study.brief || "Não especificado"}\n`;
  context += `CONTEXTO DE DECISÃO: ${study.decisionContext || "Não especificado"}\n`;
  context += `INCERTEZAS: ${study.uncertainties || "Não especificado"}\n`;
  context += `HIPÓTESES: ${JSON.stringify(study.hypotheses || [])}\n`;
  context += `PÚBLICO-ALVO: ${JSON.stringify(study.targetAudience || {})}\n`;
  context += `METODOLOGIA: ${study.methodology || "Não especificado"}\n`;
  context += `REGIÃO: ${study.region || "Não especificado"}\n\n`;

  if (study.discussionGuide?.sections) {
    context += `=== GUIA DE DISCUSSÃO ===\n`;
    context += JSON.stringify(study.discussionGuide.sections, null, 2) + "\n\n";
  }

  if (study.synthesis?.executiveSummary) {
    context += `=== SÍNTESE EXECUTIVA ===\n${study.synthesis.executiveSummary}\n\n`;
  }

  if (study.insightThemes.length > 0) {
    context += `=== TEMAS IDENTIFICADOS (${study.insightThemes.length}) ===\n`;
    for (const theme of study.insightThemes) {
      context += `- ${theme.name}: ${theme.description || ""}\n`;
    }
    context += "\n";
  }

  if (study.insights.length > 0) {
    context += `=== INSIGHTS (${study.insights.length}) ===\n`;
    for (const insight of study.insights) {
      context += `[${insight.theme?.name || "Sem tema"}] ${insight.title}\n`;
      context += `  ${insight.content}\n`;
    }
  }

  return context;
}

// REST-style: listar conversas por studyId
agentRouter.get("/:studyId/conversations", async (req: AuthRequest, res) => {
  try {
    const studyId = req.params.studyId as string;
    const conversations = await prisma.agentConversation.findMany({
      where: { studyId, userId: req.userId! },
      include: { messages: { take: 1, orderBy: { createdAt: "desc" } } },
      orderBy: { updatedAt: "desc" },
    });
    res.json({ success: true, data: conversations });
  } catch (error) {
    console.error("List conversations error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// REST-style: obter conversa com mensagens
agentRouter.get("/:studyId/conversations/:convId", async (req: AuthRequest, res) => {
  try {
    const { studyId, convId } = req.params;
    const conversation = await prisma.agentConversation.findFirst({
      where: {
        id: convId as string,
        studyId: studyId as string,
        userId: req.userId!,
      },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conversation) {
      res.status(404).json({ success: false, error: "Conversa não encontrada" });
      return;
    }
    res.json({ success: true, data: conversation });
  } catch (error) {
    console.error("Get conversation error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

const designChatSchema = z.object({
  message: z.string().min(1),
  conversationId: z.string().nullable().optional(),
});

// REST-style: chat do design agent (refino do design do estudo)
agentRouter.post("/:studyId/chat", async (req: AuthRequest, res) => {
  try {
    const studyId = req.params.studyId as string;
    const body = designChatSchema.parse(req.body);
    const ai = getAIService();
    if (!ai) {
      res.status(400).json({ success: false, error: "IA não configurada" });
      return;
    }

    let conversation;
    if (body.conversationId) {
      conversation = await prisma.agentConversation.findFirst({
        where: {
          id: body.conversationId,
          studyId,
          userId: req.userId!,
        },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    }

    if (!conversation) {
      conversation = await prisma.agentConversation.create({
        data: {
          studyId,
          userId: req.userId!,
          title: body.message.slice(0, 80),
        },
        include: { messages: true },
      });
    }

    await prisma.agentMessage.create({
      data: { conversationId: conversation.id, role: "user", content: body.message },
    });

    const studyContext = await buildDesignContext(studyId);

    const previousMessages = conversation.messages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    const response = await ai.chat([
      {
        role: "system",
        content: `Você é um diretor de pesquisa qualitativa sênior. Ajude a refinar o design deste estudo com base no contexto fornecido.

CONTEXTO DO ESTUDO:
${studyContext}

REGRAS:
1. Foque em objetivos, hipóteses, metodologia e público-alvo.
2. Sugira melhorias concretas e acionáveis.
3. Considere o contexto de decisão e incertezas do cliente.
4. Se dados de entrevistas/insights existirem, use-os para enriquecer as sugestões.
5. Responda sempre em português brasileiro.`,
      },
      ...previousMessages,
      { role: "user", content: body.message },
    ]);

    await prisma.agentMessage.create({
      data: {
        conversationId: conversation.id,
        role: "assistant",
        content: response.content,
      },
    });

    await prisma.agentConversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });

    res.json({
      success: true,
      data: {
        reply: response.content,
        conversationId: conversation.id,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Design agent chat error:", error);
    res.status(500).json({ success: false, error: "Erro ao processar mensagem" });
  }
});

// Listar conversas do research agent (legado)
agentRouter.get("/conversations/:studyId", async (req: AuthRequest, res) => {
  try {
    const conversations = await prisma.agentConversation.findMany({
      where: { studyId: req.params.studyId as string, userId: req.userId! },
      include: { messages: { take: 1, orderBy: { createdAt: "desc" } } },
      orderBy: { updatedAt: "desc" },
    });
    res.json({ success: true, data: conversations });
  } catch (error) {
    console.error("List conversations error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Obter uma conversa com todas as mensagens
agentRouter.get("/conversation/:id", async (req: AuthRequest, res) => {
  try {
    const conversation = await prisma.agentConversation.findFirst({
      where: { id: req.params.id as string, userId: req.userId! },
      include: { messages: { orderBy: { createdAt: "asc" } } },
    });
    if (!conversation) {
      res.status(404).json({ success: false, error: "Conversa não encontrada" });
      return;
    }
    res.json({ success: true, data: conversation });
  } catch (error) {
    console.error("Get conversation error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

const chatSchema = z.object({
  studyId: z.string(),
  conversationId: z.string().nullable().optional(),
  message: z.string().min(1),
});

// Enviar mensagem ao Research Agent
agentRouter.post("/chat", async (req: AuthRequest, res) => {
  try {
    const body = chatSchema.parse(req.body);
    const ai = getAIService();
    if (!ai) {
      res.status(400).json({ success: false, error: "IA não configurada" });
      return;
    }

    let conversation;
    if (body.conversationId) {
      conversation = await prisma.agentConversation.findFirst({
        where: { id: body.conversationId, userId: req.userId! },
        include: { messages: { orderBy: { createdAt: "asc" } } },
      });
    }

    if (!conversation) {
      conversation = await prisma.agentConversation.create({
        data: {
          studyId: body.studyId,
          userId: req.userId!,
          title: body.message.slice(0, 80),
        },
        include: { messages: true },
      });
    }

    await prisma.agentMessage.create({
      data: { conversationId: conversation.id, role: "user", content: body.message },
    });

    const studyContext = await buildStudyContext(body.studyId);

    const previousMessages = conversation.messages.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    }));

    const response = await ai.chat([
      {
        role: "system",
        content: `Você é o Research Agent do Kit-Pulse, um assistente de pesquisa qualitativa altamente inteligente.

Você tem acesso completo a todos os dados coletados neste estudo: transcrições de entrevistas, insights extraídos, temas identificados e sínteses.

SEUS DADOS DE CONTEXTO:
${studyContext}

REGRAS:
1. Responda SEMPRE baseado nas evidências dos dados. Cite participantes e transcrições.
2. Quando citar um participante, use o formato: "citação" — Participante
3. Se não encontrar dados relevantes, diga claramente.
4. Seja analítico mas acessível. Use linguagem executiva quando apropriado.
5. Identifique padrões entre participantes quando perguntado.
6. Sugira implicações práticas e recomendações baseadas nos dados.
7. Você pode fazer análises cruzadas entre diferentes entrevistas.
8. Responda no mesmo idioma da pergunta.`,
      },
      ...previousMessages,
      { role: "user", content: body.message },
    ]);

    const assistantMessage = await prisma.agentMessage.create({
      data: {
        conversationId: conversation.id,
        role: "assistant",
        content: response.content,
      },
    });

    await prisma.agentConversation.update({
      where: { id: conversation.id },
      data: { updatedAt: new Date() },
    });

    res.json({
      success: true,
      data: {
        conversationId: conversation.id,
        message: assistantMessage,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Agent chat error:", error);
    res.status(500).json({ success: false, error: "Erro ao processar mensagem" });
  }
});
