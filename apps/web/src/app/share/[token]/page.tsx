"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import {
  Loader2,
  FileText,
  BookOpen,
  Target,
  CheckCircle2,
  AlertTriangle,
  MessageSquareQuote,
  Lightbulb,
  Film,
  ImageIcon,
  Volume2,
  Play,
  Pause,
} from "lucide-react";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/api$/, "");

interface KeyFinding {
  title: string;
  description: string;
  prevalence: string;
  evidence: string[];
  implication: string;
}

interface Recommendation {
  title: string;
  description: string;
  priority: string;
  basedOn: string;
}

interface Contradiction {
  description: string;
  participants: string[];
  implication: string;
}

interface SynthesisContent {
  executiveSummary?: string;
  keyFindings?: KeyFinding[];
  recommendations?: Recommendation[];
  contradictions?: Contradiction[];
}

interface Scene {
  id: string;
  order: number;
  title: string;
  narration: string;
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  quotes?: string[];
  insightRef?: string;
}

interface StoryContent {
  id: string;
  title: string;
  summary?: string;
  narrative?: string;
  scenes: Scene[];
}

interface Insight {
  id: string;
  title: string;
  content: string;
  evidence?: string;
  theme?: { id: string; name: string; color?: string };
}

interface ThemeWithInsights {
  id: string;
  name: string;
  insights: Insight[];
}

interface ShareData {
  type: "synthesis" | "story" | "insights";
  study: { title: string };
  content: SynthesisContent | StoryContent | { insights: Insight[]; themes: ThemeWithInsights[] };
}

const priorityLabels: Record<string, string> = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

