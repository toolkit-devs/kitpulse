import dotenv from "dotenv";
import path from "path";
const envPath = path.resolve(__dirname, "../.env");
const envResult = dotenv.config({ path: envPath, override: true });
if (envResult.error) {
  console.error("[ENV] Failed to load .env:", envResult.error.message);
}

import express from "express";
import cors from "cors";
import fs from "fs";
import { createServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { authRouter } from "./routes/auth";
import { studyRouter } from "./routes/studies";
import { interviewRouter } from "./routes/interviews";
import { insightRouter } from "./routes/insights";
import { guideRouter } from "./routes/guides";
import { aiRouter } from "./routes/ai";
import { livekitRouter } from "./routes/livekit";
import { agentRouter } from "./routes/agent";
import { storyRouter } from "./routes/stories";
import { participantRouter } from "./routes/participants";
import { synthesisRouter } from "./routes/synthesis";
import { exportRouter } from "./routes/export";
import { shareRouter } from "./routes/share";
import { participateRouter } from "./routes/participate";
import { tavusRouter } from "./routes/tavus";
import { documentRouter } from "./routes/documents";
import { recruitmentRouter } from "./routes/recruitment";
import { formRouter } from "./routes/forms";
import { formFillRouter } from "./routes/form-fill";
import { InterviewSession } from "./services/interview-session";
import { extractInsightsFromInterview } from "./services/insight-extractor";
import { AIService } from "@kit-pulse/ai-core";
import { prisma } from "@kit-pulse/database";

const app = express();
const httpServer = createServer(app);

const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:3000";

const io = new SocketIOServer(httpServer, {
  cors: { origin: FRONTEND_URL, credentials: true },
});

app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());

const uploadsDir = process.env.UPLOADS_DIR || "./uploads";
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use("/uploads", express.static(path.resolve(uploadsDir)));

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.use("/api/auth", authRouter);
app.use("/api/studies", studyRouter);
app.use("/api/interviews", interviewRouter);
app.use("/api/insights", insightRouter);
app.use("/api/guides", guideRouter);
app.use("/api/ai", aiRouter);
app.use("/api/livekit", livekitRouter);
app.use("/api/agent", agentRouter);
app.use("/api/stories", storyRouter);
app.use("/api/participants", participantRouter);
app.use("/api/synthesis", synthesisRouter);
app.use("/api/export", exportRouter);
app.use("/api/share", shareRouter);
app.use("/api/participate", participateRouter);
app.use("/api/tavus", tavusRouter);
app.use("/api/documents", documentRouter);
app.use("/api/recruitment", recruitmentRouter);
app.use("/api/forms", formRouter);
app.use("/api/form-fill", formFillRouter);

const activeSessions = new Map<string, InterviewSession>();

function getAIServiceInstance(): AIService | null {
  const openaiKey = process.env.OPENAI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (!openaiKey && !anthropicKey) return null;
  return new AIService({
    defaultProvider: openaiKey ? "openai" : "anthropic",
    openai: openaiKey ? { apiKey: openaiKey } : undefined,
    anthropic: anthropicKey ? { apiKey: anthropicKey } : undefined,
  });
}

