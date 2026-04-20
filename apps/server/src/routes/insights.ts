import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { authenticate, AuthRequest, verifyStudyOwnership } from "../middleware/auth";

export const insightRouter = Router();
insightRouter.use(authenticate);

// Listar TODOS os insights do usuário (central)
insightRouter.get("/", async (req: AuthRequest, res) => {
  try {
    const insights = await prisma.insight.findMany({
      where: { study: { createdById: req.userId } },
      include: {
        theme: { select: { id: true, name: true, color: true } },
        interview: { select: { id: true, participantName: true } },
        study: { select: { id: true, title: true } },
      },
      orderBy: { importance: "desc" },
    });

    res.json({ success: true, data: insights });
  } catch (error) {
    console.error("List all insights error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

insightRouter.get("/study/:studyId", async (req: AuthRequest, res) => {
  try {
    const study = await verifyStudyOwnership(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const insights = await prisma.insight.findMany({
      where: { studyId: req.params.studyId as string },
      include: {
        theme: { select: { id: true, name: true, color: true } },
        interview: { select: { id: true, participantName: true } },
      },
      orderBy: { importance: "desc" },
    });

    res.json({ success: true, data: insights });
  } catch (error) {
    console.error("List insights error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

insightRouter.get("/study/:studyId/themes", async (req: AuthRequest, res) => {
  try {
    const study = await verifyStudyOwnership(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const themes = await prisma.insightTheme.findMany({
      where: { studyId: req.params.studyId as string },
      include: { _count: { select: { insights: true } } },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: themes });
  } catch (error) {
    console.error("List themes error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

insightRouter.post("/", async (req: AuthRequest, res) => {
  try {
    const { studyId, title, content, sentiment, importance, themeId, interviewId } = req.body;
    if (!studyId || !title || !content) {
      res.status(400).json({ success: false, error: "studyId, title e content são obrigatórios" });
      return;
    }

    const study = await verifyStudyOwnership(studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const insight = await prisma.insight.create({
      data: {
        studyId,
        title,
        content,
        sentiment: sentiment || "NEUTRAL",
        importance: importance || 3,
        source: "MANUAL",
        ...(themeId && { themeId }),
        ...(interviewId && { interviewId }),
      },
    });
    res.status(201).json({ success: true, data: insight });
  } catch (error) {
    console.error("Create insight error:", error);
    res.status(500).json({ success: false, error: "Erro ao criar insight" });
  }
});

insightRouter.put("/:id", async (req: AuthRequest, res) => {
  try {
    const insight = await prisma.insight.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } } },
    });
    if (!insight || insight.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Insight não encontrado" });
      return;
    }

    const { title, content, sentiment, importance } = req.body;
    const updated = await prisma.insight.update({
      where: { id: insight.id },
      data: {
        ...(title && { title }),
        ...(content && { content }),
        ...(sentiment && { sentiment }),
        ...(importance !== undefined && { importance }),
      },
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update insight error:", error);
    res.status(500).json({ success: false, error: "Erro ao atualizar insight" });
  }
});

insightRouter.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const insight = await prisma.insight.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } } },
    });
    if (!insight || insight.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Insight não encontrado" });
      return;
    }

    await prisma.insight.delete({ where: { id: insight.id } });
    res.json({ success: true });
  } catch (error) {
    console.error("Delete insight error:", error);
    res.status(500).json({ success: false, error: "Erro ao excluir insight" });
  }
});