function AudioPlayer({ src }: { src: string }) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const fullUrl = src.startsWith("http") ? src : `${API_BASE}${src}`;

  useEffect(() => {
    const a = new Audio();
    const onTimeUpdate = () => {
      if (a.duration) setProgress((a.currentTime / a.duration) * 100);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
    };
    const onError = () => {
      setError("Não foi possível carregar o áudio");
      setPlaying(false);
    };
    a.addEventListener("timeupdate", onTimeUpdate);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);
    a.src = fullUrl;
    audioRef.current = a;
    return () => {
      a.pause();
      a.removeEventListener("timeupdate", onTimeUpdate);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, [fullUrl]);

  const toggle = () => {
    const a = audioRef.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
    } else {
      setError(null);
      a.play();
      setPlaying(true);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-3">
      <button
        type="button"
        onClick={toggle}
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md hover:bg-muted"
      >
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </button>
      <div className="flex-1">
        {error ? (
          <p className="text-xs text-destructive">{error}</p>
        ) : (
          <div className="h-1.5 w-full rounded-full bg-muted">
            <div
              className="h-1.5 rounded-full bg-primary transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
      <Volume2 className="h-4 w-4 shrink-0 text-muted-foreground" />
    </div>
  );
}

export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<ShareData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    api
      .get<{ success: boolean; data: ShareData }>(`/share/public/${token}`)
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : "Erro ao carregar"))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
        <div className="flex h-screen items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
        <div className="flex min-h-screen flex-col items-center justify-center px-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-8 text-center max-w-md">
            <AlertTriangle className="mx-auto h-12 w-12 text-amber-600" />
            <h1 className="mt-4 text-xl font-semibold text-slate-800">Link indisponível</h1>
            <p className="mt-2 text-sm text-slate-600">{error || "Este link não existe ou expirou."}</p>
          </div>
          <footer className="mt-12 text-xs text-slate-400">Compartilhado via Kit-Pulse</footer>
        </div>
      </div>
    );
  }

  const { type, study, content } = data;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
        {/* Cabeçalho */}
        <header className="mb-12 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            {study.title}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            {type === "synthesis" && "Síntese consolidada da pesquisa"}
            {type === "story" && "Narrativa executiva"}
            {type === "insights" && "Insights e temas"}
          </p>
        </header>

        {/* Conteúdo por tipo */}
        {type === "synthesis" && (
          <div className="space-y-8">
            {(content as SynthesisContent).executiveSummary && (
              <Card className="border-0 shadow-lg shadow-slate-200/50">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <FileText className="h-5 w-5 text-primary" />
                    Resumo Executivo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap leading-relaxed text-slate-700">
                    {(content as SynthesisContent).executiveSummary}
                  </p>
                </CardContent>
              </Card>
            )}

            {((content as SynthesisContent).keyFindings as KeyFinding[])?.length > 0 && (
              <section>
                <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold text-slate-800">
                  <Target className="h-5 w-5 text-primary" />
                  Descobertas Principais
                </h2>
                <div className="space-y-4">
                  {((content as SynthesisContent).keyFindings as KeyFinding[]).map((finding, i) => (
                    <Card key={i} className="overflow-hidden">
                      <CardContent className="p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="font-semibold text-slate-800">{finding.title}</h3>
                            <p className="mt-1 text-sm text-slate-600">{finding.description}</p>
                          </div>
                          <Badge variant="outline">{finding.prevalence}</Badge>
                        </div>
                        {finding.evidence?.length > 0 && (
                          <div className="mt-3 space-y-1">
                            {finding.evidence.map((ev, j) => (
                              <p key={j} className="text-xs italic text-slate-500">
                                &ldquo;{ev}&rdquo;
                              </p>
                            ))}
                          </div>
                        )}
                        {finding.implication && (
                          <div className="mt-3 rounded-lg bg-primary/5 p-3">
                            <p className="text-sm text-slate-700">{finding.implication}</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {((content as SynthesisContent).recommendations as Recommendation[])?.length > 0 && (
              <section>
                <Separator className="my-6" />
                <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold text-slate-800">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  Recomendações
                </h2>
                <div className="space-y-3">
                  {((content as SynthesisContent).recommendations as Recommendation[]).map((rec, i) => (
                    <Card key={i}>
                      <CardContent className="flex items-start gap-4 p-4">
                        <Badge variant="secondary">
                          {priorityLabels[rec.priority] || rec.priority}
                        </Badge>
                        <div>
                          <h3 className="font-semibold text-sm text-slate-800">{rec.title}</h3>
                          <p className="mt-1 text-xs text-slate-600">{rec.description}</p>
                          <p className="mt-1 text-xs text-slate-500">Baseado em: {rec.basedOn}</p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}

            {((content as SynthesisContent).contradictions as Contradiction[])?.length > 0 && (
              <section>
                <Separator className="my-6" />
                <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold text-slate-800">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  Contradições e Tensões
                </h2>
                <div className="space-y-3">
                  {((content as SynthesisContent).contradictions as Contradiction[]).map((c, i) => (
                    <Card key={i} className="border-amber-200 bg-amber-50/30">
                      <CardContent className="p-4">
                        <p className="text-sm text-slate-700">{c.description}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {c.participants?.map((p, j) => (
                            <Badge key={j} variant="outline" className="text-xs">
                              {p}
                            </Badge>
                          ))}
                        </div>
                        {c.implication && (
                          <p className="mt-2 text-xs italic text-slate-600">{c.implication}</p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}

        {type === "story" && (
          <div className="space-y-8">
            {(content as StoryContent).summary && (
              <p className="text-center text-lg text-slate-600">{(content as StoryContent).summary}</p>
            )}
            {(content as StoryContent).narrative && (
              <Card className="border-0 shadow-lg shadow-slate-200/50">
                <CardHeader>
                  <CardTitle className="text-lg">Narrativa Executiva</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="whitespace-pre-wrap leading-relaxed text-slate-700">
                    {(content as StoryContent).narrative}
                  </p>
                </CardContent>
              </Card>
            )}
            <div className="space-y-10">
              {(content as StoryContent).scenes?.map((scene, idx) => (
                <Card key={scene.id} className="overflow-hidden border-0 shadow-md">
                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="order-2 md:order-1 space-y-4 p-6">
                      <Badge variant="outline" className="w-fit">
                        Cena {scene.order} de {(content as StoryContent).scenes.length}
                      </Badge>
                      <h3 className="text-xl font-semibold text-slate-800">{scene.title}</h3>
                      {scene.audioUrl && (
                        <AudioPlayer src={scene.audioUrl} />
                      )}
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                        {scene.narration}
                      </p>
                      {scene.quotes && (scene.quotes as string[]).length > 0 && (
                        <div className="space-y-2">
                          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                            Vozes dos participantes
                          </p>
                          {(scene.quotes as string[]).map((quote, i) => (
                            <div
                              key={i}
                              className="flex items-start gap-2 rounded-lg bg-slate-50 p-3"
                            >
                              <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                              <p className="text-sm italic text-slate-700">&ldquo;{quote}&rdquo;</p>
                            </div>
                          ))}
                        </div>
                      )}
                      {scene.insightRef && (
                        <div className="rounded-lg border-l-4 border-primary bg-primary/5 p-3">
                          <p className="text-xs font-medium text-slate-500">Insight relacionado</p>
                          <p className="text-sm font-medium text-slate-800">{scene.insightRef}</p>
                        </div>
                      )}
                    </div>
                    <div className="order-1 md:order-2">
                      {scene.videoUrl ? (
                        <div className="aspect-video w-full overflow-hidden bg-slate-100">
                          <video
                            src={`${API_BASE}${scene.videoUrl}`}
                            controls
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : scene.imageUrl ? (
                        <div className="aspect-video w-full overflow-hidden bg-slate-100">
                          <img
                            src={
                              scene.imageUrl.startsWith("http")
                                ? scene.imageUrl
                                : `${API_BASE}${scene.imageUrl}`
                            }
                            alt={scene.title}
                            className="h-full w-full object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex aspect-video w-full items-center justify-center bg-slate-100">
                          <ImageIcon className="h-12 w-12 text-slate-300" />
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {type === "insights" && (
          <div className="space-y-8">
            {((content as { themes: ThemeWithInsights[] }).themes || []).map((theme) => (
              <section key={theme.id}>
                <h2 className="mb-4 flex items-center gap-2 text-xl font-semibold text-slate-800">
                  <Lightbulb className="h-5 w-5 text-amber-500" />
                  {theme.name}
                </h2>
                <div className="space-y-4">
                  {theme.insights?.map((insight) => (
                    <Card key={insight.id}>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">{insight.title}</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm leading-relaxed text-slate-700">{insight.content}</p>
                        {insight.evidence && (
                          <p className="mt-2 text-xs italic text-slate-500">{insight.evidence}</p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            ))}
            {((content as { insights: Insight[] }).insights || []).length > 0 &&
              ((content as { themes: ThemeWithInsights[] }).themes || []).length === 0 && (
                <div className="space-y-4">
                  {((content as { insights: Insight[] }).insights || []).map((insight) => (
                    <Card key={insight.id}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-base">{insight.title}</CardTitle>
                          {insight.theme && (
                            <Badge variant="outline" className="text-xs">
                              {insight.theme.name}
                            </Badge>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent>
                        <p className="text-sm leading-relaxed text-slate-700">{insight.content}</p>
                        {insight.evidence && (
                          <p className="mt-2 text-xs italic text-slate-500">{insight.evidence}</p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
          </div>
        )}
      </div>

      {/* Footer */}
      <footer className="mt-16 border-t border-slate-200 bg-white/80 py-6">
        <p className="text-center text-sm text-slate-400">Compartilhado via Kit-Pulse</p>
      </footer>
    </div>
  );
}
