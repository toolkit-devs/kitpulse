import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { authenticate, AuthRequest } from "../middleware/auth";
import { z } from "zod";

export const shareRouter = Router();

const createShareSchema = z.object({
  studyId: z.string(),
  type: z.enum(["synthesis", "story", "insights"]),
  targetId: z.string().optional(),
  expiresIn: z.number().optional(), // hours
});

// POST /share - criar link compartilhável (autenticado)
shareRouter.post("/", authenticate, async (req: AuthRequest, res) => {
  try {
    const body = createShareSchema.parse(req.body);

    const study = await prisma.study.findFirst({
      where: { id: body.studyId, createdById: req.userId! },
    });

    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    let expiresAt: Date | null = null;
    if (body.expiresIn && body.expiresIn > 0) {
      expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + body.expiresIn);
    }

    const sharedLink = await prisma.sharedLink.create({
      data: {
        studyId: body.studyId,
        type: body.type,
        targetId: body.targetId ?? null,
        expiresAt,
      },
    });

    const baseUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    const url = `${baseUrl}/share/${sharedLink.token}`;

    res.json({
      success: true,
      data: { token: sharedLink.token, url },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Create share link error:", error);
    res.status(500).json({ success: false, error: "Erro ao criar link" });
  }
});

// GET /share - listar links de um estudo (autenticado)
shareRouter.get("/", authenticate, async (req: AuthRequest, res) => {
  try {
    const studyId = req.query.studyId as string;
    if (!studyId) {
      res.status(400).json({ success: false, error: "studyId é obrigatório" });
      return;
    }

    const study = await prisma.study.findFirst({
      where: { id: studyId, createdById: req.userId! },
    });

    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const links = await prisma.sharedLink.findMany({
      where: { studyId },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: links });
  } catch (error) {
    console.error("List share links error:", error);
    res.status(500).json({ success: false, error: "Erro ao listar links" });
  }
});

// DELETE /share/:id - remover link (autenticado)
shareRouter.delete("/:id", authenticate, async (req: AuthRequest, res) => {
  try {
    const linkId = req.params.id as string;
    const link = await prisma.sharedLink.findFirst({
      where: { id: linkId },
      include: { study: true },
    });

    if (!link || link.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Link não encontrado" });
      return;
    }

    await prisma.sharedLink.delete({
      where: { id: linkId },
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Delete share link error:", error);
    res.status(500).json({ success: false, error: "Erro ao remover link" });
  }
});

// GET /public/:token - visualizar conteúdo compartilhado (SEM autenticação)
shareRouter.get("/public/:token", async (req, res) => {
  try {
    const { token } = req.params;

    const sharedLink = await prisma.sharedLink.findUnique({
      where: { token },
      include: { study: { select: { title: true } } },
    });

    if (!sharedLink) {
      res.status(404).json({ success: false, error: "Link não encontrado" });
      return;
    }

    if (sharedLink.expiresAt && sharedLink.expiresAt < new Date()) {
      res.status(410).json({ success: false, error: "Link expirado" });
      return;
    }

    const { type, studyId, targetId } = sharedLink;

    let content: unknown;

    if (type === "synthesis") {
      const synthesis = await prisma.studySynthesis.findUnique({
        where: { studyId },
      });
      if (!synthesis) {
        res.status(404).json({ success: false, error: "Síntese não encontrada" });
        return;
      }
      content = synthesis;
    } else if (type === "story") {
      const storyId = targetId ?? (
        await prisma.story.findFirst({
          where: { studyId },
          orderBy: { createdAt: "desc" },
          select: { id: true },
        })
      )?.id;

      if (!storyId) {
        res.status(404).json({ success: false, error: "Story não encontrada" });
        return;
      }

      const story = await prisma.story.findFirst({
        where: { id: storyId, studyId },
        include: { scenes: { orderBy: { order: "asc" } } },
      });

      if (!story) {
        res.status(404).json({ success: false, error: "Story não encontrada" });
        return;
      }
      content = story;
    } else if (type === "insights") {
      const insights = await prisma.insight.findMany({
        where: { studyId },
        include: { theme: { select: { id: true, name: true, color: true } } },
        orderBy: { importance: "desc" },
      });
      const themes = await prisma.insightTheme.findMany({
        where: { studyId },
        include: {
          insights: { orderBy: { importance: "desc" } },
        },
      });
      content = { insights, themes };
    } else {
      res.status(400).json({ success: false, error: "Tipo de compartilhamento inválido" });
      return;
    }

    res.json({
      success: true,
      data: {
        type,
        study: { title: sharedLink.study.title },
        content,
      },
    });
  } catch (error) {
    console.error("Get public share error:", error);
    res.status(500).json({ success: false, error: "Erro ao carregar conteúdo" });
  }
});
