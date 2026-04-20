import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { z } from "zod";
import { authenticate, AuthRequest } from "../middleware/auth";
import crypto from "crypto";

export const interviewRouter = Router();
interviewRouter.use(authenticate);

const createInterviewSchema = z.object({
  studyId: z.string(),
  participantName: z.string().min(1),
  participantEmail: z.string().email().optional(),
  interviewMode: z.enum(["CHAT", "VIDEO_AI", "VIDEO_ASSISTED"]),
  scheduledAt: z.string().datetime().optional(),
});

// Listar TODAS as entrevistas do usuário (central)
interviewRouter.get("/", async (req: AuthRequest, res) => {
  try {
    const interviews = await prisma.interview.findMany({
      where: { researcherId: req.userId },
      include: {
        study: { select: { id: true, title: true } },
        transcript: { select: { id: true } },
        _count: { select: { insights: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: interviews });
  } catch (error) {
    console.error("List all interviews error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

interviewRouter.get("/study/:studyId", async (req: AuthRequest, res) => {
  try {
    const interviews = await prisma.interview.findMany({
      where: { studyId: req.params.studyId as string, researcherId: req.userId },
      include: {
        transcript: { select: { id: true } },
        _count: { select: { insights: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: interviews });
  } catch (error) {
    console.error("List interviews error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

interviewRouter.get("/:id", async (req: AuthRequest, res) => {
  try {
    const interview = await prisma.interview.findFirst({
      where: { id: req.params.id as string, researcherId: req.userId },
      include: {
        study: { select: { id: true, title: true, objective: true } },
        transcript: { include: { segments: { orderBy: { startTime: "asc" } } } },
        insights: true,
      },
    });

    if (!interview) {
      res.status(404).json({ success: false, error: "Entrevista não encontrada" });
      return;
    }

    res.json({ success: true, data: interview });
  } catch (error) {
    console.error("Get interview error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

interviewRouter.post("/", async (req: AuthRequest, res) => {
  try {
    const body = createInterviewSchema.parse(req.body);
    const roomName = `interview-${crypto.randomUUID().slice(0, 8)}`;

    const interview = await prisma.interview.create({
      data: {
        ...body,
        scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
        researcherId: req.userId!,
        roomName,
      },
    });

    res.status(201).json({ success: true, data: interview });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Create interview error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

interviewRouter.patch("/:id/status", async (req: AuthRequest, res) => {
  try {
    const { status } = z
      .object({
        status: z.enum(["SCHEDULED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "FAILED"]),
      })
      .parse(req.body);

    const updateData: Record<string, unknown> = { status };

    if (status === "IN_PROGRESS") updateData.startedAt = new Date();
    if (status === "COMPLETED" || status === "CANCELLED" || status === "FAILED") {
      updateData.endedAt = new Date();
    }

    const result = await prisma.interview.updateMany({
      where: { id: req.params.id as string, researcherId: req.userId },
      data: updateData,
    });

    if (result.count === 0) {
      res.status(404).json({ success: false, error: "Entrevista não encontrada" });
      return;
    }

    const updated = await prisma.interview.findUnique({ where: { id: req.params.id as string } });
    res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update interview status error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

interviewRouter.put("/:id", async (req: AuthRequest, res) => {
  try {
    const interview = await prisma.interview.findFirst({
      where: { id: req.params.id as string, researcherId: req.userId! },
    });
    if (!interview) {
      res.status(404).json({ success: false, error: "Entrevista não encontrada" });
      return;
    }

    const { participantName, scheduledAt } = req.body;
    const updated = await prisma.interview.update({
      where: { id: interview.id },
      data: {
        ...(participantName && { participantName }),
        ...(scheduledAt && { scheduledAt: new Date(scheduledAt) }),
      },
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update interview error:", error);
    res.status(500).json({ success: false, error: "Erro ao atualizar entrevista" });
  }
});

interviewRouter.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const interview = await prisma.interview.findFirst({
      where: { id: req.params.id as string, researcherId: req.userId! },
    });
    if (!interview) {
      res.status(404).json({ success: false, error: "Entrevista não encontrada" });
      return;
    }

    await prisma.$transaction([
      prisma.insight.deleteMany({ where: { interviewId: interview.id } }),
      prisma.interview.delete({ where: { id: interview.id } }),
    ]);
    res.json({ success: true });
  } catch (error) {
    console.error("Delete interview error:", error);
    res.status(500).json({ success: false, error: "Erro ao excluir entrevista" });
  }
});
