"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import {
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Globe,
  ExternalLink,
  MessageSquare,
  Lightbulb,
  Copy,
  Target,
  MapPin,
  ChevronDown,
  ChevronUp,
  Hash,
  Users,
  Crosshair,
  Footprints,
  Clock,
  Zap,
  TrendingUp,
  Megaphone,
} from "lucide-react";

interface HuntingGround {
  name: string;
  platform: string;
  type: string;
  url: string;
  description: string;
  whyRelevant: string;
  howToRecruit: string;
  estimatedReach: string;
  effort: string;
}

interface HashtagItem {
  tag: string;
  platform: string;
  estimatedPosts: string;
  whyRelevant: string;
}

interface InfluencerPage {
  name: string;
  platform: string;
  url: string;
  followers: string;
  whyRelevant: string;
  recruitmentTip: string;
}

interface MessageTemplate {
  channel: string;
  context: string;
  subject: string;
  body: string;
}

interface Strategy {
  summary: string;
  steps: string[];
  estimatedTime: string;
  tips: string[];
}

interface Results {
  huntingGrounds?: HuntingGround[];
  hashtags?: HashtagItem[];
  influencersAndPages?: InfluencerPage[];
  messages?: MessageTemplate[];
  strategy?: Strategy;
  error?: string;
  [key: string]: any;
}

interface RecruitmentSearch {
  id: string;
  title: string;
  profileDescription: string;
  status: string;
  results: Results | null;
  createdAt: string;
  updatedAt: string;
}

const platformColors: Record<string, { bg: string; text: string; label: string }> = {
  linkedin: { bg: "bg-blue-600", text: "text-white", label: "LinkedIn" },
  instagram: { bg: "bg-gradient-to-r from-purple-500 to-pink-500", text: "text-white", label: "Instagram" },
  "twitter-x": { bg: "bg-black", text: "text-white", label: "X / Twitter" },
  twitter: { bg: "bg-black", text: "text-white", label: "X / Twitter" },
  x: { bg: "bg-black", text: "text-white", label: "X / Twitter" },
  facebook: { bg: "bg-blue-500", text: "text-white", label: "Facebook" },
  reddit: { bg: "bg-orange-500", text: "text-white", label: "Reddit" },
  discord: { bg: "bg-indigo-500", text: "text-white", label: "Discord" },
  telegram: { bg: "bg-sky-500", text: "text-white", label: "Telegram" },
  tiktok: { bg: "bg-black", text: "text-white", label: "TikTok" },
  youtube: { bg: "bg-red-600", text: "text-white", label: "YouTube" },
  whatsapp: { bg: "bg-green-500", text: "text-white", label: "WhatsApp" },
  forum: { bg: "bg-gray-600", text: "text-white", label: "Fórum" },
  blog: { bg: "bg-gray-600", text: "text-white", label: "Blog" },
  evento: { bg: "bg-violet-500", text: "text-white", label: "Evento" },
  event: { bg: "bg-violet-500", text: "text-white", label: "Evento" },
};

function getPlatformStyle(platform: string) {
  const p = platform?.toLowerCase();
  for (const [key, style] of Object.entries(platformColors)) {
    if (p?.includes(key)) return style;
  }
  return { bg: "bg-gray-500", text: "text-white", label: platform || "Web" };
}

function EffortBadge({ effort }: { effort: string }) {
  const e = effort?.toLowerCase();
  if (e === "baixo") return <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 gap-1 text-[10px]"><Zap className="h-2.5 w-2.5" /> Fácil</Badge>;
  if (e === "medio" || e === "médio") return <Badge className="bg-amber-500/10 text-amber-600 border-amber-500/20 gap-1 text-[10px]"><Clock className="h-2.5 w-2.5" /> Médio</Badge>;
  return <Badge className="bg-red-500/10 text-red-600 border-red-500/20 gap-1 text-[10px]"><Clock className="h-2.5 w-2.5" /> Alto</Badge>;
}

