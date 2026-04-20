import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import { prisma } from "@kit-pulse/database";
import { AIService } from "@kit-pulse/ai-core";
import { authenticate, AuthRequest } from "../middleware/auth";

const router = Router();
router.use(authenticate);

const uploadsDir = process.env.UPLOADS_DIR || "./uploads";
const docsDir = path.join(uploadsDir, "documents");
if (!fs.existsSync(docsDir)) {
  fs.mkdirSync(docsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, docsDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 30 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [".pdf", ".txt", ".csv", ".docx", ".doc", ".xlsx", ".xls", ".json", ".md"];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`Tipo de arquivo não suportado: ${ext}`));
    }
  },
});

function getAI(): AIService | null {
  const openaiKey = process.env.OPENAI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (!openaiKey && !anthropicKey) return null;
  return new AIService({
    defaultProvider: openaiKey ? "openai" : "anthropic",
    openai: openaiKey ? { apiKey: openaiKey } : undefined,
    anthropic: anthropicKey ? { apiKey: anthropicKey } : undefined,
  });
}

async function extractText(filePath: string, ext: string): Promise<string> {
  if ([".txt", ".csv", ".md", ".json"].includes(ext)) {
    return fs.readFileSync(filePath, "utf-8");
  }

  if (ext === ".pdf") {
    const buffer = fs.readFileSync(filePath);
    const data = await (pdfParse as any)(buffer);
    return data.text;
  }

  if (ext === ".docx") {
    const buffer = fs.readFileSync(filePath);
    const result = await mammoth.extractRawText({ buffer });
    if (result.value && result.value.trim().length > 10) return result.value;
    return `[Não foi possível extrair texto de ${path.basename(filePath)}. Tente converter para PDF.]`;
  }

  if (ext === ".doc") {
    const buffer = fs.readFileSync(filePath);
    const text = buffer.toString("utf-8").replace(/[^\x20-\x7E\xA0-\xFF\n\r\t]/g, " ");
    const cleaned = text.replace(/\s{3,}/g, "\n").trim();
    if (cleaned.length > 100) return cleaned;
    return `[Formato .doc antigo não suportado. Converta para .docx ou PDF.]`;
  }

  return `[Não foi possível extrair texto completo de ${path.basename(filePath)}]`;
}

function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function detectLanguage(text: string): string {
  const ptWords = ["de", "que", "para", "com", "uma", "são", "como", "mais", "pela", "foi", "não", "também"];
  const enWords = ["the", "and", "for", "with", "that", "this", "from", "have", "are", "was", "not", "also"];
  const sample = text.substring(0, 3000).toLowerCase();
  const ptCount = ptWords.filter(w => sample.includes(` ${w} `)).length;
  const enCount = enWords.filter(w => sample.includes(` ${w} `)).length;
  return ptCount >= enCount ? "pt-BR" : "en";
}

