import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { z } from "zod";
import { authenticate, AuthRequest, verifyStudyOwnership } from "../middleware/auth";

export const participantRouter = Router();
participantRouter.use(authenticate);

const createParticipantSchema = z.object({
  studyId: z.string(),
  name: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  language: z.string().optional(),
  demographics: z.record(z.unknown()).optional(),
  notes: z.string().optional(),
});

const bulkCreateSchema = z.object({
  studyId: z.string(),
  participants: z.array(z.object({
    name: z.string().min(1),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    language: z.string().optional(),
    demographics: z.record(z.unknown()).optional(),
  })),
});

participantRouter.get("/study/:studyId", async (req: AuthRequest, res) => {
  try {
    const study = await verifyStudyOwnership(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const participants = await prisma.participant.findMany({
      where: { studyId: req.params.studyId as string },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: participants });
  } catch (error) {
    console.error("List participants error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

participantRouter.post("/", async (req: AuthRequest, res) => {
  try {
    const body = createParticipantSchema.parse(req.body);
    const study = await verifyStudyOwnership(body.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const participant = await prisma.participant.create({
      data: { ...body, demographics: body.demographics as any },
    });
    res.status(201).json({ success: true, data: participant });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Create participant error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

participantRouter.post("/bulk", async (req: AuthRequest, res) => {
  try {
    const body = bulkCreateSchema.parse(req.body);
    const study = await verifyStudyOwnership(body.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const created = await prisma.participant.createMany({
      data: body.participants.map((p) => ({
        ...p,
        studyId: body.studyId,
        demographics: p.demographics as any,
      })),
    });
    res.status(201).json({ success: true, data: { count: created.count } });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Bulk create participants error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

participantRouter.patch("/:id/status", async (req: AuthRequest, res) => {
  try {
    const participant = await prisma.participant.findUnique({
      where: { id: req.params.id as string },
    });
    if (!participant) {
      res.status(404).json({ success: false, error: "Participante não encontrado" });
      return;
    }
    const study = await verifyStudyOwnership(participant.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const { status } = z.object({
      status: z.enum(["invited", "confirmed", "completed", "no_show"]),
    }).parse(req.body);

    const updated = await prisma.participant.update({
      where: { id: req.params.id as string },
      data: { status },
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update participant status error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

participantRouter.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const participant = await prisma.participant.findUnique({
      where: { id: req.params.id as string },
    });
    if (!participant) {
      res.status(404).json({ success: false, error: "Participante não encontrado" });
      return;
    }
    const study = await verifyStudyOwnership(participant.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    await prisma.participant.delete({ where: { id: req.params.id as string } });
    res.json({ success: true, message: "Participante removido" });
  } catch (error) {
    console.error("Delete participant error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});
