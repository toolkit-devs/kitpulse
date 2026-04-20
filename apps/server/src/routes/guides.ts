import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { z } from "zod";
import { authenticate, AuthRequest, verifyStudyOwnership } from "../middleware/auth";

export const guideRouter = Router();
guideRouter.use(authenticate);

const guideSchema = z.object({
  studyId: z.string(),
  sections: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      description: z.string().optional(),
      order: z.number(),
      questions: z.array(
        z.object({
          id: z.string(),
          text: z.string(),
          type: z.enum(["open", "probing", "closing"]),
          followUps: z.array(z.string()).optional(),
          notes: z.string().optional(),
          order: z.number(),
        })
      ),
    })
  ),
});

guideRouter.get("/:studyId", async (req: AuthRequest, res) => {
  try {
    const study = await verifyStudyOwnership(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const guide = await prisma.discussionGuide.findUnique({
      where: { studyId: req.params.studyId as string },
    });

    if (!guide) {
      res.status(404).json({ success: false, error: "Guia não encontrado" });
      return;
    }

    res.json({ success: true, data: guide });
  } catch (error) {
    console.error("Get guide error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

guideRouter.put("/", async (req: AuthRequest, res) => {
  try {
    console.log("[guides] PUT / body:", JSON.stringify(req.body).slice(0, 200));
    const body = guideSchema.parse(req.body);
    const study = await verifyStudyOwnership(body.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    console.log("[guides] Validation passed, studyId:", body.studyId, "sections:", body.sections.length);

    const guide = await prisma.discussionGuide.upsert({
      where: { studyId: body.studyId },
      update: { sections: body.sections as any },
      create: { studyId: body.studyId, sections: body.sections as any },
    });

    console.log("[guides] Saved guide:", guide.id);
    res.json({ success: true, data: guide });
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error("[guides] Validation error:", error.errors);
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("[guides] Upsert guide error:", error);
    res.status(500).json({ success: false, error: "Erro ao salvar guia" });
  }
});

guideRouter.delete("/:studyId", async (req: AuthRequest, res) => {
  try {
    const study = await verifyStudyOwnership(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    await prisma.discussionGuide.deleteMany({ where: { studyId: study.id } });
    res.json({ success: true });
  } catch (error) {
    console.error("Delete guide error:", error);
    res.status(500).json({ success: false, error: "Erro ao excluir guia" });
  }
});