async function analyzeDocumentComprehensive(
  text: string,
  fileName: string
): Promise<Record<string, unknown>> {
  const ai = getAI();
  if (!ai) {
    return {
      summary: "IA não configurada. Configure a chave de API para análise automática.",
      keyFindings: [],
      topics: [],
      methodology: null,
      conclusions: [],
      recommendations: [],
      actionItems: [],
      swotAnalysis: null,
      sentimentOverview: null,
      keyQuotes: [],
      statisticalData: null,
      targetAudience: null,
      dataQuality: null,
    };
  }

  const maxChars = 25000;
  const truncated = text.length > maxChars
    ? text.substring(0, maxChars) + "\n\n[...texto truncado por limite de tamanho...]"
    : text;

  const prompt = `Você é um analista sênior de pesquisa. Faça uma análise COMPLETA e PROFUNDA do documento abaixo. Seja extremamente detalhado e profissional.

ARQUIVO: ${fileName}

DOCUMENTO:
---
${truncated}
---

Responda em JSON válido com EXATAMENTE esta estrutura. Todos os campos são obrigatórios (use null se não aplicável):

{
  "summary": "Resumo executivo detalhado do documento em 5-8 parágrafos. Cubra todos os pontos principais, contexto, metodologia utilizada (se houver), principais descobertas e conclusões. Seja muito completo.",

  "keyFindings": [
    {
      "title": "Título curto do achado",
      "description": "Descrição detalhada do achado com dados específicos",
      "importance": "alta|média|baixa",
      "evidence": "Trecho ou dado que sustenta este achado"
    }
  ],

  "topics": [
    {
      "name": "Nome do tópico/tema",
      "description": "Descrição do tema identificado",
      "relevance": "alta|média|baixa",
      "mentions": 0
    }
  ],

  "methodology": {
    "type": "Tipo de metodologia ou abordagem usada no documento (ou 'Não especificada')",
    "description": "Descrição da metodologia/abordagem",
    "strengths": ["Ponto forte 1", "..."],
    "limitations": ["Limitação 1", "..."]
  },

  "conclusions": [
    {
      "title": "Conclusão principal",
      "description": "Detalhamento da conclusão",
      "confidence": "alta|média|baixa"
    }
  ],

  "recommendations": [
    {
      "title": "Recomendação",
      "description": "Detalhamento e justificativa",
      "priority": "alta|média|baixa",
      "type": "ação|pesquisa|estratégia|melhoria"
    }
  ],

  "actionItems": [
    {
      "task": "Tarefa específica a ser realizada",
      "priority": "alta|média|baixa",
      "category": "pesquisa|estratégia|operacional|comunicação"
    }
  ],

  "swotAnalysis": {
    "strengths": ["Força/ponto forte identificado"],
    "weaknesses": ["Fraqueza/ponto fraco"],
    "opportunities": ["Oportunidade"],
    "threats": ["Ameaça/risco"]
  },

  "sentimentOverview": {
    "overall": "positivo|negativo|neutro|misto",
    "score": 0.0,
    "details": "Análise do tom geral do documento, vieses identificados e perspectiva do autor"
  },

  "keyQuotes": [
    {
      "text": "Citação ou trecho relevante do documento",
      "context": "Por que este trecho é importante",
      "page": null
    }
  ],

  "statisticalData": {
    "hasData": true,
    "metrics": [
      { "name": "Nome da métrica", "value": "Valor", "context": "Contexto" }
    ],
    "trends": ["Tendência identificada nos dados"]
  },

  "targetAudience": {
    "primary": "Público principal do documento",
    "segments": ["Segmento 1", "Segmento 2"],
    "insights": "Observações sobre o público-alvo mencionado ou implícito"
  },

  "dataQuality": {
    "score": "alta|média|baixa",
    "completeness": "Avaliação de quão completo é o documento",
    "reliability": "Avaliação da confiabilidade das informações",
    "gaps": ["Lacuna ou informação ausente 1", "..."]
  }
}

REGRAS CRÍTICAS:
- Responda SOMENTE o JSON, sem texto antes ou depois, sem markdown.
- TODOS os campos devem estar presentes. Use null, [], ou valores padrão se não aplicável.
- O resumo (summary) deve ser o mais completo possível — 5 a 8 parágrafos.
- Extraia pelo menos 5 achados-chave (keyFindings) com evidências.
- Identifique pelo menos 3 tópicos/temas (topics).
- Forneça pelo menos 3 recomendações práticas.
- Use português brasileiro em toda a análise.
- Seja analítico e profissional, como um consultor sênior de pesquisa.`;

  try {
    const response = await ai.chat(
      [{ role: "user", content: prompt }],
      { temperature: 0.3, maxTokens: 6000 }
    );

    const cleaned = response.content
      .replace(/```json\n?/g, "")
      .replace(/```\n?/g, "")
      .trim();

    return JSON.parse(cleaned);
  } catch (err) {
    console.error("[Documents] AI comprehensive analysis error:", err);
    return {
      summary: "Erro ao analisar documento automaticamente. O texto foi extraído e está disponível para consulta.",
      keyFindings: [],
      topics: [],
      methodology: null,
      conclusions: [],
      recommendations: [],
      actionItems: [],
      swotAnalysis: null,
      sentimentOverview: null,
      keyQuotes: [],
      statisticalData: null,
      targetAudience: null,
      dataQuality: null,
    };
  }
}