io.on("connection", (socket) => {
  console.log(`Socket connected: ${socket.id}`);

  socket.on("join-interview", (roomName: string) => {
    socket.join(roomName);
  });

  // Researcher starts interview (simulation mode)
  socket.on("start-interview", async (data: { interviewId: string; roomName: string }) => {
    try {
      const ai = getAIServiceInstance();
      if (!ai) {
        socket.emit("interview-error", { error: "IA não configurada. Verifique OPENAI_API_KEY no .env" });
        return;
      }

      const session = new InterviewSession(data.interviewId, ai);
      const openingMessage = await session.initialize();
      activeSessions.set(data.interviewId, session);

      socket.join(data.roomName);
      io.to(data.roomName).emit("ai-message", {
        text: openingMessage,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.error("Start interview error:", error);
      const msg = error instanceof Error ? error.message : "Failed to start interview";
      socket.emit("interview-error", { error: msg });
    }
  });

  // Participant joins via invite link — starts or resumes the interview
  socket.on("participant-join", async (data: { interviewId: string; roomName: string }) => {
    console.log(`[participant-join] Received from ${socket.id}:`, JSON.stringify(data));
    try {
      const ai = getAIServiceInstance();
      if (!ai) {
        console.log("[participant-join] AI not configured");
        socket.emit("interview-error", { error: "Sistema temporariamente indisponível." });
        return;
      }

      socket.join(data.roomName);
      console.log("[participant-join] Joined room:", data.roomName);

      const existing = activeSessions.get(data.interviewId);
      if (existing) {
        console.log("[participant-join] Session already exists, sending transcript");
        const history = existing.getTranscript();
        if (history.length > 0) {
          socket.emit("interview-history", {
            entries: history.map((h) => ({
              speaker: h.speaker === "AI" ? "Pulse" : h.speaker,
              text: h.text,
              timestamp: h.timestamp,
            })),
          });
        }
        return;
      }

      console.log("[participant-join] Querying interview from DB...");
      const interview = await prisma.interview.findUnique({
        where: { id: data.interviewId },
      });
      console.log("[participant-join] Interview status:", interview?.status);

      if (interview?.status === "IN_PROGRESS") {
        console.log("[participant-join] Resuming IN_PROGRESS interview...");
        const session = new InterviewSession(data.interviewId, ai);
        const history = await session.resume();
        activeSessions.set(data.interviewId, session);
        console.log("[participant-join] Resume complete, history entries:", history.length);

        if (history.length > 0) {
          socket.emit("interview-history", {
            entries: history.map((h) => ({
              speaker: h.speaker === "AI" ? "Pulse" : h.speaker,
              text: h.text,
              timestamp: h.timestamp,
            })),
          });
        } else {
          const opening = "Olá! Vamos continuar nossa conversa. Como está?";
          socket.emit("ai-message", { text: opening, timestamp: Date.now() });
        }
      } else {
        console.log("[participant-join] Initializing new interview...");
        const session = new InterviewSession(data.interviewId, ai);
        const openingMessage = await session.initialize();
        activeSessions.set(data.interviewId, session);

        console.log(`[participant-join] Sending opening (${openingMessage.length} chars)`);
        socket.emit("ai-message", {
          text: openingMessage,
          timestamp: Date.now(),
        });
        socket.to(data.roomName).emit("ai-message", {
          text: openingMessage,
          timestamp: Date.now(),
        });
      }
      console.log("[participant-join] Done");
    } catch (error) {
      console.error("[participant-join] Error:", error);
      const msg = error instanceof Error ? error.message : "Erro ao iniciar entrevista";
      socket.emit("interview-error", { error: msg });
    }
  });

  socket.on("resume-interview", async (data: { interviewId: string; roomName: string }) => {
    try {
      const ai = getAIServiceInstance();
      if (!ai) {
        socket.emit("interview-error", { error: "IA não configurada. Verifique OPENAI_API_KEY no .env" });
        return;
      }

      const session = new InterviewSession(data.interviewId, ai);
      const history = await session.resume();
      activeSessions.set(data.interviewId, session);

      socket.join(data.roomName);
      socket.emit("interview-history", {
        entries: history.map((h) => ({
          speaker: h.speaker === "AI" ? "AI Moderador" : h.speaker,
          text: h.text,
          timestamp: h.timestamp,
        })),
      });
    } catch (error) {
      console.error("Resume interview error:", error);
      const msg = error instanceof Error ? error.message : "Failed to resume interview";
      socket.emit("interview-error", { error: msg });
    }
  });

  socket.on(
    "participant-speech",
    async (data: { interviewId: string; roomName: string; text: string }) => {
      try {
        const session = activeSessions.get(data.interviewId);
        if (!session) {
          socket.emit("interview-error", { error: "Session not found" });
          return;
        }

        socket.to(data.roomName).emit("transcript-update", {
          speaker: "Participante",
          text: data.text,
        });

        const result = await session.processParticipantResponse(data.text);

        io.to(data.roomName).emit("ai-message", {
          text: result.response,
          timestamp: Date.now(),
        });

        if (result.shouldEnd) {
          console.log(`[interview] Auto-ending interview ${data.interviewId}`);

          await session.end();
          activeSessions.delete(data.interviewId);

          setTimeout(() => {
            io.to(data.roomName).emit("interview-ended");
          }, 2000);

          const ai = getAIServiceInstance();
          if (ai) {
            io.to(data.roomName).emit("interview-status", {
              status: "extracting-insights",
              message: "Entrevista concluída! Extraindo insights...",
            });

            try {
              const insights = await extractInsightsFromInterview(data.interviewId, ai);
              io.to(data.roomName).emit("interview-status", {
                status: "insights-ready",
                message: `${insights.insightsCount} insights extraídos em ${insights.themesCount} temas`,
                data: insights,
              });
            } catch (err) {
              console.error("Auto insight extraction error:", err);
              io.to(data.roomName).emit("interview-status", {
                status: "insights-failed",
                message: "Insights serão processados em breve.",
              });
            }
          }
        }
      } catch (error) {
        console.error("Process speech error:", error);
        const msg = error instanceof Error ? error.message : "Failed to process speech";
        socket.emit("interview-error", { error: msg });
      }
    }
  );

  // Participant ends interview from their side
  socket.on("participant-end", async (data: { interviewId: string; roomName: string }) => {
    try {
      const session = activeSessions.get(data.interviewId);
      if (session) {
        await session.end();
        activeSessions.delete(data.interviewId);
      }
      io.to(data.roomName).emit("interview-ended");

      const ai = getAIServiceInstance();
      if (ai) {
        io.to(data.roomName).emit("interview-status", {
          status: "extracting-insights",
          message: "Processando sua entrevista...",
        });
        try {
          const result = await extractInsightsFromInterview(data.interviewId, ai);
          io.to(data.roomName).emit("interview-status", {
            status: "insights-ready",
            message: `Entrevista concluída! ${result.insightsCount} insights extraídos.`,
            data: result,
          });
        } catch (err) {
          console.error("Auto insight extraction error:", err);
          io.to(data.roomName).emit("interview-status", {
            status: "insights-failed",
            message: "Entrevista concluída. Insights serão processados em breve.",
          });
        }
      }
    } catch (error) {
      console.error("Participant end error:", error);
    }
  });

  socket.on("end-interview", async (data: { interviewId: string; roomName: string }) => {
    try {
      const session = activeSessions.get(data.interviewId);
      if (session) {
        await session.end();
        activeSessions.delete(data.interviewId);
      }
      io.to(data.roomName).emit("interview-ended");

      const ai = getAIServiceInstance();
      if (ai) {
        io.to(data.roomName).emit("interview-status", {
          status: "extracting-insights",
          message: "Extraindo insights da entrevista...",
        });

        try {
          const result = await extractInsightsFromInterview(data.interviewId, ai);
          io.to(data.roomName).emit("interview-status", {
            status: "insights-ready",
            message: `${result.insightsCount} insights extraídos em ${result.themesCount} temas`,
            data: result,
          });
        } catch (err) {
          console.error("Auto insight extraction error:", err);
          io.to(data.roomName).emit("interview-status", {
            status: "insights-failed",
            message: "Falha ao extrair insights automaticamente. Você pode gerar manualmente.",
          });
        }
      }
    } catch (error) {
      console.error("End interview error:", error);
    }
  });

  socket.on("transcript-segment", (data) => {
    socket.to(data.roomName).emit("transcript-update", data);
  });

  // AI Copilot for assisted interviews
  socket.on("ai-copilot-request", async (data: {
    interviewId: string;
    roomName: string;
    conversationHistory: { speaker: string; text: string }[];
    guideQuestions: string[];
    studyTitle: string;
    studyObjective: string;
    requestType: "suggest-questions" | "analyze-response" | "general";
  }) => {
    try {
      const ai = getAIServiceInstance();
      if (!ai) {
        socket.emit("ai-copilot-response", {
          type: "error",
          message: "IA não configurada.",
        });
        return;
      }

      const recentHistory = data.conversationHistory.slice(-10);
      const historyText = recentHistory
        .map((h) => `[${h.speaker}]: ${h.text}`)
        .join("\n");

      const remainingGuide = data.guideQuestions.length > 0
        ? `\nPERGUNTAS DO GUIA AINDA NÃO EXPLORADAS:\n${data.guideQuestions.map((q, i) => `${i + 1}. ${q}`).join("\n")}`
        : "";

      const totalGuide = data.guideQuestions.length;
      const coveredCount = totalGuide - data.guideQuestions.length;

      const prompt = `Você é um MODERADOR ASSISTENTE invisível numa entrevista de pesquisa qualitativa ao vivo. O pesquisador está entrevistando uma pessoa e VOCÊ ESTÁ ESCUTANDO a conversa. Sua função é ajudar o pesquisador em tempo real como um ponto de ouvido discreto.

ESTUDO: "${data.studyTitle}"
OBJETIVO: ${data.studyObjective || "Não definido"}

O QUE FOI FALADO ATÉ AGORA:
${historyText || "(a conversa ainda não começou)"}
${remainingGuide}

Analise a conversa e o roteiro. Responda em JSON com:

1. **alerts** — Alertas proativos para o pesquisador (MAIS IMPORTANTE). Exemplos:
   - "O participante mencionou X — seria bom aprofundar antes de mudar de assunto"
   - "Vocês ainda não falaram sobre [tema do roteiro] — considere trazer à tona"
   - "O participante parece desconfortável com esse tema — talvez seja hora de mudar"
   - "Boa hora para perguntar sobre [pergunta do roteiro] — o participante acabou de tocar nesse assunto"
   - "O participante contradisse algo que disse antes sobre X — vale explorar"

2. **suggestedQuestions** — 2-3 perguntas prontas para o pesquisador usar AGORA, conectadas com o que acabou de ser dito

3. **coverage** — Análise rápida da cobertura do roteiro:
   - Quais temas do roteiro já foram abordados (parcial ou totalmente)
   - Quais ainda faltam
   - Sugestão de prioridade (qual abordar agora)

4. **tip** — Uma dica curta e prática para o pesquisador neste momento

{
  "alerts": [
    { "type": "reminder|opportunity|warning|insight", "message": "mensagem direta pro pesquisador" }
  ],
  "suggestedQuestions": ["pergunta 1", "pergunta 2"],
  "coverage": {
    "covered": ["tema que já foi falado"],
    "missing": ["tema que ainda falta"],
    "suggestNext": "qual tema priorizar agora e por quê"
  },
  "observations": ["observação sobre o comportamento/respostas do participante"],
  "tip": "dica prática"
}

REGRAS:
- Responda SOMENTE o JSON, em português brasileiro.
- Seja DIRETO e ÚTIL — como um colega sussurrando no ouvido do pesquisador.
- Os alerts são o mais importante — ajude o pesquisador a não esquecer nada do roteiro.
- Se a conversa ainda não começou, sugira como abrir e qual tema priorizar.`;

      const response = await ai.chat(
        [{ role: "user", content: prompt }],
        { temperature: 0.4, maxTokens: 1200 }
      );

      const cleaned = response.content
        .replace(/```json\n?/g, "")
        .replace(/```\n?/g, "")
        .trim();

      const parsed = JSON.parse(cleaned);

      socket.emit("ai-copilot-response", {
        type: "suggestions",
        data: parsed,
        timestamp: Date.now(),
      });
    } catch (err) {
      console.error("[AI Copilot] Error:", err);
      socket.emit("ai-copilot-response", {
        type: "error",
        message: "Erro ao gerar sugestões.",
      });
    }
  });

  // Assisted interview: researcher sends note/transcript to room
  socket.on("assisted-note", (data: { roomName: string; speaker: string; text: string }) => {
    socket.to(data.roomName).emit("assisted-transcript", {
      speaker: data.speaker,
      text: data.text,
      timestamp: Date.now(),
    });
  });

  // Assisted interview: end and save transcript
  socket.on("end-assisted-interview", async (data: {
    interviewId: string;
    roomName: string;
    conversationHistory: { speaker: string; text: string }[];
  }) => {
    try {
      const fullText = data.conversationHistory
        .map((h) => `[${h.speaker}]: ${h.text}`)
        .join("\n");

      if (fullText) {
        const transcript = await prisma.transcript.upsert({
          where: { interviewId: data.interviewId },
          update: { fullText },
          create: { interviewId: data.interviewId, fullText },
        });

        await prisma.transcriptSegment.deleteMany({
          where: { transcriptId: transcript.id },
        });

        for (let i = 0; i < data.conversationHistory.length; i++) {
          const seg = data.conversationHistory[i];
          await prisma.transcriptSegment.create({
            data: {
              transcriptId: transcript.id,
              speaker: seg.speaker,
              text: seg.text,
              startTime: i,
              endTime: i + 1,
            },
          });
        }
      }

      await prisma.interview.update({
        where: { id: data.interviewId },
        data: {
          status: "COMPLETED",
          endedAt: new Date(),
        },
      });

      io.to(data.roomName).emit("interview-ended");

      const ai = getAIServiceInstance();
      if (ai && fullText) {
        io.to(data.roomName).emit("interview-status", {
          status: "extracting-insights",
          message: "Extraindo insights da entrevista...",
        });
        try {
          const result = await extractInsightsFromInterview(data.interviewId, ai);
          io.to(data.roomName).emit("interview-status", {
            status: "insights-ready",
            message: `${result.insightsCount} insights extraídos em ${result.themesCount} temas`,
            data: result,
          });
        } catch (err) {
          console.error("Auto insight extraction error:", err);
          io.to(data.roomName).emit("interview-status", {
            status: "insights-failed",
            message: "Insights serão processados em breve.",
          });
        }
      }
    } catch (err) {
      console.error("[Assisted] End error:", err);
    }
  });

  socket.on("disconnect", () => {
    console.log(`Socket disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`Kit-Pulse server on http://localhost:${PORT}`);
  console.log("API Keys status:");
  console.log(`  OPENAI_API_KEY: ${process.env.OPENAI_API_KEY ? "configured" : "MISSING"}`);
  console.log(`  ANTHROPIC_API_KEY: ${process.env.ANTHROPIC_API_KEY ? "configured" : "not set"}`);
  console.log(`  GOOGLE_AI_API_KEY: ${process.env.GOOGLE_AI_API_KEY ? "configured" : "not set"} (Imagen 4 + Veo 3)`);
  console.log(`  TAVUS_API_KEY: ${process.env.TAVUS_API_KEY ? "configured" : "not set"} (Video Interviews)`);
  console.log(`  LIVEKIT_URL: ${process.env.LIVEKIT_URL || "not set"}`);
  console.log(`  LIVEKIT_API_KEY: ${process.env.LIVEKIT_API_KEY ? "configured" : "not set"} (Assisted Video)`);
  console.log(`  TAVILY_API_KEY: ${process.env.TAVILY_API_KEY ? "configured" : "not set"} (Recruitment Search)`);
});

export { io };
