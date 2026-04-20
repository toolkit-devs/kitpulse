"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import {
  Lightbulb,
  Loader2,
  TrendingUp,
  TrendingDown,
  Minus,
  MessageSquareQuote,
  ArrowRight,
  Trash2,
} from "lucide-react";

interface Insight {
  id: string;
  title: string;
  content: string;
  evidence?: string;
  quotes?: string[];
  sentiment?: string;
  importance: number;
  createdAt: string;
  theme?: { id: string; name: string; color?: string } | null;
  interview?: { id: string; participantName: string } | null;
  study: { id: string; title: string };
}

const sentimentConfig: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  POSITIVE: { icon: <TrendingUp className="h-4 w-4" />, label: "Positivo", color: "text-green-600" },
  NEGATIVE: { icon: <TrendingDown className="h-4 w-4" />, label: "Negativo", color: "text-red-600" },
  NEUTRAL: { icon: <Minus className="h-4 w-4" />, label: "Neutro", color: "text-gray-500" },
  MIXED: { icon: <Minus className="h-4 w-4" />, label: "Misto", color: "text-amber-500" },
};

function ImportanceDots({ level }: { level: number }) {
  const capped = Math.min(Math.max(level, 0), 5);
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <div
          key={i}
          className={`h-2 w-2 rounded-full ${i <= capped ? "bg-amber-500" : "bg-muted"}`}
        />
      ))}
    </div>
  );
}

function SkeletonCard() {
  return (
    <Card className="animate-pulse">
      <CardContent className="space-y-3 pt-6">
        <div className="flex items-start justify-between">
          <div className="h-5 w-3/5 rounded bg-muted" />
          <div className="flex gap-0.5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-2 w-2 rounded-full bg-muted" />
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <div className="h-4 w-full rounded bg-muted" />
          <div className="h-4 w-5/6 rounded bg-muted" />
          <div className="h-4 w-3/4 rounded bg-muted" />
        </div>
        <div className="flex items-center gap-2 pt-2">
          <div className="h-5 w-16 rounded-full bg-muted" />
          <div className="h-5 w-20 rounded-full bg-muted" />
        </div>
        <div className="flex items-center justify-between border-t pt-2">
          <div className="h-4 w-32 rounded bg-muted" />
          <div className="h-4 w-20 rounded bg-muted" />
        </div>
      </CardContent>
    </Card>
  );
}

function SkeletonStat() {
  return (
    <Card className="animate-pulse">
      <CardContent className="pt-6 space-y-2">
        <div className="h-8 w-12 rounded bg-muted" />
        <div className="h-3 w-24 rounded bg-muted" />
      </CardContent>
    </Card>
  );
}

