import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { z } from "zod";
import { authenticate, AuthRequest } from "../middleware/auth";
import { canAccessStudy, canEditStudy, canManageMembers, getStudyIdsForUser } from "../lib/study-access";

export const studyRouter = Router();
studyRouter.use(authenticate);

const createStudySchema = z.object({
  title: z.string().min(1),
  description: z.string().optional(),
  objective: z.string().optional(),
  brief: z.string().optional(),
  decisionContext: z.string().optional(),
  uncertainties: z.string().optional(),
  hypotheses: z.any().optional(),
  targetAudience: z.any().optional(),
  methodology: z.string().optional(),
  region: z.string().optional(),
  designStatus: z.string().optional(),
});

const updateStudySchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  objective: z.string().optional(),
  brief: z.string().optional(),
  status: z.enum(["DRAFT", "ACTIVE", "PAUSED", "COMPLETED", "ARCHIVED"]).optional(),
  decisionContext: z.string().optional(),
  uncertainties: z.string().optional(),
  hypotheses: z.any().optional(),
  targetAudience: z.any().optional(),
  methodology: z.string().optional(),
  region: z.string().optional(),
  designStatus: z.string().optional(),
});

studyRouter.get("/", async (req: AuthRequest, res) => {
  try {
    const studyIds = await getStudyIdsForUser(req.userId!);
    const studies = await prisma.study.findMany({
      where: { id: { in: studyIds } },
      include: {
        _count: { select: { interviews: true, insights: true } },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: { updatedAt: "desc" },
    });

    res.json({ success: true, data: studies });
  } catch (error) {
    console.error("List studies error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

studyRouter.get("/:id", async (req: AuthRequest, res) => {
  try {
    const hasAccess = await canAccessStudy(req.params.id as string, req.userId!);
    if (!hasAccess) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const study = await prisma.study.findUnique({
      where: { id: req.params.id as string },
      include: {
        discussionGuide: true,
        synthesis: { select: { id: true } },
        createdBy: { select: { id: true, name: true } },
        interviews: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            participantName: true,
            status: true,
            scheduledAt: true,
            startedAt: true,
            endedAt: true,
            duration: true,
          },
        },
        _count: { select: { insights: true, stories: true } },
      },
    });

    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    res.json({ success: true, data: study });
  } catch (error) {
    console.error("Get study error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

studyRouter.post("/", async (req: AuthRequest, res) => {
  try {
    const body = createStudySchema.parse(req.body);
    const study = await prisma.study.create({
      data: { ...body, createdById: req.userId! },
    });

    res.status(201).json({ success: true, data: study });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Create study error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

studyRouter.put("/:id", async (req: AuthRequest, res) => {
  try {
    const body = updateStudySchema.parse(req.body);
    const study = await prisma.study.updateMany({
      where: { id: req.params.id as string, createdById: req.userId },
      data: body,
    });

    if (study.count === 0) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const updated = await prisma.study.findUnique({ where: { id: req.params.id as string } });
    res.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Update study error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

studyRouter.patch("/:id", async (req: AuthRequest, res) => {
  try {
    const body = updateStudySchema.parse(req.body);
    const study = await prisma.study.updateMany({
      where: { id: req.params.id as string, createdById: req.userId },
      data: body,
    });

    if (study.count === 0) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const updated = await prisma.study.findUnique({ where: { id: req.params.id as string } });
    res.json({ success: true, data: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Update study error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

studyRouter.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const deleted = await prisma.study.deleteMany({
      where: { id: req.params.id as string, createdById: req.userId },
    });

    if (deleted.count === 0) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    res.json({ success: true, message: "Pesquisa removida" });
  } catch (error) {
    console.error("Delete study error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// --- Member management ---

studyRouter.get("/:id/members", async (req: AuthRequest, res) => {
  try {
    const hasAccess = await canAccessStudy(req.params.id as string, req.userId!);
    if (!hasAccess) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const study = await prisma.study.findUnique({
      where: { id: req.params.id as string },
      select: { createdById: true, createdBy: { select: { id: true, name: true, email: true } } },
    });

    const members = await prisma.studyMember.findMany({
      where: { studyId: req.params.id as string },
      include: { user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: "asc" },
    });

    res.json({
      success: true,
      data: {
        owner: study?.createdBy,
        members: members.map((m) => ({
          id: m.id,
          userId: m.userId,
          role: m.role,
          name: m.user.name,
          email: m.user.email,
          createdAt: m.createdAt,
        })),
      },
    });
  } catch (error) {
    console.error("List members error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

const addMemberSchema = z.object({
  email: z.string().email(),
  role: z.enum(["EDIT", "VIEW"]).default("VIEW"),
});

studyRouter.post("/:id/members", async (req: AuthRequest, res) => {
  try {
    const isOwner = await canManageMembers(req.params.id as string, req.userId!);
    if (!isOwner) {
      res.status(403).json({ success: false, error: "Apenas o dono da pesquisa pode adicionar membros" });
      return;
    }

    const body = addMemberSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: body.email } });

    if (!user) {
      res.status(404).json({ success: false, error: "Usuário não encontrado com este e-mail" });
      return;
    }

    const study = await prisma.study.findUnique({
      where: { id: req.params.id as string },
      select: { createdById: true },
    });

    if (user.id === study?.createdById) {
      res.status(400).json({ success: false, error: "O dono da pesquisa não pode ser adicionado como membro" });
      return;
    }

    const existing = await prisma.studyMember.findUnique({
      where: { studyId_userId: { studyId: req.params.id as string, userId: user.id } },
    });

    if (existing) {
      await prisma.studyMember.update({
        where: { id: existing.id },
        data: { role: body.role },
      });
      res.json({ success: true, message: "Permissão atualizada" });
      return;
    }

    await prisma.studyMember.create({
      data: {
        studyId: req.params.id as string,
        userId: user.id,
        role: body.role,
      },
    });

    res.status(201).json({ success: true, message: "Membro adicionado" });
  } catch (error) {
    console.error("Add member error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

studyRouter.delete("/:id/members/:memberId", async (req: AuthRequest, res) => {
  try {
    const isOwner = await canManageMembers(req.params.id as string, req.userId!);
    if (!isOwner) {
      res.status(403).json({ success: false, error: "Apenas o dono da pesquisa pode remover membros" });
      return;
    }

    await prisma.studyMember.delete({
      where: { id: req.params.memberId as string },
    });

    res.json({ success: true, message: "Membro removido" });
  } catch (error) {
    console.error("Remove member error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});
