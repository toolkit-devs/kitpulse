import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { authenticate, AuthRequest } from "../middleware/auth";
import PDFDocument from "pdfkit";
import PptxGenJS from "pptxgenjs";
import OpenAI from "openai";
import fs from "fs";
import path from "path";

export const exportRouter = Router();
exportRouter.use(authenticate);

const uploadsDir = process.env.UPLOADS_DIR || "./uploads";

function getOpenAI(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

// Helper para carregar estudo com verificação de ownership
async function loadStudyWithSynthesis(studyId: string, userId: string) {
  return prisma.study.findFirst({
    where: { id: studyId, createdById: userId },
    include: { synthesis: true },
  });
}

// Tipos para JSON da síntese
interface KeyFinding {
  title?: string;
  description?: string;
  prevalence?: string;
  evidence?: string[];
  implication?: string;
}

interface Recommendation {
  title?: string;
  description?: string;
  priority?: string;
  basedOn?: string;
}

interface Contradiction {
  description?: string;
  participants?: string[];
  implication?: string;
}

// 1. GET /export/:studyId/synthesis-pdf
exportRouter.get("/:studyId/synthesis-pdf", async (req: AuthRequest, res) => {
  try {
    const studyId = req.params.studyId as string;
    const study = await loadStudyWithSynthesis(studyId, req.userId!);

    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const synthesis = study.synthesis;
    if (!synthesis) {
      res.status(404).json({
        success: false,
        error: "Síntese não encontrada. Gere a síntese antes de exportar.",
      });
      return;
    }

    const keyFindings = (synthesis.keyFindings as KeyFinding[] | null) || [];
    const recommendations = (synthesis.recommendations as Recommendation[] | null) || [];
    const contradictions = (synthesis.contradictions as Contradiction[] | null) || [];
    const metadata = (synthesis.metadata as Record<string, unknown> | null) || {};

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="sintese-${study.title.replace(/[^a-zA-Z0-9]/g, "_")}.pdf"`
    );
    doc.pipe(res);

    // Capa
    doc.fontSize(24).font("Helvetica-Bold").text(study.title, { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(11).font("Helvetica").text(`Data: ${new Date().toLocaleDateString("pt-BR")}`, {
      align: "center",
    });
    doc.moveDown(1);
    doc.fontSize(18).font("Helvetica-Bold").text("Síntese Consolidada", { align: "center" });
    doc.moveDown(2);

    // Resumo Executivo
    doc.fontSize(18).font("Helvetica-Bold").text("Resumo Executivo");
    doc.moveDown(0.5);
    doc.fontSize(11).font("Helvetica");
    doc.text(synthesis.executiveSummary || "Nenhum resumo disponível.", {
      align: "justify",
      lineGap: 4,
    });
    doc.moveDown(1.5);

    // Principais Descobertas
    if (keyFindings.length > 0) {
      doc.fontSize(18).font("Helvetica-Bold").text("Principais Descobertas");
      doc.moveDown(0.5);

      for (let i = 0; i < keyFindings.length; i++) {
        const kf = keyFindings[i];
        doc.fontSize(14).font("Helvetica-Bold").text(`${i + 1}. ${kf.title || "Descoberta"}`);
        doc.fontSize(11).font("Helvetica");
        if (kf.description) doc.text(kf.description, { lineGap: 4 });
        if (kf.prevalence) doc.text(`Prevalência: ${kf.prevalence}`, { lineGap: 2 });
        if (kf.evidence?.length) {
          doc.text("Evidências:", { continued: false });
          kf.evidence.forEach((q) => doc.text(`• "${q}"`, { indent: 15, lineGap: 2 }));
        }
        if (kf.implication)
          doc.text(`Implicação: ${kf.implication}`, { lineGap: 2 });
        doc.moveDown(0.8);
      }
      doc.moveDown(0.5);
    }

    // Recomendações
    if (recommendations.length > 0) {
      doc.fontSize(18).font("Helvetica-Bold").text("Recomendações");
      doc.moveDown(0.5);

      for (let i = 0; i < recommendations.length; i++) {
        const rec = recommendations[i];
        const badge = rec.priority === "high" ? "[ALTA]" : rec.priority === "medium" ? "[MÉDIA]" : "[BAIXA]";
        doc.fontSize(14).font("Helvetica-Bold").text(`${i + 1}. ${rec.title || "Recomendação"} ${badge}`);
        doc.fontSize(11).font("Helvetica");
        if (rec.description) doc.text(rec.description, { lineGap: 4 });
        if (rec.basedOn) doc.text(`Baseado em: ${rec.basedOn}`, { lineGap: 2 });
        doc.moveDown(0.8);
      }
      doc.moveDown(0.5);
    }

    // Contradições
    if (contradictions.length > 0) {
      doc.fontSize(18).font("Helvetica-Bold").text("Contradições e Tensões");
      doc.moveDown(0.5);

      for (let i = 0; i < contradictions.length; i++) {
        const c = contradictions[i];
        doc.fontSize(11).font("Helvetica");
        if (c.description) doc.text(c.description, { lineGap: 4 });
        if (c.participants?.length)
          doc.text(`Participantes: ${c.participants.join(", ")}`, { lineGap: 2 });
        if (c.implication) doc.text(`Implicação: ${c.implication}`, { lineGap: 2 });
        doc.moveDown(0.8);
      }
      doc.moveDown(0.5);
    }

    // Rodapé com metadados
    doc.fontSize(10).font("Helvetica").fillColor("#666666");
    const totalInterviews = (metadata.totalInterviews as number) ?? 0;
    const totalInsights = (metadata.totalInsights as number) ?? 0;
    const totalThemes = (metadata.totalThemes as number) ?? 0;
    doc.text(
      `Metadados: ${totalInterviews} entrevistas | ${totalInsights} insights | ${totalThemes} temas`,
      { align: "center" }
    );

    doc.end();
  } catch (error) {
    console.error("Export synthesis PDF error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar PDF da síntese" });
  }
});

// 2. GET /export/:studyId/insights-pdf
exportRouter.get("/:studyId/insights-pdf", async (req: AuthRequest, res) => {
  try {
    const studyId = req.params.studyId as string;
    const study = await prisma.study.findFirst({
      where: { id: studyId, createdById: req.userId! },
      include: {
        insights: { include: { theme: true }, orderBy: [{ themeId: "asc" }, { importance: "desc" }] },
      },
    });

    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const doc = new PDFDocument({ margin: 50 });
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="insights-${study.title.replace(/[^a-zA-Z0-9]/g, "_")}.pdf"`
    );
    doc.pipe(res);

    // Capa
    doc.fontSize(24).font("Helvetica-Bold").text(study.title, { align: "center" });
    doc.moveDown(0.5);
    doc.fontSize(11).font("Helvetica").text(`Data: ${new Date().toLocaleDateString("pt-BR")}`, {
      align: "center",
    });
    doc.moveDown(1);
    doc.fontSize(18).font("Helvetica-Bold").text("Insights Consolidados", { align: "center" });
    doc.moveDown(2);

    // Agrupar por tema
    const byTheme = new Map<string | null, typeof study.insights>();
    for (const insight of study.insights) {
      const themeKey = insight.themeId ?? "sem_tema";
      if (!byTheme.has(themeKey)) byTheme.set(themeKey, []);
      byTheme.get(themeKey)!.push(insight);
    }

    const themeOrder = Array.from(byTheme.keys()).sort((a, b) => {
      if (a === "sem_tema") return 1;
      if (b === "sem_tema") return -1;
      return 0;
    });

    for (const themeKey of themeOrder) {
      const insights = byTheme.get(themeKey)!;
      const themeName = themeKey === "sem_tema" ? "Sem tema" : insights[0]?.theme?.name ?? "Tema";

      doc.fontSize(18).font("Helvetica-Bold").text(themeName);
      doc.moveDown(0.5);

      for (const insight of insights) {
        doc.fontSize(14).font("Helvetica-Bold").text(insight.title);
        doc.fontSize(11).font("Helvetica");
        doc.text(insight.content, { lineGap: 4 });
        if (insight.sentiment) doc.text(`Sentimento: ${insight.sentiment}`, { lineGap: 2 });
        if (insight.importance) doc.text(`Importância: ${insight.importance}/5`, { lineGap: 2 });
        if (insight.evidence) doc.text(`Evidência: ${insight.evidence}`, { lineGap: 2 });
        const quotes = insight.quotes as string[] | null;
        if (quotes?.length) {
          doc.text("Citações:", { continued: false });
          quotes.forEach((q) => doc.text(`• "${q}"`, { indent: 15, lineGap: 2 }));
        }
        doc.moveDown(0.8);
      }
      doc.moveDown(1);
    }

    doc.end();
  } catch (error) {
    console.error("Export insights PDF error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar PDF de insights" });
  }
});

