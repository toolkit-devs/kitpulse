import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { z } from "zod";

export const formFillRouter = Router();

// GET form data by token (public)
formFillRouter.get("/:token", async (req, res) => {
  try {
    const form = await prisma.form.findUnique({
      where: { token: req.params.token as string },
      include: {
        study: { select: { title: true } },
        questions: { orderBy: { order: "asc" } },
      },
    });

    if (!form) {
      res.status(404).json({ success: false, error: "Formulário não encontrado ou link inválido." });
      return;
    }

    if (form.status !== "PUBLISHED") {
      res.json({
        success: true,
        data: {
          id: form.id,
          title: form.title,
          description: form.description,
          status: form.status,
          studyTitle: form.study.title,
          questions: [],
        },
      });
      return;
    }

    res.json({
      success: true,
      data: {
        id: form.id,
        title: form.title,
        description: form.description,
        status: form.status,
        studyTitle: form.study.title,
        questions: form.questions.map((q) => ({
          id: q.id,
          order: q.order,
          type: q.type,
          label: q.label,
          required: q.required,
          options: q.options,
          placeholder: q.placeholder,
        })),
      },
    });
  } catch (error) {
    console.error("Form fill lookup error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

const submitSchema = z.object({
  data: z.record(z.unknown()),
  respondentEmail: z.string().email().optional(),
});

// POST submit response (public)
formFillRouter.post("/:token", async (req, res) => {
  try {
    const form = await prisma.form.findUnique({
      where: { token: req.params.token as string },
    });

    if (!form) {
      res.status(404).json({ success: false, error: "Formulário não encontrado." });
      return;
    }

    if (form.status !== "PUBLISHED") {
      res.status(400).json({
        success: false,
        error: form.status === "CLOSED" ? "Este formulário está encerrado." : "Formulário indisponível.",
      });
      return;
    }

    const body = submitSchema.parse(req.body);

    const response = await prisma.formResponse.create({
      data: {
        formId: form.id,
        data: body.data as any,
        respondentEmail: body.respondentEmail,
      },
    });

    res.status(201).json({ success: true, data: { id: response.id } });
  } catch (error) {
    console.error("Form submit error:", error);
    res.status(500).json({ success: false, error: "Erro ao enviar resposta" });
  }
});