// ==================== COLEÇÕES ====================

// POST /documents/collections — criar coleção
router.post("/collections", async (req: AuthRequest, res) => {
  try {
    const { title, description } = req.body;
    if (!title?.trim()) {
      return res.status(400).json({ success: false, error: "Título é obrigatório" });
    }
    const collection = await prisma.documentCollection.create({
      data: {
        title: title.trim(),
        description: description?.trim() || null,
        createdById: req.userId!,
      },
    });
    return res.json({ success: true, data: collection });
  } catch (error) {
    console.error("[Documents] Create collection error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// GET /documents/collections — listar coleções
router.get("/collections", async (req: AuthRequest, res) => {
  try {
    const collections = await prisma.documentCollection.findMany({
      where: { createdById: req.userId! },
      orderBy: { updatedAt: "desc" },
      include: {
        _count: { select: { documents: true } },
        documents: {
          select: { status: true },
          take: 100,
        },
      },
    });

    const data = collections.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      crossAnalysisStatus: c.crossAnalysisStatus,
      documentCount: c._count.documents,
      analyzedCount: c.documents.filter((d) => d.status === "completed").length,
      processingCount: c.documents.filter((d) => d.status === "processing").length,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));

    return res.json({ success: true, data });
  } catch (error) {
    console.error("[Documents] List collections error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// GET /documents/collections/:id — detalhes de uma coleção
router.get("/collections/:id", async (req: AuthRequest, res) => {
  try {
    const collection = await prisma.documentCollection.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
      include: {
        documents: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            title: true,
            fileName: true,
            fileType: true,
            fileSize: true,
            wordCount: true,
            summary: true,
            status: true,
            strategyStatus: true,
            createdAt: true,
            topics: true,
            keyFindings: true,
            sentimentOverview: true,
          },
        },
      },
    });

    if (!collection) {
      return res.status(404).json({ success: false, error: "Coleção não encontrada" });
    }

    return res.json({ success: true, data: collection });
  } catch (error) {
    console.error("[Documents] Get collection error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// PUT /documents/collections/:id — atualizar coleção
router.put("/collections/:id", async (req: AuthRequest, res) => {
  try {
    const { title, description } = req.body;
    const collection = await prisma.documentCollection.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
    });
    if (!collection) {
      return res.status(404).json({ success: false, error: "Coleção não encontrada" });
    }
    const updated = await prisma.documentCollection.update({
      where: { id: collection.id },
      data: {
        ...(title?.trim() ? { title: title.trim() } : {}),
        ...(description !== undefined ? { description: description?.trim() || null } : {}),
      },
    });
    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error("[Documents] Update collection error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// DELETE /documents/collections/:id — excluir coleção e todos os docs
router.delete("/collections/:id", async (req: AuthRequest, res) => {
  try {
    const collection = await prisma.documentCollection.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
      include: { documents: { select: { fileUrl: true } } },
    });
    if (!collection) {
      return res.status(404).json({ success: false, error: "Coleção não encontrada" });
    }

    for (const doc of collection.documents) {
      const filePath = path.join(uploadsDir, doc.fileUrl.replace("/uploads/", ""));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    await prisma.documentCollection.delete({ where: { id: collection.id } });
    return res.json({ success: true });
  } catch (error) {
    console.error("[Documents] Delete collection error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// POST /documents/collections/:id/cross-analysis — análise cruzada
router.post("/collections/:id/cross-analysis", async (req: AuthRequest, res) => {
  try {
    const collection = await prisma.documentCollection.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
      include: {
        documents: {
          where: { status: "completed" },
          select: { id: true, title: true, fileName: true, summary: true, keyFindings: true, topics: true, recommendations: true, swotAnalysis: true, conclusions: true },
        },
      },
    });

    if (!collection) {
      return res.status(404).json({ success: false, error: "Coleção não encontrada" });
    }

    if (collection.documents.length < 1) {
      return res.status(400).json({ success: false, error: "Nenhum documento analisado na coleção" });
    }

    await prisma.documentCollection.update({
      where: { id: collection.id },
      data: { crossAnalysisStatus: "processing" },
    });

    res.json({ success: true });

    (async () => {
      try {
        const ai = getAI();
        if (!ai) {
          await prisma.documentCollection.update({
            where: { id: collection.id },
            data: { crossAnalysisStatus: "failed" },
          });
          return;
        }

        const docsSummary = collection.documents.map((d, i) => {
          const findings = d.keyFindings ? JSON.stringify(d.keyFindings) : "N/A";
          const topics = d.topics ? JSON.stringify(d.topics) : "N/A";
          const recs = d.recommendations ? JSON.stringify(d.recommendations) : "N/A";
          return `\n--- DOCUMENTO ${i + 1}: "${d.title}" (${d.fileName}) ---\nRESUMO: ${d.summary || "N/A"}\nACHADOS: ${findings}\nTÓPICOS: ${topics}\nRECOMENDAÇÕES: ${recs}`;
        }).join("\n");

        const prompt = `Você é um ANALISTA SÊNIOR DE PESQUISA. Analise TODOS os documentos abaixo de forma CRUZADA e gere uma síntese integrada.

COLEÇÃO: "${collection.title}"
${collection.description ? `DESCRIÇÃO: ${collection.description}` : ""}
TOTAL DE DOCUMENTOS: ${collection.documents.length}

${docsSummary}

Sua missão: Cruzar os dados de TODOS os documentos e encontrar padrões, contradições, convergências e insights que só aparecem quando analisados em conjunto.

Responda em JSON válido:

{
  "executiveSummary": "Resumo executivo de 3-5 parágrafos que integra os achados de todos os documentos. O que emerge quando olhamos tudo junto?",

  "convergences": [
    { "finding": "Achado que aparece em múltiplos documentos", "documents": ["Nome do doc 1", "Nome do doc 2"], "significance": "Por que essa convergência é importante" }
  ],

  "contradictions": [
    { "topic": "Tema onde os documentos divergem", "perspectives": ["Perspectiva do doc A", "Perspectiva do doc B"], "analysis": "O que essa contradição revela" }
  ],

  "emergentPatterns": [
    { "pattern": "Padrão que só emerge da análise conjunta", "evidence": "Quais docs sustentam isso", "implication": "O que isso significa para o negócio/pesquisa" }
  ],

  "integratedRecommendations": [
    { "recommendation": "Recomendação baseada na análise cruzada", "priority": "alta|média|baixa", "basedOn": "Quais documentos sustentam", "details": "Detalhamento" }
  ],

  "gaps": [
    { "gap": "Lacuna ou tema não coberto pelos documentos", "suggestion": "O que fazer para preencher" }
  ],

  "overallAssessment": {
    "strengths": ["Ponto forte do conjunto de dados/pesquisas"],
    "weaknesses": ["Limitação do conjunto"],
    "overallConclusion": "Conclusão geral integrando tudo"
  },

  "suggestedNextSteps": [
    { "step": "Próximo passo recomendado", "rationale": "Por que é importante" }
  ]
}

REGRAS:
- Responda SOMENTE o JSON, sem texto antes ou depois.
- CRUZE os dados — não resuma cada documento separadamente.
- Identifique pelo menos 3 convergências, 2 contradições (se houver), 3 padrões emergentes.
- Recomendações devem ser baseadas na COMBINAÇÃO dos documentos.
- Tudo em português brasileiro, tom analítico e profissional.`;

        const response = await ai.chat(
          [{ role: "user", content: prompt }],
          { temperature: 0.3, maxTokens: 6000 }
        );

        const cleaned = response.content
          .replace(/```json\n?/g, "")
          .replace(/```\n?/g, "")
          .trim();

        const crossAnalysis = JSON.parse(cleaned);

        await prisma.documentCollection.update({
          where: { id: collection.id },
          data: { crossAnalysis, crossAnalysisStatus: "completed" },
        });

        console.log(`[Documents] Cross-analysis completed for collection ${collection.id}`);
      } catch (err) {
        console.error("[Documents] Cross-analysis error:", err);
        await prisma.documentCollection.update({
          where: { id: collection.id },
          data: { crossAnalysisStatus: "failed" },
        });
      }
    })();
  } catch (error) {
    console.error("[Documents] Cross-analysis error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// ==================== DOCUMENTOS INDIVIDUAIS ====================

// POST /documents/upload — upload + análise completa
router.post("/upload", upload.single("file"), async (req: AuthRequest, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, error: "Nenhum arquivo enviado" });
    }

    const ext = path.extname(file.originalname).toLowerCase();
    const fileUrl = `/uploads/documents/${file.filename}`;
    const baseName = path.basename(file.originalname, ext);

    const collectionId = req.body?.collectionId || null;

    const doc = await prisma.document.create({
      data: {
        title: baseName,
        fileName: file.originalname,
        fileType: ext.replace(".", ""),
        fileUrl,
        fileSize: file.size,
        status: "processing",
        createdById: req.userId!,
        ...(collectionId ? { collectionId } : {}),
      },
    });

    res.json({ success: true, data: doc });

    // Process in background
    (async () => {
      try {
        let extractedText = "";
        try {
          extractedText = await extractText(file.path, ext);
        } catch (err) {
          console.error("[Documents] Text extraction error:", err);
        }

        const wordCount = countWords(extractedText);
        const language = detectLanguage(extractedText);

        const analysis = await analyzeDocumentComprehensive(extractedText, file.originalname);

        await prisma.document.update({
          where: { id: doc.id },
          data: {
            extractedText: extractedText.substring(0, 100000),
            wordCount,
            language,
            summary: typeof analysis.summary === "string" ? analysis.summary : null,
            keyFindings: (analysis.keyFindings ?? undefined) as any,
            topics: (analysis.topics ?? undefined) as any,
            methodology: (analysis.methodology ?? undefined) as any,
            conclusions: (analysis.conclusions ?? undefined) as any,
            recommendations: (analysis.recommendations ?? undefined) as any,
            actionItems: (analysis.actionItems ?? undefined) as any,
            swotAnalysis: (analysis.swotAnalysis ?? undefined) as any,
            sentimentOverview: (analysis.sentimentOverview ?? undefined) as any,
            keyQuotes: (analysis.keyQuotes ?? undefined) as any,
            statisticalData: (analysis.statisticalData ?? undefined) as any,
            targetAudience: (analysis.targetAudience ?? undefined) as any,
            dataQuality: (analysis.dataQuality ?? undefined) as any,
            fullAnalysis: analysis as any,
            status: "completed",
          },
        });
        console.log(`[Documents] Analysis completed for ${doc.id}`);
      } catch (err) {
        console.error("[Documents] Background analysis error:", err);
        await prisma.document.update({
          where: { id: doc.id },
          data: { status: "failed" },
        });
      }
    })();
  } catch (error) {
    console.error("[Documents] Upload error:", error);
    const message = error instanceof Error ? error.message : "Erro ao processar documento";
    return res.status(500).json({ success: false, error: message });
  }
});

// GET /documents — listar documentos do usuário
router.get("/", async (req: AuthRequest, res) => {
  try {
    const documents = await prisma.document.findMany({
      where: { createdById: req.userId! },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        fileName: true,
        fileType: true,
        fileUrl: true,
        fileSize: true,
        wordCount: true,
        language: true,
        summary: true,
        status: true,
        createdAt: true,
        topics: true,
        keyFindings: true,
        sentimentOverview: true,
        strategyStatus: true,
      },
    });

    return res.json({ success: true, data: documents });
  } catch (error) {
    console.error("[Documents] List error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// GET /documents/:id — detalhes completos de um documento
router.get("/:id", async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
    });

    if (!doc) {
      return res.status(404).json({ success: false, error: "Documento não encontrado" });
    }

    return res.json({ success: true, data: doc });
  } catch (error) {
    console.error("[Documents] Get error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// PUT /documents/:id — atualizar título
router.put("/:id", async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
    });

    if (!doc) {
      return res.status(404).json({ success: false, error: "Documento não encontrado" });
    }

    const updated = await prisma.document.update({
      where: { id: doc.id },
      data: { title: req.body.title },
    });

    return res.json({ success: true, data: updated });
  } catch (error) {
    console.error("[Documents] Update error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// POST /documents/:id/reanalyze — reanalisar documento
router.post("/:id/reanalyze", async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
    });

    if (!doc) {
      return res.status(404).json({ success: false, error: "Documento não encontrado" });
    }

    if (!doc.extractedText) {
      return res.status(400).json({ success: false, error: "Documento sem texto extraído" });
    }

    await prisma.document.update({
      where: { id: doc.id },
      data: { status: "processing" },
    });

    res.json({ success: true });

    (async () => {
      try {
        const analysis = await analyzeDocumentComprehensive(doc.extractedText!, doc.fileName);
        await prisma.document.update({
          where: { id: doc.id },
          data: {
            summary: typeof analysis.summary === "string" ? analysis.summary : null,
            keyFindings: (analysis.keyFindings ?? undefined) as any,
            topics: (analysis.topics ?? undefined) as any,
            methodology: (analysis.methodology ?? undefined) as any,
            conclusions: (analysis.conclusions ?? undefined) as any,
            recommendations: (analysis.recommendations ?? undefined) as any,
            actionItems: (analysis.actionItems ?? undefined) as any,
            swotAnalysis: (analysis.swotAnalysis ?? undefined) as any,
            sentimentOverview: (analysis.sentimentOverview ?? undefined) as any,
            keyQuotes: (analysis.keyQuotes ?? undefined) as any,
            statisticalData: (analysis.statisticalData ?? undefined) as any,
            targetAudience: (analysis.targetAudience ?? undefined) as any,
            dataQuality: (analysis.dataQuality ?? undefined) as any,
            fullAnalysis: analysis as any,
            status: "completed",
          },
        });
      } catch (err) {
        console.error("[Documents] Reanalysis error:", err);
        await prisma.document.update({
          where: { id: doc.id },
          data: { status: "failed" },
        });
      }
    })();
  } catch (error) {
    console.error("[Documents] Reanalyze error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// POST /documents/:id/generate-strategy — gerar análise estratégica
router.post("/:id/generate-strategy", async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
    });

    if (!doc) {
      return res.status(404).json({ success: false, error: "Documento não encontrado" });
    }

    if (!doc.extractedText && !doc.summary) {
      return res.status(400).json({ success: false, error: "Documento sem conteúdo analisado" });
    }

    await prisma.document.update({
      where: { id: doc.id },
      data: { strategyStatus: "processing" },
    });

    res.json({ success: true });

    (async () => {
      try {
        const ai = getAI();
        if (!ai) {
          await prisma.document.update({
            where: { id: doc.id },
            data: { strategyStatus: "failed" },
          });
          return;
        }

        const context = doc.summary
          ? `RESUMO DO DOCUMENTO:\n${doc.summary}`
          : `TEXTO DO DOCUMENTO:\n${(doc.extractedText || "").substring(0, 20000)}`;

        const findingsText = doc.keyFindings
          ? `\n\nACHADOS-CHAVE:\n${JSON.stringify(doc.keyFindings, null, 2)}`
          : "";

        const recommendationsText = doc.recommendations
          ? `\n\nRECOMENDAÇÕES DA ANÁLISE:\n${JSON.stringify(doc.recommendations, null, 2)}`
          : "";

        const swotText = doc.swotAnalysis
          ? `\n\nANÁLISE SWOT:\n${JSON.stringify(doc.swotAnalysis, null, 2)}`
          : "";

        const prompt = `Você é um CONSULTOR SÊNIOR de pesquisa especializado em transformar resultados de pesquisa em apresentações memoráveis para clientes.

CONTEXTO: Uma empresa de pesquisa realizou um estudo e agora precisa apresentar os resultados para o CLIENTE que contratou a pesquisa. O documento abaixo contém os dados/resultados dessa pesquisa. Sua missão é ajudar o pesquisador a CONTAR A HISTÓRIA da pesquisa para o cliente — de forma clara, impactante e que gere valor.

DOCUMENTO DA PESQUISA: "${doc.title}" (${doc.fileName})
${context}${findingsText}${recommendationsText}${swotText}

Responda em JSON válido com EXATAMENTE esta estrutura:

{
  "storytelling": {
    "hook": "Frase de abertura impactante para iniciar a apresentação ao cliente. Algo que conecte com a dor/necessidade que motivou a pesquisa. Ex: 'Quando iniciamos essa pesquisa, a pergunta era simples — mas as respostas mudaram tudo.'",
    "narrative": "Narrativa completa de como contar a história da pesquisa ao cliente. Escreva em 5-7 parágrafos como um ROTEIRO que o pesquisador vai seguir na reunião. Inclua: (1) Por que essa pesquisa foi feita / contexto, (2) Como foi conduzida / metodologia resumida, (3) O que descobrimos — os achados principais, (4) O que surpreendeu / insights inesperados, (5) O que isso significa para o negócio do cliente, (6) O que recomendamos como próximos passos. Use tom profissional mas acessível, como se estivesse conversando com o CEO.",
    "emotionalAnchors": ["Insight que gera identificação com o problema do cliente", "Descoberta que surpreende e engaja", "Dado que prova valor da pesquisa"],
    "keyDataPoints": ["Número/dado mais impactante para destacar na apresentação", "Dado 2 que reforça a narrativa", "Dado 3 comparativo"],
    "closingStatement": "Frase de encerramento que conecta os achados da pesquisa com o futuro do negócio do cliente"
  },

  "actionPlan": {
    "immediate": [
      { "action": "Ação que o cliente deve tomar imediatamente com base na pesquisa (0-30 dias)", "impact": "alto|médio|baixo", "effort": "alto|médio|baixo", "details": "Justificativa baseada nos dados da pesquisa" }
    ],
    "shortTerm": [
      { "action": "Ação de curto prazo recomendada (1-3 meses)", "impact": "alto|médio|baixo", "effort": "alto|médio|baixo", "details": "Como os dados da pesquisa sustentam essa recomendação" }
    ],
    "longTerm": [
      { "action": "Estratégia de longo prazo baseada nos padrões identificados (3-12 meses)", "impact": "alto|médio|baixo", "effort": "alto|médio|baixo", "details": "Visão estratégica fundamentada nos achados" }
    ]
  },

  "improvements": {
    "doingWell": ["O que a pesquisa revelou que o cliente já faz bem — sempre começar reconhecendo os pontos fortes"],
    "needsAttention": [
      { "area": "Área que a pesquisa identificou como problemática", "urgency": "crítica|alta|média", "suggestion": "Recomendação específica de como melhorar, baseada nos achados" }
    ],
    "hiddenOpportunities": [
      { "opportunity": "Oportunidade que os dados revelam mas que talvez o cliente não tenha percebido", "potential": "Qual o potencial de impacto", "howToCapture": "Passo a passo para aproveitar" }
    ]
  },

  "presentationOutline": {
    "title": "Título sugerido para a apresentação dos resultados da pesquisa",
    "slides": [
      { "title": "Título do slide", "content": "O que apresentar — com foco em contar a história da pesquisa", "talkingPoints": ["O que falar neste momento", "Ponto 2"] }
    ],
    "duration": "Duração estimada da apresentação",
    "audience": "Perfil do público (ex: diretoria, gerentes, time de marketing)"
  },

  "risks": [
    {
      "risk": "Risco que a pesquisa identificou para o negócio do cliente",
      "probability": "alta|média|baixa",
      "impact": "alto|médio|baixo",
      "mitigation": "Como o cliente pode se proteger, segundo os dados"
    }
  ],

  "strategicQuestions": [
    {
      "question": "Pergunta que o pesquisador deve fazer ao cliente durante a apresentação para gerar reflexão",
      "why": "Por que essa pergunta é estratégica neste momento",
      "expectedInsight": "Que tipo de conversa/decisão essa pergunta provoca"
    }
  ],

  "estimatedImpact": {
    "summary": "Resumo do que pode mudar no negócio do cliente se ele seguir as recomendações da pesquisa",
    "metrics": [
      { "metric": "Indicador que a pesquisa sugere monitorar", "current": "Situação atual identificada pela pesquisa", "target": "Meta recomendada", "timeframe": "Prazo sugerido" }
    ],
    "quickWins": ["Resultado rápido que o cliente pode obter já aplicando os achados da pesquisa", "Outro quick win"]
  }
}

REGRAS CRÍTICAS:
- Responda SOMENTE o JSON, sem texto antes ou depois.
- Pense como um CONSULTOR DE PESQUISA apresentando resultados ao cliente que PAGOU pela pesquisa.
- O storytelling deve ser um ROTEIRO REAL que o pesquisador possa seguir na reunião de apresentação.
- Sempre conecte recomendações com DADOS CONCRETOS encontrados na pesquisa — nada genérico.
- O tom deve ser profissional mas acessível — como se falasse com um CEO ocupado que quer respostas claras.
- A estrutura de apresentação deve ter 8-12 slides, pensada para uma reunião presencial ou por vídeo.
- Inclua pelo menos 3 ações imediatas, 3 de curto prazo e 2 de longo prazo.
- Identifique pelo menos 3 riscos e 5 perguntas estratégicas para provocar reflexão no cliente.
- Tudo em português brasileiro, tom de consultoria premium.`;

        const response = await ai.chat(
          [{ role: "user", content: prompt }],
          { temperature: 0.4, maxTokens: 6000 }
        );

        const cleaned = response.content
          .replace(/```json\n?/g, "")
          .replace(/```\n?/g, "")
          .trim();

        const strategy = JSON.parse(cleaned);

        await prisma.document.update({
          where: { id: doc.id },
          data: {
            strategy,
            strategyStatus: "completed",
          },
        });

        console.log(`[Documents] Strategy generated for ${doc.id}`);
      } catch (err) {
        console.error("[Documents] Strategy generation error:", err);
        await prisma.document.update({
          where: { id: doc.id },
          data: { strategyStatus: "failed" },
        });
      }
    })();
  } catch (error) {
    console.error("[Documents] Generate strategy error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// DELETE /documents/:id — excluir documento
router.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const doc = await prisma.document.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
    });

    if (!doc) {
      return res.status(404).json({ success: false, error: "Documento não encontrado" });
    }

    const filePath = path.join(uploadsDir, doc.fileUrl.replace("/uploads/", ""));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    await prisma.document.delete({ where: { id: doc.id } });

    return res.json({ success: true });
  } catch (error) {
    console.error("[Documents] Delete error:", error);
    return res.status(500).json({ success: false, error: "Erro interno" });
  }
});

export { router as documentRouter };