function HuntingGroundCard({ ground }: { ground: HuntingGround }) {
  const [expanded, setExpanded] = useState(false);
  const style = getPlatformStyle(ground.platform);

  return (
    <Card className="transition-all hover:shadow-md overflow-hidden">
      <div className={`h-1.5 ${style.bg}`} />
      <CardHeader className="pb-2 pt-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${style.bg} ${style.text} text-[10px] font-bold`}>
              {style.label.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <CardTitle className="text-sm leading-tight">{ground.name}</CardTitle>
              <div className="flex items-center gap-2 mt-1 flex-wrap">
                <Badge variant="outline" className="text-[10px] px-1.5 py-0">{style.label}</Badge>
                <Badge variant="outline" className="text-[10px] px-1.5 py-0 capitalize">{ground.type}</Badge>
                <EffortBadge effort={ground.effort} />
              </div>
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 pt-2">
        <p className="text-sm text-muted-foreground">{ground.description}</p>

        {/* Why relevant */}
        <div className="rounded-lg border bg-muted/30 p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70 mb-1.5 flex items-center gap-1">
            <Target className="h-3 w-3" />
            Por que recrutar aqui?
          </p>
          <p className="text-sm text-foreground/80 leading-relaxed">{ground.whyRelevant}</p>
        </div>

        {/* How to recruit - expandable */}
        <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
          <button
            onClick={() => setExpanded(!expanded)}
            className="w-full flex items-center justify-between"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-primary/70 flex items-center gap-1">
              <Footprints className="h-3 w-3" />
              Como recrutar (passo a passo)
            </p>
            {expanded ? <ChevronUp className="h-4 w-4 text-primary/50" /> : <ChevronDown className="h-4 w-4 text-primary/50" />}
          </button>
          {expanded && (
            <p className="text-sm text-foreground/80 leading-relaxed mt-2 whitespace-pre-wrap">{ground.howToRecruit}</p>
          )}
        </div>

        {/* Reach estimate */}
        {ground.estimatedReach && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Users className="h-3 w-3" />
            Alcance estimado: {ground.estimatedReach}
          </div>
        )}

        {/* Link */}
        {ground.url && (
          <a
            href={ground.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Acessar
          </a>
        )}
      </CardContent>
    </Card>
  );
}

function SkeletonResults() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-24 rounded-lg bg-muted" />
      <div className="grid gap-4 md:grid-cols-2">
        {[1, 2, 3, 4].map((i) => <div key={i} className="h-56 rounded-lg bg-muted" />)}
      </div>
    </div>
  );
}

