import { Router } from "express";
import { prisma } from "@kit-pulse/database";
import { AIService } from "@kit-pulse/ai-core";
import { authenticate, AuthRequest, verifyStudyOwnership } from "../middleware/auth";
import { z } from "zod";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import fs from "fs";
import path from "path";

export const storyRouter = Router();
storyRouter.use(authenticate);

function getAIService(): AIService | null {
  const openaiKey = process.env.OPENAI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;
  if (!openaiKey && !anthropicKey) return null;
  return new AIService({
    defaultProvider: openaiKey ? "openai" : "anthropic",
    openai: openaiKey ? { apiKey: openaiKey } : undefined,
    anthropic: anthropicKey ? { apiKey: anthropicKey } : undefined,
  });
}

function getOpenAI(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({ apiKey });
}

function getGoogleAI(): GoogleGenAI | null {
  const apiKey = process.env.GOOGLE_AI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

const uploadsDir = process.env.UPLOADS_DIR || "./uploads";

async function generateImage(prompt: string): Promise<string | null> {
  const google = getGoogleAI();
  if (!google) {
    console.error("[Imagen 4] GOOGLE_AI_API_KEY not configured");
    return null;
  }

  try {
    const enhancedPrompt = `${prompt}. High resolution, 4K quality, sharp details, professional color grading.`;
    console.log(`[Imagen 4] Generating: "${enhancedPrompt.slice(0, 100)}..."`);

    const response = await google.models.generateImages({
      model: "imagen-4.0-generate-001",
      prompt: enhancedPrompt,
      config: {
        numberOfImages: 1,
        aspectRatio: "16:9",
      },
    });

    const imgData = response.generatedImages?.[0]?.image?.imageBytes;
    if (!imgData) {
      console.warn("[Imagen 4] No image data in response");
      return null;
    }

    const imgDir = path.join(uploadsDir, "images");
    if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });

    const filename = `scene-${Date.now()}.png`;
    const buffer = Buffer.from(imgData, "base64");
    fs.writeFileSync(path.join(imgDir, filename), buffer);

    console.log(`[Imagen 4] Saved: ${filename} (${buffer.length} bytes)`);
    return `/uploads/images/${filename}`;
  } catch (error) {
    console.error("[Imagen 4] Error:", error);
    return null;
  }
}

function buildVideoPrompt(sceneTitle: string, imagePrompt: string): string {
  return `Slow cinematic camera movement over a beautiful editorial illustration. The scene depicts: ${imagePrompt}. Smooth dolly zoom, gentle parallax effect, atmospheric lighting with subtle lens flare. No text overlays, no people talking. Style: professional documentary b-roll, 24fps film look, shallow depth of field, warm color grading.`;
}

async function generateSceneVideo(prompt: string, sceneId: string, sceneTitle?: string): Promise<string | null> {
  const google = getGoogleAI();
  if (!google) {
    console.error("[Veo 3] GOOGLE_AI_API_KEY not configured");
    return null;
  }

  try {
    const videoPrompt = buildVideoPrompt(sceneTitle || "", prompt);
    console.log(`[Veo 3] Generating video for scene ${sceneId}: "${videoPrompt.slice(0, 100)}..."`);

    let operation = await google.models.generateVideos({
      model: "veo-3.0-generate-001",
      prompt: videoPrompt,
      config: {
        aspectRatio: "16:9",
        numberOfVideos: 1,
      },
    });

    const maxAttempts = 60;
    for (let i = 0; i < maxAttempts; i++) {
      if (operation.done) break;
      console.log(`[Veo 3] Polling ${i + 1}/${maxAttempts}...`);
      await new Promise((r) => setTimeout(r, 10000));
      operation = await google.operations.getVideosOperation({ operation: operation });
    }

    if (!operation.done) {
      console.warn("[Veo 3] Timed out waiting for video (10 min)");
      return null;
    }

    const videoFile = (operation as any).response?.generatedVideos?.[0]?.video;
    if (!videoFile) {
      console.warn("[Veo 3] No video file in response");
      return null;
    }

    const videoDir = path.join(uploadsDir, "videos");
    if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });
    const filename = `scene-${sceneId}.mp4`;
    const filepath = path.join(videoDir, filename);

    console.log(`[Veo 3] Downloading video file...`);
    await google.files.download({ file: videoFile, downloadPath: filepath });

    const stats = fs.statSync(filepath);
    console.log(`[Veo 3] Saved: ${filename} (${stats.size} bytes)`);
    return `/uploads/videos/${filename}`;
  } catch (error) {
    console.error("[Veo 3] Error:", error);
    return null;
  }
}