// 3. GET /export/:studyId/slides
exportRouter.get("/:studyId/slides", async (req: AuthRequest, res) => {
  try {
    const studyId = req.params.studyId as string;
    const study = await prisma.study.findFirst({
      where: { id: studyId, createdById: req.userId! },
      include: {
        synthesis: true,
        insights: { include: { theme: true } },
        insightThemes: true,
      },
    });

    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const synthesis = study.synthesis;
    const keyFindings = (synthesis?.keyFindings as KeyFinding[] | null) || [];
    const recommendations = (synthesis?.recommendations as Recommendation[] | null) || [];

    const pptx = new PptxGenJS();

    // Tema: barra azul escura, fundo branco
    pptx.defineSlideMaster({
      title: "MAIN",
      background: { color: "FFFFFF" },
      objects: [
        {
          rect: { x: 0, y: 0, w: "100%", h: 0.8, fill: { color: "1E3A5F" } },
          text: { text: "", options: { x: 0.5, y: 0.2, w: 9, h: 0.4, fontSize: 24, color: "FFFFFF", bold: true } },
        },
      ],
    });

    // Slide 1: Título
    const slide1 = pptx.addSlide();
    slide1.addText(study.title, { x: 0.5, y: 1.5, w: 9, h: 1, fontSize: 28, bold: true, align: "center" });
    slide1.addText(new Date().toLocaleDateString("pt-BR"), {
      x: 0.5,
      y: 2.5,
      w: 9,
      h: 0.5,
      fontSize: 14,
      align: "center",
    });

    // Slide 2: Resumo executivo
    const slide2 = pptx.addSlide();
    slide2.addText("Resumo Executivo", { x: 0.5, y: 0.3, w: 9, h: 0.5, fontSize: 18, bold: true });
    slide2.addText(synthesis?.executiveSummary || "Nenhum resumo disponível.", {
      x: 0.5,
      y: 0.9,
      w: 9,
      h: 5,
      fontSize: 11,
      valign: "top",
    });

    // Slides 3-N: Uma slide por descoberta
    for (let i = 0; i < keyFindings.length; i++) {
      const kf = keyFindings[i];
      const s = pptx.addSlide();
      s.addText(kf.title || `Descoberta ${i + 1}`, {
        x: 0.5,
        y: 0.3,
        w: 9,
        h: 0.6,
        fontSize: 18,
        bold: true,
      });
      let body = kf.description || "";
      if (kf.evidence?.length) {
        body += "\n\nEvidências:\n• " + kf.evidence.join("\n• ");
      }
      s.addText(body, { x: 0.5, y: 1, w: 9, h: 5, fontSize: 11, valign: "top" });
    }

    // Slide: Recomendações
    const recSlide = pptx.addSlide();
    recSlide.addText("Recomendações", { x: 0.5, y: 0.3, w: 9, h: 0.5, fontSize: 18, bold: true });
    const recRows: { text: string }[][] = recommendations.map((r) => [
      { text: r.title || "" },
      { text: r.priority === "high" ? "Alta" : r.priority === "medium" ? "Média" : "Baixa" },
      { text: r.description || "" },
    ]);
    if (recRows.length > 0) {
      recSlide.addTable(
        [
          [{ text: "Recomendação" }, { text: "Prioridade" }, { text: "Descrição" }],
          ...recRows,
        ],
        {
        x: 0.5,
        y: 0.9,
        w: 9,
        colW: [2.5, 1, 5.5],
        fontSize: 10,
        }
      );
    } else {
      recSlide.addText("Nenhuma recomendação disponível.", {
        x: 0.5,
        y: 0.9,
        w: 9,
        h: 1,
        fontSize: 11,
      });
    }

    // Última slide: Próximos Passos
    const nextSteps = pptx.addSlide();
    nextSteps.addText("Próximos Passos", { x: 0.5, y: 0.3, w: 9, h: 0.5, fontSize: 18, bold: true });
    const steps = [
      "Compartilhar síntese com stakeholders",
      "Priorizar recomendações de alta prioridade",
      "Definir plano de ação com prazos",
      "Agendar follow-up para acompanhamento",
    ];
    nextSteps.addText(steps.map((s, i) => `${i + 1}. ${s}`).join("\n"), {
      x: 0.5,
      y: 0.9,
      w: 9,
      h: 5,
      fontSize: 12,
      valign: "top",
    });

    const buffer = (await pptx.write({ outputType: "nodebuffer" })) as Buffer;
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="apresentacao-${study.title.replace(/[^a-zA-Z0-9]/g, "_")}.pptx"`
    );
    res.send(buffer);
  } catch (error) {
    console.error("Export slides error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar apresentação" });
  }
});

// 4. POST /export/:studyId/audio-recap
exportRouter.post("/:studyId/audio-recap", async (req: AuthRequest, res) => {
  try {
    const studyId = req.params.studyId as string;
    const openai = getOpenAI();

    if (!openai) {
      res.status(400).json({
        success: false,
        error: "IA não configurada. Verifique as configurações do servidor.",
      });
      return;
    }

    const study = await loadStudyWithSynthesis(studyId, req.userId!);

    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const synthesis = study.synthesis;
    if (!synthesis) {
      res.status(404).json({
        success: false,
        error: "Síntese não encontrada. Gere a síntese antes de criar o áudio.",
      });
      return;
    }

    const keyFindings = (synthesis.keyFindings as KeyFinding[] | null) || [];
    let script = (synthesis.executiveSummary || "") + "\n\n";
    for (const kf of keyFindings) {
      script += `${kf.title || "Descoberta"}. ${kf.description || ""} `;
      if (kf.evidence?.length) {
        script += `Evidência: ${kf.evidence[0]}. `;
      }
    }
    script = script.substring(0, 4096);

    const audioDir = path.join(uploadsDir, "audio");
    if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });

    const filename = `recap-${studyId}.mp3`;
    const filepath = path.join(audioDir, filename);

    const response = await openai.audio.speech.create({
      model: "tts-1",
      voice: "nova",
      input: script,
      response_format: "mp3",
    });

    const buffer = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(filepath, buffer);

    const audioRecapUrl = `/uploads/audio/${filename}`;

    await prisma.studySynthesis.update({
      where: { studyId },
      data: { audioRecapUrl },
    });

    res.json({ success: true, data: { audioRecapUrl } });
  } catch (error) {
    console.error("Export audio recap error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar áudio da síntese" });
  }
});