export default function RecruitmentDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [data, setData] = useState<RecruitmentSearch | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"grounds" | "hashtags" | "influencers" | "messages">("grounds");

  const fetchData = useCallback(async () => {
    try {
      const res = await api.get<{ success: boolean; data: RecruitmentSearch }>(`/recruitment/${params.id}`);
      setData(res.data);
    } catch {
      toast.error("Erro ao carregar busca");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    if (data?.status !== "processing") return;
    const interval = setInterval(async () => {
      try {
        const res = await api.get<{ success: boolean; data: RecruitmentSearch }>(`/recruitment/${params.id}`);
        setData(res.data);
        if (res.data.status === "completed") toast.success("Busca concluída!");
        if (res.data.status === "failed") toast.error("A busca falhou.");
      } catch {}
    }, 4000);
    return () => clearInterval(interval);
  }, [data?.status, params.id]);

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    toast.success("Copiado!");
  }

  const results = data?.results;
  const grounds = results?.huntingGrounds || [];
  const hashtags = results?.hashtags || [];
  const influencers = results?.influencersAndPages || [];
  const messages = results?.messages || [];
  const strategy = results?.strategy;

  const tabs = [
    { key: "grounds" as const, label: "Onde Encontrar", count: grounds.length, icon: Crosshair },
    { key: "hashtags" as const, label: "Hashtags", count: hashtags.length, icon: Hash },
    { key: "influencers" as const, label: "Páginas e Perfis", count: influencers.length, icon: TrendingUp },
    { key: "messages" as const, label: "Mensagens", count: messages.length, icon: MessageSquare },
  ];

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.push("/recruitment")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold tracking-tight truncate">
              {loading ? "Carregando..." : data?.title}
            </h1>
            {data && (
              <p className="text-sm text-muted-foreground mt-0.5">
                Criada em {formatDateTime(data.createdAt)}
              </p>
            )}
          </div>
          {data && (
            <div>
              {data.status === "processing" && (
                <Badge variant="secondary" className="bg-blue-500/10 text-blue-600 border-blue-500/20 gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" /> Processando
                </Badge>
              )}
              {data.status === "completed" && (
                <Badge className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 gap-1">
                  <CheckCircle2 className="h-3 w-3" /> Concluída
                </Badge>
              )}
              {data.status === "failed" && (
                <Badge variant="destructive" className="bg-red-500/10 text-red-600 border-red-500/20 gap-1">
                  <AlertCircle className="h-3 w-3" /> Erro
                </Badge>
              )}
            </div>
          )}
        </div>

        {/* Profile description */}
        {data && (
          <Card>
            <CardContent className="py-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                  <Target className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium mb-1">Perfil buscado</p>
                  <p className="text-sm text-muted-foreground">{data.profileDescription}</p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {loading && <SkeletonResults />}

        {data?.status === "processing" && (
          <Card className="border-blue-500/20">
            <CardContent className="flex flex-col items-center py-16 text-center">
              <Loader2 className="h-12 w-12 animate-spin text-blue-500 mb-4" />
              <h3 className="font-semibold text-lg mb-2">A IA está mapeando pontos de recrutamento...</h3>
              <p className="text-muted-foreground max-w-md">
                Buscando postagens, hashtags, comunidades e páginas onde seu público-alvo interage.
                Isso pode levar 1 a 3 minutos.
              </p>
            </CardContent>
          </Card>
        )}

        {data?.status === "failed" && (
          <Card className="border-red-500/20">
            <CardContent className="flex flex-col items-center py-16 text-center">
              <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
              <h3 className="font-semibold text-lg mb-2">Erro no processamento</h3>
              <p className="text-muted-foreground max-w-md">
                {results?.error || "Houve um erro ao processar a busca. Tente novamente."}
              </p>
              <Button className="mt-4" variant="outline" onClick={() => router.push("/recruitment")}>Voltar</Button>
            </CardContent>
          </Card>
        )}

        {/* Results */}
        {data?.status === "completed" && results && (
          <>
            {/* Strategy summary */}
            {strategy?.summary && (
              <Card className="bg-primary/5 border-primary/20">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base flex items-center gap-2">
                    <Megaphone className="h-4 w-4 text-primary" />
                    Estratégia de Recrutamento
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm leading-relaxed">{strategy.summary}</p>

                  {strategy.steps?.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/70">Passo a passo</p>
                      <ol className="space-y-1.5">
                        {strategy.steps.map((step, i) => (
                          <li key={i} className="flex items-start gap-2.5 text-sm">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary mt-0.5">
                              {i + 1}
                            </span>
                            <span className="text-foreground/80">{step.replace(/^Passo \d+:\s*/i, "")}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {strategy.estimatedTime && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground pt-1">
                      <Clock className="h-3 w-3" />
                      Tempo estimado: {strategy.estimatedTime}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Tabs */}
            <div className="flex gap-1 rounded-lg bg-muted p-1 overflow-x-auto">
              {tabs.map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setActiveTab(tab.key)}
                  className={`flex-1 flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    activeTab === tab.key
                      ? "bg-background text-foreground shadow-sm"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <tab.icon className="h-4 w-4" />
                  <span className="hidden sm:inline">{tab.label}</span>
                  {tab.count > 0 && (
                    <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                      {tab.count}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {/* Tab: Hunting Grounds */}
            {activeTab === "grounds" && (
              <div>
                {grounds.length === 0 ? (
                  <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center py-12 text-center">
                      <Crosshair className="h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">Nenhum ponto de recrutamento encontrado.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {grounds.map((ground, i) => (
                      <HuntingGroundCard key={i} ground={ground} />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab: Hashtags */}
            {activeTab === "hashtags" && (
              <div>
                {hashtags.length === 0 ? (
                  <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center py-12 text-center">
                      <Hash className="h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">Nenhuma hashtag mapeada.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {hashtags.map((ht, i) => {
                      const style = getPlatformStyle(ht.platform);
                      return (
                        <Card key={i} className="transition-shadow hover:shadow-md overflow-hidden">
                          <div className={`h-1 ${style.bg}`} />
                          <CardContent className="pt-4 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-lg font-bold text-primary">{ht.tag}</span>
                              <Badge variant="outline" className="text-[10px]">{style.label}</Badge>
                            </div>
                            {ht.estimatedPosts && (
                              <p className="text-xs text-muted-foreground">{ht.estimatedPosts} posts</p>
                            )}
                            <p className="text-sm text-muted-foreground">{ht.whyRelevant}</p>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="gap-1.5 text-xs p-0 h-auto"
                              onClick={() => copyToClipboard(ht.tag)}
                            >
                              <Copy className="h-3 w-3" /> Copiar
                            </Button>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab: Influencers & Pages */}
            {activeTab === "influencers" && (
              <div>
                <p className="text-sm text-muted-foreground mb-4">
                  Páginas e perfis cujos seguidores e comentaristas correspondem ao perfil buscado.
                  Recrute diretamente nos comentários das postagens ou entre os seguidores.
                </p>
                {influencers.length === 0 ? (
                  <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center py-12 text-center">
                      <TrendingUp className="h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">Nenhuma página relevante encontrada.</p>
                    </CardContent>
                  </Card>
                ) : (
                  <div className="grid gap-4 md:grid-cols-2">
                    {influencers.map((inf, i) => {
                      const style = getPlatformStyle(inf.platform);
                      return (
                        <Card key={i} className="transition-shadow hover:shadow-md overflow-hidden">
                          <div className={`h-1.5 ${style.bg}`} />
                          <CardHeader className="pb-2 pt-4">
                            <div className="flex items-start gap-3">
                              <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${style.bg} ${style.text} text-xs font-bold`}>
                                {inf.name?.charAt(0)?.toUpperCase() || "?"}
                              </div>
                              <div className="min-w-0 flex-1">
                                <CardTitle className="text-sm">{inf.name}</CardTitle>
                                <div className="flex items-center gap-2 mt-1">
                                  <Badge variant="outline" className="text-[10px] px-1.5 py-0">{style.label}</Badge>
                                  {inf.followers && (
                                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                                      <Users className="h-3 w-3" /> {inf.followers}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </CardHeader>
                          <CardContent className="space-y-3 pt-1">
                            <div className="rounded-lg border bg-muted/30 p-3">
                              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70 mb-1 flex items-center gap-1">
                                <Target className="h-3 w-3" /> Por que os seguidores interessam?
                              </p>
                              <p className="text-sm text-foreground/80">{inf.whyRelevant}</p>
                            </div>
                            {inf.recruitmentTip && (
                              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary/70 mb-1 flex items-center gap-1">
                                  <Footprints className="h-3 w-3" /> Como recrutar aqui
                                </p>
                                <p className="text-sm text-foreground/80">{inf.recruitmentTip}</p>
                              </div>
                            )}
                            {inf.url && (
                              <a href={inf.url} target="_blank" rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                                <ExternalLink className="h-3.5 w-3.5" /> Acessar página
                              </a>
                            )}
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Tab: Messages */}
            {activeTab === "messages" && (
              <div className="space-y-4">
                {messages.length === 0 ? (
                  <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center py-12 text-center">
                      <MessageSquare className="h-8 w-8 text-muted-foreground mb-2" />
                      <p className="text-muted-foreground">Nenhuma mensagem gerada.</p>
                    </CardContent>
                  </Card>
                ) : (
                  messages.map((msg, i) => {
                    const style = getPlatformStyle(msg.channel);
                    return (
                      <Card key={i} className="transition-shadow hover:shadow-md overflow-hidden">
                        <div className={`h-1 ${style.bg}`} />
                        <CardHeader className="pb-2 pt-4">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <Badge variant="outline" className="font-medium shrink-0">{msg.channel}</Badge>
                              {msg.subject && (
                                <span className="text-sm font-medium truncate">{msg.subject}</span>
                              )}
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="gap-1.5 text-xs shrink-0"
                              onClick={() => copyToClipboard(msg.body)}
                            >
                              <Copy className="h-3.5 w-3.5" /> Copiar
                            </Button>
                          </div>
                          {msg.context && (
                            <p className="text-xs text-muted-foreground mt-1 italic">{msg.context}</p>
                          )}
                        </CardHeader>
                        <CardContent>
                          <div className="rounded-lg bg-muted/50 p-4 border">
                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.body}</p>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })
                )}
              </div>
            )}

            {/* Tips */}
            {strategy?.tips && strategy.tips.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Lightbulb className="h-4 w-4 text-amber-500" />
                    Dicas Práticas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2.5">
                    {strategy.tips.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500/10 text-xs font-medium text-amber-600">
                          {i + 1}
                        </span>
                        {tip}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
