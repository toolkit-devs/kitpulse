import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { z } from "zod";
import { authenticate, AuthRequest } from "../middleware/auth";
import { AIService } from "@kit-pulse/ai-core";

export const formRouter = Router();
formRouter.use(authenticate);

async function canEditStudy(studyId: string, userId: string) {
  return prisma.study.findFirst({ where: { id: studyId, createdById: userId } });
}

const createFormSchema = z.object({
  studyId: z.string(),
  title: z.string().min(1),
  description: z.string().optional(),
});

const updateFormSchema = z.object({
  title: z.string().min(1).optional(),
  description: z.string().optional(),
  status: z.enum(["DRAFT", "PUBLISHED", "CLOSED"]).optional(),
});

const createQuestionSchema = z.object({
  type: z.string(),
  label: z.string().min(1),
  required: z.boolean().optional(),
  options: z.any().optional(),
  placeholder: z.string().optional(),
});

const updateQuestionSchema = z.object({
  type: z.string().optional(),
  label: z.string().min(1).optional(),
  required: z.boolean().optional(),
  options: z.any().optional(),
  placeholder: z.string().optional(),
});

// List forms for a study
formRouter.get("/study/:studyId", async (req: AuthRequest, res) => {
  try {
    const study = await canEditStudy(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const forms = await prisma.form.findMany({
      where: { studyId: req.params.studyId as string },
      include: {
        _count: { select: { questions: true, responses: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: forms });
  } catch (error) {
    console.error("List forms error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Get single form with questions and response count
formRouter.get("/:id", async (req: AuthRequest, res) => {
  try {
    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: {
        study: { select: { createdById: true } },
        questions: { orderBy: { order: "asc" } },
        _count: { select: { responses: true } },
      },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    res.json({ success: true, data: form });
  } catch (error) {
    console.error("Get form error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Create form
formRouter.post("/", async (req: AuthRequest, res) => {
  try {
    const body = createFormSchema.parse(req.body);
    const study = await canEditStudy(body.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const form = await prisma.form.create({
      data: {
        studyId: body.studyId,
        title: body.title,
        description: body.description,
      },
    });

    res.status(201).json({ success: true, data: form });
  } catch (error) {
    console.error("Create form error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Update form
formRouter.put("/:id", async (req: AuthRequest, res) => {
  try {
    const body = updateFormSchema.parse(req.body);
    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } } },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    const updated = await prisma.form.update({
      where: { id: req.params.id as string },
      data: body,
    });

    res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update form error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Delete form
formRouter.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } } },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    await prisma.form.delete({ where: { id: req.params.id as string } });
    res.json({ success: true });
  } catch (error) {
    console.error("Delete form error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Add question to form
formRouter.post("/:id/questions", async (req: AuthRequest, res) => {
  try {
    const body = createQuestionSchema.parse(req.body);
    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } }, questions: true },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    const maxOrder = form.questions.reduce((max, q) => Math.max(max, q.order), -1);

    const question = await prisma.formQuestion.create({
      data: {
        formId: form.id,
        type: body.type,
        label: body.label,
        required: body.required ?? false,
        options: body.options ?? undefined,
        placeholder: body.placeholder,
        order: maxOrder + 1,
      },
    });

    res.status(201).json({ success: true, data: question });
  } catch (error) {
    console.error("Create question error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Update question
formRouter.put("/:id/questions/:questionId", async (req: AuthRequest, res) => {
  try {
    const body = updateQuestionSchema.parse(req.body);
    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } } },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    const question = await prisma.formQuestion.update({
      where: { id: req.params.questionId as string },
      data: body,
    });

    res.json({ success: true, data: question });
  } catch (error) {
    console.error("Update question error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Delete question
formRouter.delete("/:id/questions/:questionId", async (req: AuthRequest, res) => {
  try {
    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } } },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    await prisma.formQuestion.delete({ where: { id: req.params.questionId as string } });
    res.json({ success: true });
  } catch (error) {
    console.error("Delete question error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Get form responses
formRouter.get("/:id/responses", async (req: AuthRequest, res) => {
  try {
    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true } } },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    const responses = await prisma.formResponse.findMany({
      where: { formId: form.id },
      orderBy: { createdAt: "desc" },
    });

    res.json({ success: true, data: responses });
  } catch (error) {
    console.error("Get responses error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Generate questions with AI
formRouter.post("/:id/generate-questions", async (req: AuthRequest, res) => {
  try {
    const { description } = z.object({ description: z.string().min(1) }).parse(req.body);

    const form = await prisma.form.findUnique({
      where: { id: req.params.id as string },
      include: { study: { select: { createdById: true, title: true } }, questions: true },
    });

    if (!form || form.study.createdById !== req.userId) {
      res.status(404).json({ success: false, error: "Formulário não encontrado" });
      return;
    }

    const openaiKey = process.env.OPENAI_API_KEY;
    const anthropicKey = process.env.ANTHROPIC_API_KEY;
    if (!openaiKey && !anthropicKey) {
      res.status(400).json({ success: false, error: "IA não configurada. Configure OPENAI_API_KEY ou ANTHROPIC_API_KEY." });
      return;
    }

    const ai = new AIService({
      defaultProvider: openaiKey ? "openai" : "anthropic",
      openai: openaiKey ? { apiKey: openaiKey } : undefined,
      anthropic: anthropicKey ? { apiKey: anthropicKey } : undefined,
    });

    const prompt = `Você é um especialista em pesquisa e criação de formulários. Com base na descrição abaixo, gere perguntas para um formulário de pesquisa.

ESTUDO: "${form.study.title}"
FORMULÁRIO: "${form.title}"
DESCRIÇÃO DO PESQUISADOR: "${description}"

Tipos de pergunta disponíveis:
- TEXT (texto curto)
- TEXTAREA (texto longo)
- SINGLE_CHOICE (escolha única — requer options: ["opção1", "opção2", ...])
- MULTIPLE_CHOICE (múltipla escolha — requer options: ["opção1", "opção2", ...])
- SCALE (escala 1-10)
- NUMBER (número)
- EMAIL (email)
- DATE (data)

Responda APENAS com um array JSON, sem texto adicional:
[
  { "type": "TEXT", "label": "Qual seu nome completo?", "required": true },
  { "type": "SINGLE_CHOICE", "label": "Faixa etária?", "required": true, "options": ["18-25", "26-35", "36-45", "46+"] }
]

Gere entre 5 e 15 perguntas relevantes. Use uma mistura de tipos. Perguntas em português brasileiro.`;

    const response = await ai.chat(
      [{ role: "user", content: prompt }],
      { temperature: 0.7, maxTokens: 2000 }
    );

    const cleaned = response.content
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();

    let questions: Array<{ type: string; label: string; required?: boolean; options?: string[]; placeholder?: string }>;
    try {
      questions = JSON.parse(cleaned);
    } catch {
      res.status(500).json({ success: false, error: "IA retornou formato inválido. Tente novamente." });
      return;
    }

    if (!Array.isArray(questions)) {
      res.status(500).json({ success: false, error: "IA retornou formato inválido." });
      return;
    }

    const validTypes = ["TEXT", "TEXTAREA", "SINGLE_CHOICE", "MULTIPLE_CHOICE", "SCALE", "NUMBER", "EMAIL", "DATE"];
    const maxOrder = form.questions.reduce((max, q) => Math.max(max, q.order), -1);
    let added = 0;

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.label || !q.type || !validTypes.includes(q.type)) continue;

      await prisma.formQuestion.create({
        data: {
          formId: form.id,
          type: q.type,
          label: q.label,
          required: q.required ?? false,
          options: q.options ?? undefined,
          placeholder: q.placeholder,
          order: maxOrder + 1 + i,
        },
      });
      added++;
    }

    res.json({ success: true, data: { added } });
  } catch (error) {
    console.error("Generate questions error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar perguntas" });
  }
});