async function generateNarrationAudio(text: string, sceneId: string): Promise<string | null> {
  const openai = getOpenAI();
  if (!openai) {
    console.error("TTS: OpenAI not configured (OPENAI_API_KEY missing)");
    return null;
  }

  try {
    const audioDir = path.join(uploadsDir, "audio");
    if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir, { recursive: true });

    console.log(`TTS: Generating narration for scene ${sceneId} (${text.length} chars)...`);
    const response = await openai.audio.speech.create({
      model: "tts-1",
      voice: "nova",
      input: text.substring(0, 4096),
      response_format: "mp3",
    });

    const buffer = Buffer.from(await response.arrayBuffer());
    const filename = `narration-${sceneId}.mp3`;
    const filepath = path.join(audioDir, filename);
    fs.writeFileSync(filepath, buffer);
    console.log(`TTS: Saved ${filepath} (${buffer.length} bytes)`);
    return `/uploads/audio/${filename}`;
  } catch (error) {
    console.error("TTS generation error:", error);
    return null;
  }
}

// Listar stories de um estudo
storyRouter.get("/study/:studyId", async (req: AuthRequest, res) => {
  try {
    const study = await verifyStudyOwnership(req.params.studyId as string, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const stories = await prisma.story.findMany({
      where: { studyId: req.params.studyId as string },
      include: { _count: { select: { scenes: true } } },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: stories });
  } catch (error) {
    console.error("List stories error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

// Obter story completa com cenas
storyRouter.get("/:id", async (req: AuthRequest, res) => {
  try {
    const story = await prisma.story.findUnique({
      where: { id: req.params.id as string },
      include: { scenes: { orderBy: { order: "asc" } }, study: { select: { title: true } } },
    });
    if (!story) {
      res.status(404).json({ success: false, error: "Story não encontrada" });
      return;
    }
    const study = await verifyStudyOwnership(story.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    res.json({ success: true, data: story });
  } catch (error) {
    console.error("Get story error:", error);
    res.status(500).json({ success: false, error: "Erro interno" });
  }
});

storyRouter.put("/:id", async (req: AuthRequest, res) => {
  try {
    const story = await prisma.story.findUnique({ where: { id: req.params.id as string } });
    if (!story) {
      res.status(404).json({ success: false, error: "Story não encontrada" });
      return;
    }
    const study = await verifyStudyOwnership(story.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    const { title, summary, narrative } = req.body;
    const updated = await prisma.story.update({
      where: { id: story.id },
      data: {
        ...(title && { title }),
        ...(summary && { summary }),
        ...(narrative && { narrative }),
      },
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Update story error:", error);
    res.status(500).json({ success: false, error: "Erro ao atualizar story" });
  }
});

storyRouter.delete("/:id", async (req: AuthRequest, res) => {
  try {
    const story = await prisma.story.findUnique({ where: { id: req.params.id as string } });
    if (!story) {
      res.status(404).json({ success: false, error: "Story não encontrada" });
      return;
    }
    const study = await verifyStudyOwnership(story.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    await prisma.$transaction([
      prisma.storyScene.deleteMany({ where: { storyId: story.id } }),
      prisma.story.delete({ where: { id: story.id } }),
    ]);
    res.json({ success: true });
  } catch (error) {
    console.error("Delete story error:", error);
    res.status(500).json({ success: false, error: "Erro ao excluir story" });
  }
});

const generateStorySchema = z.object({
  studyId: z.string(),
  generateImages: z.boolean().optional(),
  generateVideos: z.boolean().optional(),
  generateAudio: z.boolean().optional(),
});

// Gerar uma Story completa com cenas e imagens
storyRouter.post("/generate", async (req: AuthRequest, res) => {
  try {
    const body = generateStorySchema.parse(req.body);
    const study = await verifyStudyOwnership(body.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    const ai = getAIService();

    if (!ai) {
      res.status(400).json({
        success: false,
        error: "IA não configurada. Verifique as configurações do servidor.",
      });
      return;
    }

    const studyWithData = await prisma.study.findUnique({
      where: { id: body.studyId },
      include: {
        insights: { include: { theme: true, interview: { select: { participantName: true } } } },
        insightThemes: true,
        interviews: { where: { status: "COMPLETED" }, select: { participantName: true } },
        synthesis: true,
      },
    });

    if (!studyWithData) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }

    if (studyWithData.insights.length === 0) {
      res.status(400).json({ success: false, error: "Nenhum insight para gerar story. Sintetize as entrevistas primeiro." });
      return;
    }

    const insightsContext = studyWithData.insights
      .map((i) => {
        const quotes = i.quotes as string[] | null;
        return `- ${i.title}: ${i.content} [Tema: ${i.theme?.name || "N/A"}] [Sentimento: ${i.sentiment}] [Importância: ${i.importance}/5]${quotes?.length ? ` Citações: ${quotes.map((q) => `"${q}"`).join("; ")}` : ""}${i.interview ? ` (${i.interview.participantName})` : ""}`;
      })
      .join("\n");

    const response = await ai.chat([
      {
        role: "system",
        content: `Você é um storyteller de pesquisa que transforma insights qualitativos em narrativas executivas impactantes e visuais.

Gere uma Story que será apresentada como uma experiência visual interativa com cenas ilustradas por IA.

Responda APENAS com JSON válido:
{
  "title": "Título impactante da Story",
  "summary": "Resumo executivo de 2-3 frases",
  "narrative": "Narrativa executiva completa (3-5 parágrafos) que conecta todos os insights em uma história coerente e acionável",
  "scenes": [
    {
      "order": 1,
      "title": "Título da cena",
      "narration": "Texto narrativo da cena (2-3 parágrafos, escrita envolvente)",
      "imagePrompt": "Prompt DETALHADO em inglês para Imagen 4 (Google). Descreva a CENA VISUAL com riqueza: composição, objetos, cores, iluminação, estilo artístico. Exemplo bom: 'A vast open landscape with a winding golden path leading toward a glowing city on the horizon, warm sunset light, editorial illustration style, minimalist, clean lines, muted earth tones with pops of gold'. Exemplo ruim: 'An image about customer satisfaction'. Sempre inclua: estilo visual, paleta de cores, composição, iluminação.",
      "quotes": ["Citação relevante do participante 1", "Citação 2"],
      "insightRef": "Título do insight principal desta cena"
    }
  ]
}

REGRAS:
1. Crie 4-6 cenas que formem uma narrativa coerente.
2. Cada cena deve ilustrar 1-2 insights com evidências.
3. Use linguagem executiva mas envolvente — como um artigo da Harvard Business Review.
4. Os imagePrompts DEVEM ser descritivos e visuais (mínimo 30 palavras cada). Descreva a cena como se fosse um diretor de arte: composição, objetos, cores, iluminação, estilo. Use metáforas visuais fortes. NÃO descreva conceitos abstratos — descreva IMAGENS concretas.
5. Inclua citações dos participantes como evidência emocional.
6. A narrativa deve ter começo (contexto), meio (descobertas) e fim (implicações/recomendações).
7. Conecte os insights em um arco narrativo, não apenas liste-os.
8. Cada imagePrompt deve gerar uma imagem editorial profissional tipo revista/apresentação corporativa.`,
      },
      {
        role: "user",
        content: `Crie uma Story para o estudo "${studyWithData.title}":

Objetivo: ${studyWithData.objective || "N/A"}
Participantes entrevistados: ${studyWithData.interviews.map((i) => i.participantName).join(", ")}
Temas: ${studyWithData.insightThemes.map((t) => t.name).join(", ")}

Insights:
${insightsContext}

${studyWithData.synthesis?.executiveSummary ? `Síntese: ${studyWithData.synthesis.executiveSummary}` : ""}`,
      },
    ]);

    let parsed;
    try {
      const clean = response.content.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim();
      parsed = JSON.parse(clean);
    } catch {
      res.status(500).json({ success: false, error: "Erro ao processar resposta da IA" });
      return;
    }

    const story = await prisma.story.create({
      data: {
        studyId: body.studyId,
        title: parsed.title,
        summary: parsed.summary,
        narrative: parsed.narrative,
        status: body.generateImages ? "generating" : "published",
      },
    });

    const scenes = [];
    for (const scene of parsed.scenes || []) {
      let imageUrl: string | null = null;
      let videoUrl: string | null = null;
      let audioUrl: string | null = null;

      const sceneRecord = await prisma.storyScene.create({
        data: {
          storyId: story.id,
          order: scene.order,
          title: scene.title,
          narration: scene.narration,
          insightRef: scene.insightRef,
          imagePrompt: scene.imagePrompt,
          quotes: scene.quotes,
        },
      });

      if (body.generateImages && scene.imagePrompt) {
        imageUrl = await generateImage(scene.imagePrompt);
      }

      if (body.generateVideos && scene.imagePrompt) {
        videoUrl = await generateSceneVideo(scene.imagePrompt, sceneRecord.id, scene.title);
      }

      if (body.generateAudio && scene.narration) {
        audioUrl = await generateNarrationAudio(scene.narration, sceneRecord.id);
      }

      const updated = await prisma.storyScene.update({
        where: { id: sceneRecord.id },
        data: { imageUrl, videoUrl, audioUrl },
      });
      scenes.push(updated);
    }

    await prisma.story.update({
      where: { id: story.id },
      data: { status: "published" },
    });

    res.json({
      success: true,
      data: { ...story, scenes },
    });
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ success: false, error: error.errors[0].message });
      return;
    }
    console.error("Generate story error:", error);
    const isQuota = error?.status === 429 || error?.message?.includes("quota");
    res.status(isQuota ? 429 : 500).json({
      success: false,
      error: isQuota
        ? "Limite de uso atingido. Aguarde alguns minutos e tente novamente."
        : "Erro ao gerar story",
    });
  }
});

// Gerar video para uma cena individual
storyRouter.post("/scenes/:sceneId/generate-video", async (req: AuthRequest, res) => {
  try {
    const scene = await prisma.storyScene.findUnique({
      where: { id: req.params.sceneId as string },
      include: { story: { select: { studyId: true } } },
    });
    if (!scene) {
      res.status(404).json({ success: false, error: "Cena não encontrada" });
      return;
    }
    const study = await verifyStudyOwnership(scene.story.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    if (!scene.imagePrompt) {
      res.status(400).json({ success: false, error: "Cena sem prompt de imagem" });
      return;
    }
    if (!process.env.GOOGLE_AI_API_KEY) {
      res.status(400).json({ success: false, error: "Geração de mídia não configurada. Verifique as configurações do servidor." });
      return;
    }

    const videoUrl = await generateSceneVideo(scene.imagePrompt as string, scene.id);
    if (!videoUrl) {
      res.status(500).json({ success: false, error: "Falha ao gerar vídeo" });
      return;
    }

    const updated = await prisma.storyScene.update({
      where: { id: scene.id },
      data: { videoUrl },
    });
    res.json({ success: true, data: updated });
  } catch (error: any) {
    console.error("Generate scene video error:", error);
    const isQuota = error?.status === 429 || error?.message?.includes("quota");
    res.status(isQuota ? 429 : 500).json({
      success: false,
      error: isQuota
        ? "Limite de uso atingido. Aguarde alguns minutos e tente novamente."
        : "Erro ao gerar vídeo da cena",
    });
  }
});

// Gerar narração de áudio para uma cena individual
storyRouter.post("/scenes/:sceneId/generate-audio", async (req: AuthRequest, res) => {
  try {
    const scene = await prisma.storyScene.findUnique({
      where: { id: req.params.sceneId as string },
      include: { story: { select: { studyId: true } } },
    });
    if (!scene) {
      res.status(404).json({ success: false, error: "Cena não encontrada" });
      return;
    }
    const study = await verifyStudyOwnership(scene.story.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    if (!process.env.OPENAI_API_KEY) {
      res.status(400).json({ success: false, error: "IA não configurada. Verifique as configurações do servidor." });
      return;
    }

    const audioUrl = await generateNarrationAudio(scene.narration, scene.id);
    if (!audioUrl) {
      res.status(500).json({ success: false, error: "Falha ao gerar narração. Verifique os logs do servidor." });
      return;
    }

    const updated = await prisma.storyScene.update({
      where: { id: scene.id },
      data: { audioUrl },
    });
    res.json({ success: true, data: updated });
  } catch (error) {
    console.error("Generate scene audio error:", error);
    const msg = error instanceof Error ? error.message : "Erro ao gerar áudio da cena";
    res.status(500).json({ success: false, error: msg });
  }
});

// Gerar vídeo-apresentação com IA (Veo 3)
storyRouter.post("/:id/generate-presentation", async (req: AuthRequest, res) => {
  try {
    const google = getGoogleAI();
    if (!google) {
      res.status(400).json({ success: false, error: "Geração de mídia não configurada. Verifique as configurações do servidor." });
      return;
    }

    const story = await prisma.story.findUnique({
      where: { id: req.params.id as string },
      include: { scenes: { orderBy: { order: "asc" } } },
    });
    if (!story) {
      res.status(404).json({ success: false, error: "Story não encontrada" });
      return;
    }
    const study = await verifyStudyOwnership(story.studyId, req.userId!);
    if (!study) {
      res.status(404).json({ success: false, error: "Pesquisa não encontrada" });
      return;
    }
    if (!story.narrative) {
      res.status(400).json({ success: false, error: "Story sem narrativa para apresentar" });
      return;
    }

    await prisma.story.update({
      where: { id: story.id },
      data: { presentationStatus: "processing" },
    });

    const storyTitle = story.title.substring(0, 100);

    const videoPrompt = `A professional female researcher in her 30s presents findings in a modern, well-lit studio. She speaks directly to the camera in Portuguese Brazilian, explaining the key insights of the study "${storyTitle}". She gestures naturally while speaking. The background is a clean, minimalist office with soft warm lighting, bookshelves slightly out of focus. Camera: medium close-up, shallow depth of field, 24fps cinematic look. The mood is confident and engaging, like a TED talk or corporate keynote.`;

    try {
      console.log(`[Veo 3 Presentation] Generating for story ${story.id}...`);

      let operation = await google.models.generateVideos({
        model: "veo-3.0-generate-001",
        prompt: videoPrompt,
        config: {
          aspectRatio: "16:9",
          numberOfVideos: 1,
        },
      });

      const maxAttempts = 60;
      for (let i = 0; i < maxAttempts; i++) {
        if (operation.done) break;
        console.log(`[Veo 3 Presentation] Polling ${i + 1}/${maxAttempts}...`);
        await new Promise((r) => setTimeout(r, 10000));
        operation = await google.operations.getVideosOperation({ operation: operation });
      }

      if (!operation.done) {
        console.warn("[Veo 3 Presentation] Timed out (10 min)");
        await prisma.story.update({
          where: { id: story.id },
          data: { presentationStatus: "failed" },
        });
        res.status(500).json({ success: false, error: "Timeout na geração do vídeo" });
        return;
      }

      const videoFile = (operation as any).response?.generatedVideos?.[0]?.video;
      if (!videoFile) {
        console.warn("[Veo 3 Presentation] No video file in response");
        await prisma.story.update({
          where: { id: story.id },
          data: { presentationStatus: "failed" },
        });
        res.status(500).json({ success: false, error: "Nenhum vídeo gerado" });
        return;
      }

      const videoDir = path.join(uploadsDir, "presentations");
      if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });

      const filename = `presentation-${story.id}.mp4`;
      const filepath = path.join(videoDir, filename);

      console.log(`[Veo 3 Presentation] Downloading video...`);
      await google.files.download({ file: videoFile, downloadPath: filepath });

      const stats = fs.statSync(filepath);
      const localUrl = `/uploads/presentations/${filename}`;

      console.log(`[Veo 3 Presentation] Saved: ${filename} (${stats.size} bytes)`);

      await prisma.story.update({
        where: { id: story.id },
        data: { presentationVideoUrl: localUrl, presentationStatus: "completed" },
      });

      res.json({ success: true, data: { presentationVideoUrl: localUrl } });
    } catch (veoError: any) {
      console.error("[Veo 3 Presentation] Error:", veoError);
      await prisma.story.update({
        where: { id: story.id },
        data: { presentationStatus: "failed" },
      });
      const isQuota = veoError?.status === 429 || veoError?.message?.includes("quota");
      res.status(isQuota ? 429 : 500).json({
        success: false,
        error: isQuota
          ? "Limite de uso atingido. Aguarde alguns minutos e tente novamente."
          : "Erro ao gerar vídeo de apresentação. Tente novamente.",
      });
    }
  } catch (error) {
    console.error("Generate presentation error:", error);
    res.status(500).json({ success: false, error: "Erro ao gerar apresentação" });
  }
});
