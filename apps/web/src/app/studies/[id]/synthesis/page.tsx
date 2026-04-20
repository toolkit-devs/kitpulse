"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  Loader2,
  Sparkles,
  Target,
  AlertTriangle,
  CheckCircle2,
  ArrowUpRight,
  FileText,
  Download,
  Share2,
  Play,
  Pause,
  Presentation,
  Volume2,
} from "lucide-react";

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

interface Synthesis {
  id: string;
  executiveSummary?: string;
  keyFindings?: KeyFinding[];
  recommendations?: Recommendation[];
  contradictions?: Contradiction[];
  metadata?: { totalInterviews: number; totalInsights: number; totalThemes: number };
  audioRecapUrl?: string;
}

const priorityColors: Record<string, string> = {
  high: "destructive",
  medium: "warning",
  low: "secondary",
};

const priorityLabels: Record<string, string> = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/api$/, "");

export default function SynthesisPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [synthesis, setSynthesis] = useState<Synthesis | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!studyId) return;
    api
      .get<{ data: Synthesis }>(`/synthesis/${studyId}`)
      .then((res) => setSynthesis(res.data))
      .catch(() => setNotFound(true))
      .finally(() => setLoading(false));
  }, [studyId]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!studyId) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await api.post<{ data: Synthesis }>("/synthesis/generate", { studyId });
      setSynthesis(res.data);
      setNotFound(false);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar síntese";
      console.error("Synthesis error:", err);
      setErrorMsg(msg);
    } finally {
      setGenerating(false);
    }
  };

  const [audioRecapUrl, setAudioRecapUrl] = useState<string | null>(synthesis?.audioRecapUrl || null);
  const [genAudio, setGenAudio] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);

  const handleDownloadPdf = () => {
    window.open(`${API_BASE}/api/export/${studyId}/synthesis-pdf`, "_blank");
  };

  const handleDownloadSlides = () => {
    window.open(`${API_BASE}/api/export/${studyId}/slides`, "_blank");
  };

  const handleGenerateAudioRecap = async () => {
    setGenAudio(true);
    try {
      const res = await api.post<{ data: { audioRecapUrl: string } }>(`/export/${studyId}/audio-recap`, {});
      setAudioRecapUrl(res.data.audioRecapUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar áudio";
      setErrorMsg(msg);
    } finally {
      setGenAudio(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const res = await api.post<{ data: { token: string } }>("/share", {
        studyId,
        type: "synthesis",
        expiresIn: 168,
      });
      const url = `${window.location.origin}/share/${res.data.token}`;
      setShareUrl(url);
      await navigator.clipboard.writeText(url);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao compartilhar";
      setErrorMsg(msg);
    } finally {
      setSharing(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/studies/${studyId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Síntese Consolidada</h1>
              <p className="text-sm text-muted-foreground">
                Análise cruzada de todas as entrevistas da pesquisa
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {synthesis && (
              <>
                <Button variant="outline" size="sm" onClick={handleDownloadPdf}>
                  <Download className="mr-2 h-4 w-4" /> PDF
                </Button>
                <Button variant="outline" size="sm" onClick={handleDownloadSlides}>
                  <Presentation className="mr-2 h-4 w-4" /> Slides
                </Button>
                <Button variant="outline" size="sm" onClick={handleGenerateAudioRecap} disabled={genAudio}>
                  {genAudio ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Volume2 className="mr-2 h-4 w-4" />}
                  Áudio
                </Button>
                <Button variant="outline" size="sm" onClick={handleShare} disabled={sharing}>
                  {sharing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Share2 className="mr-2 h-4 w-4" />}
                  Compartilhar
                </Button>
              </>
            )}
            <Button onClick={handleGenerate} disabled={generating}>
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              {synthesis ? "Regenerar" : "Gerar Síntese"}
            </Button>
          </div>
        </div>

        {errorMsg && (
          <Card className="border-destructive bg-destructive/5">
            <CardContent className="flex items-start gap-3 p-4">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
              <div>
                <p className="font-medium text-destructive">Erro ao gerar síntese</p>
                <p className="mt-1 text-sm text-muted-foreground">{errorMsg}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {shareUrl && (
          <Card className="border-green-200 bg-green-50/50">
            <CardContent className="flex items-center gap-3 p-4">
              <Share2 className="h-5 w-5 text-green-600" />
              <div className="flex-1">
                <p className="text-sm font-medium text-green-800">Link copiado!</p>
                <p className="text-xs text-muted-foreground truncate">{shareUrl}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {(audioRecapUrl || synthesis?.audioRecapUrl) && (
          <Card>
            <CardContent className="flex items-center gap-3 p-4">
              <Volume2 className="h-5 w-5 text-primary" />
              <div className="flex-1">
                <p className="text-sm font-medium">Recap em Áudio</p>
                <audio
                  controls
                  className="mt-2 w-full"
                  src={`${API_BASE}${audioRecapUrl || synthesis?.audioRecapUrl}`}
                />
              </div>
            </CardContent>
          </Card>
        )}

        {!synthesis && notFound ? (
          <Card className="flex flex-col items-center justify-center py-16">
            <FileText className="mb-4 h-12 w-12 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold">Nenhuma síntese ainda</h3>
            <p className="mt-1 max-w-md text-center text-sm text-muted-foreground">
              A síntese consolidada analisa todas as entrevistas cruzando dados
              e identificando padrões, contradições e recomendações.
            </p>
            <Button onClick={handleGenerate} disabled={generating} className="mt-4">
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              {generating ? "Gerando... (pode levar até 1 min)" : "Gerar Síntese"}
            </Button>
          </Card>
        ) : synthesis ? (
          <div className="space-y-6">
            {synthesis.metadata && (
              <div className="grid gap-4 md:grid-cols-3">
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <div className="text-2xl font-bold">{synthesis.metadata.totalInterviews}</div>
                    <span className="text-sm text-muted-foreground">Entrevistas analisadas</span>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <div className="text-2xl font-bold">{synthesis.metadata.totalInsights}</div>
                    <span className="text-sm text-muted-foreground">Insights cruzados</span>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="flex items-center gap-3 p-4">
                    <div className="text-2xl font-bold">{synthesis.metadata.totalThemes}</div>
                    <span className="text-sm text-muted-foreground">Temas identificados</span>
                  </CardContent>
                </Card>
              </div>
            )}

            {synthesis.executiveSummary && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <FileText className="h-5 w-5" />
                    Resumo Executivo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="prose prose-sm max-w-none">
                    <p className="whitespace-pre-wrap leading-relaxed">
                      {synthesis.executiveSummary}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {(synthesis.keyFindings as KeyFinding[])?.length > 0 && (
              <>
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <Target className="h-5 w-5" />
                  Descobertas Principais
                </h2>
                <div className="space-y-4">
                  {(synthesis.keyFindings as KeyFinding[]).map((finding, i) => (
                    <Card key={i}>
                      <CardContent className="p-5">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h3 className="font-semibold">{finding.title}</h3>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {finding.description}
                            </p>
                          </div>
                          <Badge variant="outline">{finding.prevalence}</Badge>
                        </div>
                        {finding.evidence?.length > 0 && (
                          <div className="mt-3 space-y-1">
                            {finding.evidence.map((ev, j) => (
                              <p key={j} className="text-xs italic text-muted-foreground">
                                &ldquo;{ev}&rdquo;
                              </p>
                            ))}
                          </div>
                        )}
                        {finding.implication && (
                          <div className="mt-3 flex items-start gap-2 rounded-md bg-primary/5 p-2">
                            <ArrowUpRight className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
                            <p className="text-xs">{finding.implication}</p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}

            {(synthesis.recommendations as Recommendation[])?.length > 0 && (
              <>
                <Separator />
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5" />
                  Recomendações
                </h2>
                <div className="space-y-3">
                  {(synthesis.recommendations as Recommendation[]).map((rec, i) => (
                    <Card key={i}>
                      <CardContent className="flex items-start gap-4 p-4">
                        <Badge variant={(priorityColors[rec.priority] as any) || "secondary"}>
                          {priorityLabels[rec.priority] || rec.priority}
                        </Badge>
                        <div>
                          <h3 className="font-semibold text-sm">{rec.title}</h3>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {rec.description}
                          </p>
                          <p className="mt-1 text-xs text-muted-foreground/70">
                            Baseado em: {rec.basedOn}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}

            {(synthesis.contradictions as Contradiction[])?.length > 0 && (
              <>
                <Separator />
                <h2 className="text-xl font-semibold flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  Contradições e Tensões
                </h2>
                <div className="space-y-3">
                  {(synthesis.contradictions as Contradiction[]).map((c, i) => (
                    <Card key={i} className="border-amber-200">
                      <CardContent className="p-4">
                        <p className="text-sm">{c.description}</p>
                        <div className="mt-2 flex items-center gap-2">
                          <span className="text-xs text-muted-foreground">Entre:</span>
                          {c.participants?.map((p, j) => (
                            <Badge key={j} variant="outline" className="text-xs">{p}</Badge>
                          ))}
                        </div>
                        {c.implication && (
                          <p className="mt-2 text-xs text-muted-foreground italic">
                            {c.implication}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>
    </AppLayout>
  );
}
