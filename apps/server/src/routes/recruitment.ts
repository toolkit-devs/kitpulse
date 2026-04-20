import { Router, Response } from "express";
import { prisma } from "@kit-pulse/database";
import { authenticate, AuthRequest } from "../middleware/auth";
import { z } from "zod";
import { tavily } from "@tavily/core";
import OpenAI from "openai";

const router = Router();
router.use(authenticate);

const createSearchSchema = z.object({
  title: z.string().min(1),
  profileDescription: z.string().min(10),
  criteria: z.record(z.any()).optional(),
});

function getOpenAI(): OpenAI | null {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return null;
  return new OpenAI({ apiKey: key });
}

function getTavily() {
  const key = process.env.TAVILY_API_KEY;
  if (!key) return null;
  return tavily({ apiKey: key });
}

// POST /recruitment — criar busca e disparar processamento
router.post("/", async (req: AuthRequest, res: Response) => {
  try {
    const data = createSearchSchema.parse(req.body);

    const search = await prisma.recruitmentSearch.create({
      data: {
        title: data.title,
        profileDescription: data.profileDescription,
        criteria: data.criteria || {},
        status: "processing",
        createdById: req.userId!,
      },
    });

    processSearch(search.id, data.profileDescription).catch((err) => {
      console.error(`[Recruitment] Error processing search ${search.id}:`, err);
    });

    res.json({ success: true, data: search });
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      return res.status(400).json({ success: false, error: err.errors });
    }
    console.error("[Recruitment] Create error:", err);
    res.status(500).json({ success: false, error: "Erro ao criar busca" });
  }
});

// GET /recruitment — listar buscas do usuário
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const searches = await prisma.recruitmentSearch.findMany({
      where: { createdById: req.userId! },
      orderBy: { createdAt: "desc" },
    });
    res.json({ success: true, data: searches });
  } catch (err) {
    console.error("[Recruitment] List error:", err);
    res.status(500).json({ success: false, error: "Erro ao listar buscas" });
  }
});

// GET /recruitment/:id — detalhe com resultados
router.get("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const search = await prisma.recruitmentSearch.findFirst({
      where: { id: req.params.id as string, createdById: req.userId! },
    });
    if (!search) {
      return res.status(404).json({ success: false, error: "Busca não encontrada" });
    }
    res.json({ success: true, data: search });
  } catch (err) {
    console.error("[Recruitment] Get error:", err);
    res.status(500).json({ success: false, error: "Erro ao buscar detalhe" });
  }
});

// DELETE /recruitment/:id — apagar busca
router.delete("/:id", async (req: AuthRequest, res: Response) => {
  try {
    const id = req.params.id as string;
    const search = await prisma.recruitmentSearch.findFirst({
      where: { id, createdById: req.userId! },
    });
    if (!search) {
      return res.status(404).json({ success: false, error: "Busca não encontrada" });
    }
    await prisma.recruitmentSearch.delete({ where: { id } });
    res.json({ success: true });
  } catch (err) {
    console.error("[Recruitment] Delete error:", err);
    res.status(500).json({ success: false, error: "Erro ao deletar busca" });
  }
});

