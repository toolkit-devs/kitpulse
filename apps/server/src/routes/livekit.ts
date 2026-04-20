import { Router } from "express";
import { z } from "zod";
import { authenticate, AuthRequest, requireRole } from "../middleware/auth";
import { createLiveKitToken, createLiveKitObserverToken } from "../services/livekit";
import { prisma } from "@kit-pulse/database";

export const livekitRouter = Router();

const authenticatedRouter = Router();
authenticatedRouter.use(authenticate);

const tokenSchema = z.object({
  roomName: z.string(),
  participantName: z.string(),
  participantIdentity: z.string(),
});

authenticatedRouter.post("/token", async (req: AuthRequest, res) => {
  try {
    const body = tokenSchema.parse(req.body);
    const token = await createLiveKitToken(
      body.roomName,
      body.participantName,
      body.participantIdentity
    );

    res.json({ success: true, data: { token } });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("LiveKit token error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar token" });
  }
});

// POST /livekit/start-assisted — pesquisador inicia entrevista assistida
authenticatedRouter.post("/start-assisted", async (req: AuthRequest, res) => {
  try {
    const { interviewId, customGuideQuestions } = req.body;
    if (!interviewId) {
      return res.status(400).json({ success: false, error: "interviewId é obrigatório" });
    }

    const interview = await prisma.interview.findUnique({
      where: { id: interviewId },
      include: { study: { include: { discussionGuide: true } } },
    });

    if (!interview) {
      return res.status(404).json({ success: false, error: "Entrevista não encontrada" });
    }

    if (interview.researcherId !== req.userId) {
      return res.status(403).json({ success: false, error: "Sem permissão" });
    }

    const roomName = interview.roomName || `interview-${interviewId}`;

    const token = await createLiveKitToken(
      roomName,
      "Pesquisador",
      `researcher-${req.userId}`
    );

    await prisma.interview.update({
      where: { id: interviewId },
      data: {
        status: "IN_PROGRESS",
        startedAt: interview.startedAt || new Date(),
        videoMode: true,
        roomName,
      },
    });

    // Build discussion guide: custom (manual upload) takes priority, fallback to study guide
    let guideQuestions: string[] = [];

    if (Array.isArray(customGuideQuestions) && customGuideQuestions.length > 0) {
      guideQuestions = customGuideQuestions.filter((q: string) => typeof q === "string" && q.trim());
    } else {
      const sections = (interview.study.discussionGuide?.sections as any[]) || [];
      sections.forEach((section: any) => {
        (section.questions || []).forEach((q: any) => {
          guideQuestions.push(q.text);
          if (q.followUps) guideQuestions.push(...q.followUps);
        });
      });
    }

    return res.json({
      success: true,
      data: {
        token,
        roomName,
        livekitUrl: process.env.LIVEKIT_URL || "ws://localhost:7880",
        study: {
          title: interview.study.title,
          objective: interview.study.objective,
          guideQuestions,
        },
      },
    });
  } catch (error) {
    console.error("[LiveKit] Start assisted error:", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return res.status(500).json({ success: false, error: message });
  }
});

// POST /livekit/join-assisted — participante entra na sala assistida (sem auth)
livekitRouter.post("/join-assisted", async (req, res) => {
  try {
    const { interviewId } = req.body;
    if (!interviewId) {
      return res.status(400).json({ success: false, error: "interviewId é obrigatório" });
    }

    const interview = await prisma.interview.findUnique({
      where: { id: interviewId },
    });

    if (!interview || !interview.roomName) {
      return res.status(404).json({ success: false, error: "Entrevista não encontrada ou sala não criada" });
    }

    const token = await createLiveKitToken(
      interview.roomName,
      interview.participantName,
      `participant-${interviewId}`
    );

    return res.json({
      success: true,
      data: {
        token,
        roomName: interview.roomName,
        livekitUrl: process.env.LIVEKIT_URL || "ws://localhost:7880",
      },
    });
  } catch (error) {
    console.error("[LiveKit] Join assisted error:", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return res.status(500).json({ success: false, error: message });
  }
});

// POST /livekit/observe — observador oculto entra na sala (backroom, somente ADMIN)
authenticatedRouter.post("/observe", requireRole("ADMIN"), async (req: AuthRequest, res) => {
  try {
    const { interviewId } = req.body;
    if (!interviewId) {
      return res.status(400).json({ success: false, error: "interviewId é obrigatório" });
    }

    const interview = await prisma.interview.findUnique({
      where: { id: interviewId },
      include: { study: { include: { discussionGuide: true } } },
    });

    if (!interview || !interview.roomName) {
      return res.status(404).json({ success: false, error: "Entrevista não encontrada ou sala não criada" });
    }

    const token = await createLiveKitObserverToken(
      interview.roomName,
      `observer-${req.userId}-${Date.now()}`
    );

    let guideQuestions: string[] = [];
    const sections = (interview.study.discussionGuide?.sections as any[]) || [];
    sections.forEach((section: any) => {
      (section.questions || []).forEach((q: any) => {
        guideQuestions.push(q.text);
        if (q.followUps) guideQuestions.push(...q.followUps);
      });
    });

    return res.json({
      success: true,
      data: {
        token,
        roomName: interview.roomName,
        livekitUrl: process.env.LIVEKIT_URL || "ws://localhost:7880",
        study: {
          title: interview.study.title,
          objective: interview.study.objective,
          guideQuestions,
        },
        participantName: interview.participantName,
      },
    });
  } catch (error) {
    console.error("[LiveKit] Observe error:", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return res.status(500).json({ success: false, error: message });
  }
});

// Public endpoint: observer by token (no auth required) — must be before authenticated routes
livekitRouter.post("/observe-external", async (req, res) => {
  try {
    const { observerToken } = req.body;
    if (!observerToken) {
      return res.status(400).json({ success: false, error: "Token obrigatório" });
    }

    const interview = await prisma.interview.findFirst({
      where: { observerToken },
      include: { study: { include: { discussionGuide: true } } },
    });

    if (!interview || !interview.roomName) {
      return res.status(404).json({ success: false, error: "Entrevista não encontrada ou sala não criada" });
    }

    if (interview.status !== "IN_PROGRESS" && interview.status !== "SCHEDULED") {
      return res.status(400).json({
        success: false,
        error: interview.status === "COMPLETED" ? "Esta entrevista já foi encerrada." : "Entrevista indisponível.",
      });
    }

    const token = await createLiveKitObserverToken(
      interview.roomName,
      `ext-observer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    );

    let guideQuestions: string[] = [];
    const sections = (interview.study.discussionGuide?.sections as any[]) || [];
    sections.forEach((section: any) => {
      (section.questions || []).forEach((q: any) => {
        guideQuestions.push(q.text);
        if (q.followUps) guideQuestions.push(...q.followUps);
      });
    });

    return res.json({
      success: true,
      data: {
        token,
        roomName: interview.roomName,
        livekitUrl: process.env.LIVEKIT_URL || "ws://localhost:7880",
        study: {
          title: interview.study.title,
          objective: interview.study.objective,
          guideQuestions,
        },
        participantName: interview.participantName,
        interviewStatus: interview.status,
      },
    });
  } catch (error) {
    console.error("[LiveKit] External observe error:", error);
    const message = error instanceof Error ? error.message : "Erro interno";
    return res.status(500).json({ success: false, error: message });
  }
});

livekitRouter.use("/", authenticatedRouter);