export default function InsightsPage() {
  const [insights, setInsights] = useState<Insight[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "positive" | "negative" | "neutral">("all");
  const [deletingInsight, setDeletingInsight] = useState<Insight | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api
      .get<{ data: Insight[] }>("/insights")
      .then((res) => setInsights(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  async function handleDelete() {
    if (!deletingInsight) return;
    setDeleting(true);
    try {
      await api.delete(`/insights/${deletingInsight.id}`);
      setInsights((prev) => prev.filter((i) => i.id !== deletingInsight.id));
      setDeletingInsight(null);
      toast.success("Insight excluído com sucesso");
    } catch {
      toast.error("Erro ao excluir insight");
    } finally {
      setDeleting(false);
    }
  }

  const themes = Array.from(
    new Map(
      insights
        .filter((i) => i.theme)
        .map((i) => [i.theme!.id, i.theme!])
    ).values()
  );

  const filteredInsights =
    filter === "all"
      ? insights
      : insights.filter((i) => i.sentiment?.toUpperCase() === filter.toUpperCase());

  const positive = insights.filter((i) => i.sentiment?.toUpperCase() === "POSITIVE").length;
  const negative = insights.filter((i) => i.sentiment?.toUpperCase() === "NEGATIVE").length;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Insights</h1>
          <p className="text-muted-foreground">
            Insights gerados pela IA a partir de todas as entrevistas
          </p>
        </div>

        {loading ? (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <SkeletonStat key={i} />
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          </>
        ) : (
          <>
            {/* Stats */}
            <div className="grid gap-4 md:grid-cols-4">
              <Card>
                <CardContent className="pt-6">
                  <div className="text-2xl font-bold">{insights.length}</div>
                  <p className="text-xs text-muted-foreground">Total de Insights</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <div className="text-2xl font-bold text-green-600">{positive}</div>
                  <p className="text-xs text-muted-foreground">Positivos</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <div className="text-2xl font-bold text-red-600">{negative}</div>
                  <p className="text-xs text-muted-foreground">Negativos</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <div className="text-2xl font-bold text-purple-600">{themes.length}</div>
                  <p className="text-xs text-muted-foreground">Temas identificados</p>
                </CardContent>
              </Card>
            </div>

            {/* Filters */}
            <div className="flex gap-2">
              {(["all", "positive", "negative", "neutral"] as const).map((f) => (
                <Button
                  key={f}
                  variant={filter === f ? "default" : "outline"}
                  size="sm"
                  onClick={() => setFilter(f)}
                >
                  {f === "all" ? "Todos" : f === "positive" ? "Positivos" : f === "negative" ? "Negativos" : "Neutros"}
                </Button>
              ))}
            </div>

            {insights.length === 0 ? (
              <Card className="flex flex-col items-center justify-center py-16">
                <Lightbulb className="mb-4 h-12 w-12 text-muted-foreground/50" />
                <h3 className="text-lg font-semibold">Nenhum insight ainda</h3>
                <p className="mt-1 max-w-sm text-center text-sm text-muted-foreground">
                  Os insights são gerados automaticamente após cada entrevista concluída.
                  Conduza entrevistas para ver resultados aqui.
                </p>
                <Link href="/studies">
                  <Button className="mt-4" size="sm">
                    Ir para Pesquisas
                  </Button>
                </Link>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {themes.length > 0 && (
                  <Card className="md:col-span-2 lg:col-span-3">
                    <CardContent className="flex flex-wrap gap-2 pt-6">
                      <span className="text-sm font-medium text-muted-foreground mr-2">Temas:</span>
                      {themes.map((theme) => (
                        <Badge
                          key={theme.id}
                          variant="secondary"
                          style={theme.color ? { backgroundColor: theme.color + "20", color: theme.color, borderColor: theme.color + "40" } : undefined}
                          className="border"
                        >
                          {theme.name}
                        </Badge>
                      ))}
                    </CardContent>
                  </Card>
                )}

                {filteredInsights.map((insight) => {
                  const sentiment = sentimentConfig[insight.sentiment?.toUpperCase() || ""] || sentimentConfig.NEUTRAL;
                  return (
                    <Card key={insight.id} className="group relative flex flex-col transition-shadow hover:shadow-md">
                      <CardContent className="flex flex-1 flex-col gap-3 pt-6">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-semibold leading-snug">{insight.title}</h3>
                          <div className="flex items-center gap-2 shrink-0">
                            <ImportanceDots level={insight.importance} />
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-colors"
                              onClick={() => setDeletingInsight(insight)}
                              title="Excluir insight"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>

                        <p className="text-sm text-muted-foreground line-clamp-3">{insight.content}</p>

                        {insight.evidence && (
                          <div className="flex items-start gap-2 rounded-md bg-muted/50 p-2 text-xs">
                            <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                            <p className="italic line-clamp-2">{insight.evidence}</p>
                          </div>
                        )}

                        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
                          <span className={`flex items-center gap-1 text-xs ${sentiment.color}`}>
                            {sentiment.icon} {sentiment.label}
                          </span>
                          {insight.theme && (
                            <Badge
                              variant="outline"
                              className="text-xs"
                              style={insight.theme.color ? { borderColor: insight.theme.color, color: insight.theme.color } : undefined}
                            >
                              {insight.theme.name}
                            </Badge>
                          )}
                          {insight.interview && (
                            <span className="text-xs text-muted-foreground">
                              {insight.interview.participantName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between border-t pt-2 text-xs text-muted-foreground">
                          <span>{insight.study.title}</span>
                          <Link
                            href={`/studies/${insight.study.id}/insights`}
                            className="flex items-center gap-1 text-primary hover:underline"
                          >
                            Ver pesquisa <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </>
        )}

        <Dialog open={!!deletingInsight} onOpenChange={(open) => !open && setDeletingInsight(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Insight</DialogTitle>
              <DialogDescription>
                Tem certeza que deseja excluir &ldquo;{deletingInsight?.title}&rdquo;? Esta ação não pode ser desfeita.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeletingInsight(null)} disabled={deleting}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                {deleting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                Excluir
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