async function processSearch(searchId: string, profileDescription: string) {
  const openai = getOpenAI();
  const tv = getTavily();

  if (!openai || !tv) {
    await prisma.recruitmentSearch.update({
      where: { id: searchId },
      data: { status: "failed", results: { error: "API keys não configuradas (OpenAI ou Tavily)" } },
    });
    return;
  }

  try {
    // Step 1: GPT-4o generates search queries focused on HUNTING GROUNDS
    const queryGeneration = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `Você é um especialista em recrutamento de participantes para pesquisas qualitativas no Brasil.

O objetivo NÃO é encontrar perfis individuais famosos. O objetivo é encontrar LOCAIS DE RECRUTAMENTO:
- Postagens com muitos comentários onde o público-alvo interage
- Páginas e perfis de influenciadores/marcas que o público-alvo segue
- Grupos do Facebook, subreddits, servidores Discord onde esse público participa
- Hashtags ativas no Instagram/TikTok usadas por esse público
- Fóruns, blogs e comunidades online brasileiras sobre o tema
- Eventos, meetups ou listas onde esse público se cadastra

Gere EXATAMENTE 10 queries de busca variadas:
1. Hashtags do Instagram populares para esse público (ex: "#havaianas #chinelo #moda site:instagram.com")
2. Postagens virais/engajadas sobre o tema (ex: "havaianas post comentários site:instagram.com")
3. Influenciadores/páginas que esse público segue (ex: "influenciador havaianas são paulo instagram")
4. Grupos do Facebook ativos (ex: "grupo facebook havaianas chinelo são paulo")
5. Comunidades Reddit em português (ex: "site:reddit.com havaianas brasil moda")
6. Threads/posts do Twitter/X sobre o tema (ex: "site:x.com havaianas são paulo")
7. TikTok creators e hashtags (ex: "tiktok havaianas trend criador")
8. Fóruns e blogs brasileiros (ex: "fórum comunidade havaianas moda brasil")
9. Discord/Telegram/WhatsApp grupos (ex: "grupo whatsapp telegram discord moda chinelo")
10. Eventos, meetups, listas de email (ex: "evento meetup pesquisa moda calçado são paulo")

Use termos em português. Adapte TUDO ao perfil descrito.
Responda APENAS com um JSON array de strings.`,
        },
        { role: "user", content: profileDescription },
      ],
      temperature: 0.7,
    });

    let queries: string[] = [];
    try {
      const raw = queryGeneration.choices[0]?.message?.content?.trim() || "[]";
      queries = JSON.parse(raw);
    } catch {
      queries = [
        `${profileDescription} hashtag site:instagram.com`,
        `${profileDescription} post comentários engajamento`,
        `${profileDescription} influenciador instagram`,
        `${profileDescription} grupo facebook`,
        `${profileDescription} site:reddit.com brasil`,
        `${profileDescription} site:x.com`,
        `${profileDescription} tiktok criador trend`,
        `${profileDescription} fórum blog comunidade brasil`,
        `${profileDescription} grupo whatsapp telegram discord`,
        `${profileDescription} evento meetup lista`,
      ];
    }

    // Step 2: Execute queries in parallel
    const searchPromises = queries.slice(0, 10).map(async (query) => {
      try {
        const searchResult = await tv.search(query, {
          maxResults: 10,
          searchDepth: "advanced",
          includeAnswer: true,
        });
        return {
          query,
          results: searchResult.results?.map((r: any) => ({
            title: r.title,
            url: r.url,
            content: r.content?.slice(0, 600),
            score: r.score,
          })),
          answer: searchResult.answer,
        };
      } catch (err) {
        console.error(`[Recruitment] Tavily error for "${query}":`, err);
        return null;
      }
    });

    const allResults = (await Promise.all(searchPromises)).filter(Boolean);

    // Step 3: GPT-4o analyzes and produces actionable recruitment plan
    const analysisResponse = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "system",
          content: `Você é um estrategista de recrutamento de participantes para pesquisas qualitativas no Brasil.

Sua tarefa é analisar os resultados de busca e criar um PLANO DE RECRUTAMENTO PRÁTICO.

IMPORTANTE: Pessoas comuns NÃO aparecem em buscas web. A estratégia correta é encontrar ONDE essas pessoas estão (postagens que comentam, páginas que seguem, grupos que participam, hashtags que usam) e ir até lá recrutá-las.

Produza um JSON com estas seções:

{
  "huntingGrounds": [
    {
      "name": "Nome descritivo do local (ex: 'Postagens da @havaianas no Instagram')",
      "platform": "Instagram/Facebook/TikTok/Twitter-X/Reddit/YouTube/Forum/Blog/WhatsApp/Telegram/Discord/LinkedIn/Evento",
      "type": "post/page/group/hashtag/community/event/channel",
      "url": "URL direta encontrada na busca",
      "description": "Descrição do que é este local",
      "whyRelevant": "Por que o público-alvo está aqui - seja específico",
      "howToRecruit": "Instrução PRÁTICA passo-a-passo de como recrutar aqui. Ex: 'Vá nos comentários desta postagem, filtre perfis que mencionam São Paulo na bio, envie DM com a mensagem X'",
      "estimatedReach": "Estimativa de quantas pessoas do perfil buscado você pode encontrar aqui",
      "effort": "baixo/medio/alto"
    }
  ],
  "hashtags": [
    {
      "tag": "#hashtag",
      "platform": "Instagram/TikTok/Twitter-X",
      "estimatedPosts": "Estimativa de posts",
      "whyRelevant": "Por que esta hashtag é usada pelo público-alvo"
    }
  ],
  "influencersAndPages": [
    {
      "name": "Nome do influenciador ou página",
      "platform": "Instagram/TikTok/YouTube/Twitter-X",
      "url": "URL do perfil",
      "followers": "Número estimado de seguidores",
      "whyRelevant": "Por que os seguidores desta página batem com o perfil buscado",
      "recruitmentTip": "Como recrutar nos comentários/seguidores desta página"
    }
  ],
  "messages": [
    {
      "channel": "DM Instagram/DM LinkedIn/Post em Grupo Facebook/Comentário/Email/WhatsApp/Post Reddit",
      "context": "Quando usar esta mensagem (ex: 'Para enviar via DM após encontrar a pessoa nos comentários da @havaianas')",
      "subject": "Assunto se aplicável",
      "body": "Texto completo da mensagem, natural e personalizado para o canal. Deve parecer humano, não robótico."
    }
  ],
  "strategy": {
    "summary": "Resumo da estratégia geral de recrutamento em 2-3 parágrafos",
    "steps": ["Passo 1: ...", "Passo 2: ...", "Passo 3: ..."],
    "estimatedTime": "Tempo estimado para recrutar 10-15 participantes",
    "tips": ["Dica prática 1", "Dica prática 2", "Dica prática 3"]
  }
}

REGRAS:
- Só inclua URLs que REALMENTE apareceram nos resultados de busca. NÃO invente URLs.
- Para cada local de recrutamento, dê instruções PRÁTICAS e ESPECÍFICAS de como recrutar ali
- Foque em locais onde pessoas COMUNS interagem (comentários, grupos), não perfis de famosos
- Todas as mensagens em português brasileiro, tom profissional mas amigável
- Seja REALISTA sobre estimativas de alcance
- Responda APENAS com JSON válido, sem markdown`,
        },
        {
          role: "user",
          content: `Perfil desejado: ${profileDescription}\n\nResultados das buscas:\n${JSON.stringify(allResults, null, 2)}`,
        },
      ],
      temperature: 0.5,
      max_tokens: 5000,
    });

    let results: any = {};
    try {
      const raw = analysisResponse.choices[0]?.message?.content?.trim() || "{}";
      const cleaned = raw.replace(/^```json\s*/i, "").replace(/```\s*$/i, "");
      results = JSON.parse(cleaned);
      console.log(`[Recruitment] Parsed result keys: ${Object.keys(results).join(", ")}`);
      console.log(`[Recruitment] huntingGrounds: ${results.huntingGrounds?.length || 0}, hashtags: ${results.hashtags?.length || 0}, influencers: ${results.influencersAndPages?.length || 0}, messages: ${results.messages?.length || 0}`);
    } catch (parseErr) {
      console.error("[Recruitment] JSON parse error:", parseErr);
      console.error("[Recruitment] Raw content:", analysisResponse.choices[0]?.message?.content?.slice(0, 500));
      results = {
        huntingGrounds: [],
        hashtags: [],
        influencersAndPages: [],
        messages: [],
        strategy: {
          summary: "Não foi possível processar os resultados. Tente novamente com uma descrição mais detalhada.",
          steps: [],
          estimatedTime: "",
          tips: [],
        },
      };
    }

    await prisma.recruitmentSearch.update({
      where: { id: searchId },
      data: { status: "completed", results },
    });
  } catch (err: any) {
    console.error("[Recruitment] Processing error:", err);
    await prisma.recruitmentSearch.update({
      where: { id: searchId },
      data: { status: "failed", results: { error: err.message || "Erro no processamento" } },
    });
  }
}

export const recruitmentRouter = router;
