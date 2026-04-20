"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  FileText,
  Sparkles,
  Lightbulb,
  Target,
  BarChart3,
  MessageSquareQuote,
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  Shield,
  Zap,
  Users,
  RefreshCw,
  Trash2,
  Loader2,
  Clock,
  BookOpen,
  ListChecks,
  ArrowUpDown,
  File,
  FileSpreadsheet,
  Compass,
  Presentation,
  Rocket,
  Eye,
  HelpCircle,
  Gauge,
  Play,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface Strategy {
  storytelling?: {
    hook: string;
    narrative: string;
    emotionalAnchors: string[];
    keyDataPoints: string[];
    closingStatement: string;
  };
  actionPlan?: {
    immediate: { action: string; impact: string; effort: string; details: string }[];
    shortTerm: { action: string; impact: string; effort: string; details: string }[];
    longTerm: { action: string; impact: string; effort: string; details: string }[];
  };
  improvements?: {
    doingWell: string[];
    needsAttention: { area: string; urgency: string; suggestion: string }[];
    hiddenOpportunities: { opportunity: string; potential: string; howToCapture: string }[];
  };
  presentationOutline?: {
    title: string;
    slides: { title: string; content: string; talkingPoints: string[] }[];
    duration: string;
    audience: string;
  };
  risks?: { risk: string; probability: string; impact: string; mitigation: string }[];
  strategicQuestions?: { question: string; why: string; expectedInsight: string }[];
  estimatedImpact?: {
    summary: string;
    metrics: { metric: string; current: string; target: string; timeframe: string }[];
    quickWins: string[];
  };
}

interface DocumentDetail {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  fileSize?: number;
  wordCount?: number;
  language?: string;
  summary?: string;
  keyFindings?: { title: string; description: string; importance: string; evidence?: string }[];
  topics?: { name: string; description: string; relevance: string }[];
  methodology?: { type: string; description: string; strengths: string[]; limitations: string[] } | null;
  conclusions?: { title: string; description: string; confidence: string }[];
  recommendations?: { title: string; description: string; priority: string; type: string }[];
  actionItems?: { task: string; priority: string; category: string }[];
  swotAnalysis?: { strengths: string[]; weaknesses: string[]; opportunities: string[]; threats: string[] } | null;
  sentimentOverview?: { overall: string; score: number; details: string } | null;
  keyQuotes?: { text: string; context: string }[];
  statisticalData?: { hasData: boolean; metrics: { name: string; value: string; context: string }[]; trends: string[] } | null;
  targetAudience?: { primary: string; segments: string[]; insights: string } | null;
  dataQuality?: { score: string; completeness: string; reliability: string; gaps: string[] } | null;
  strategy?: Strategy | null;
  strategyStatus?: string | null;
  status: string;
  collectionId?: string;
  createdAt: string;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIcon(type: string) {
  if (type === "pdf") return <FileText className="h-6 w-6 text-red-500" />;
  if (["csv", "xlsx", "xls"].includes(type)) return <FileSpreadsheet className="h-6 w-6 text-green-600" />;
  return <File className="h-6 w-6 text-blue-500" />;
}

function priorityBadge(priority: string) {
  const colors: Record<string, string> = {
    alta: "bg-red-100 text-red-700 border-red-200",
    média: "bg-amber-100 text-amber-700 border-amber-200",
    baixa: "bg-gray-100 text-gray-600 border-gray-200",
  };
  return <Badge variant="outline" className={colors[priority?.toLowerCase()] || ""}>{priority}</Badge>;
}

function Section({ title, icon, children, className = "" }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">{icon}{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default function DocumentAnalysisPage() {
  const { id: collectionId, docId } = useParams<{ id: string; docId: string }>();
  const router = useRouter();
  const [doc, setDoc] = useState<DocumentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [generatingStrategy, setGeneratingStrategy] = useState(false);
  const prevStatusRef = useRef<{ status?: string; strategyStatus?: string | null }>({});

  const token = typeof window !== "undefined" ? localStorage.getItem("kit-pulse-token") : null;

  const fetchDoc = useCallback(async () => {
    if (!docId) return;
    try {
      const res = await api.get<{ data: DocumentDetail }>(`/documents/${docId}`);
      const newDoc = res.data;
      const prev = prevStatusRef.current;

      if (prev.status === "processing" && newDoc.status === "completed") {
        toast.success("Análise concluída!", { description: "O documento foi analisado com sucesso." });
      } else if (prev.status === "processing" && newDoc.status === "failed") {
        toast.error("Falha na análise");
      }
      if (prev.strategyStatus === "processing" && newDoc.strategyStatus === "completed") {
        toast.success("Estratégia pronta!", { description: "O roteiro de apresentação para o cliente foi gerado." });
      } else if (prev.strategyStatus === "processing" && newDoc.strategyStatus === "failed") {
        toast.error("Falha na estratégia");
      }

      prevStatusRef.current = { status: newDoc.status, strategyStatus: newDoc.strategyStatus };
      setDoc(newDoc);
    } catch {
      setDoc(null);
    } finally {
      setLoading(false);
    }
  }, [docId]);

  useEffect(() => { fetchDoc(); }, [fetchDoc]);

  useEffect(() => {
    const shouldPoll = doc && (doc.status === "processing" || doc.strategyStatus === "processing");
    if (!shouldPoll) return;
    const interval = setInterval(fetchDoc, 3000);
    return () => clearInterval(interval);
  }, [doc, fetchDoc]);

  const handleReanalyze = async () => {
    if (!docId) return;
    setReanalyzing(true);
    try {
      await fetch(`${API_URL}/documents/${docId}/reanalyze`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      setDoc(prev => prev ? { ...prev, status: "processing" } : prev);
    } catch {} finally { setReanalyzing(false); }
  };

  const handleDelete = async () => {
    if (!docId || !confirm("Excluir este documento e toda a análise?")) return;
    setDeleting(true);
    try {
      await api.delete(`/documents/${docId}`);
      router.push(`/documents/${collectionId}`);
    } catch { setDeleting(false); }
  };

  const handleGenerateStrategy = async () => {
    if (!docId) return;
    setGeneratingStrategy(true);
    try {
      await fetch(`${API_URL}/documents/${docId}/generate-strategy`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      setDoc(prev => prev ? { ...prev, strategyStatus: "processing" } : prev);
    } catch {} finally { setGeneratingStrategy(false); }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="space-y-6 animate-pulse">
          <div className="flex items-center gap-4">
            <div className="h-9 w-9 rounded bg-muted" />
            <div className="space-y-2"><div className="h-7 w-64 rounded bg-muted" /><div className="h-4 w-40 rounded bg-muted" /></div>
          </div>
          <Card><CardHeader><div className="h-5 w-40 rounded bg-muted" /></CardHeader><CardContent className="space-y-3"><div className="h-4 w-full rounded bg-muted" /><div className="h-4 w-5/6 rounded bg-muted" /><div className="h-4 w-4/5 rounded bg-muted" /></CardContent></Card>
          <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => (<Card key={i}><CardHeader><div className="h-5 w-32 rounded bg-muted" /></CardHeader><CardContent className="space-y-2"><div className="h-4 w-full rounded bg-muted" /><div className="h-4 w-3/4 rounded bg-muted" /></CardContent></Card>))}</div>
        </div>
      </AppLayout>
    );
  }

  if (!doc) {
    return (
      <AppLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Documento não encontrado.</p>
          <Link href={`/documents/${collectionId}`}><Button variant="link" className="mt-2">Voltar à pasta</Button></Link>
        </div>
      </AppLayout>
    );
  }

  const findings = (doc.keyFindings || []);
  const topics = (doc.topics || []);
  const conclusions = (doc.conclusions || []);
  const recommendations = (doc.recommendations || []);
  const actionItems = (doc.actionItems || []);
  const quotes = (doc.keyQuotes || []);
  const swot = doc.swotAnalysis;
  const sentiment = doc.sentimentOverview;
  const stats = doc.statisticalData;
  const audience = doc.targetAudience;
  const quality = doc.dataQuality;
  const methodology = doc.methodology;
  const strategy = doc.strategy as Strategy | null;

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/documents/${collectionId}`}>
              <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
            </Link>
            <div className="flex items-center gap-3">
              {fileIcon(doc.fileType)}
              <div>
                <h1 className="text-2xl font-bold tracking-tight">{doc.title}</h1>
                <p className="text-sm text-muted-foreground">
                  {doc.fileName} · {formatFileSize(doc.fileSize)}
                  {doc.wordCount ? ` · ${doc.wordCount.toLocaleString()} palavras` : ""}
                  {doc.language ? ` · ${doc.language}` : ""}
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleReanalyze} disabled={reanalyzing || doc.status === "processing"}>
              <RefreshCw className={`mr-2 h-4 w-4 ${reanalyzing ? "animate-spin" : ""}`} />Reanalisar
            </Button>
            <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleting}>
              <Trash2 className="mr-2 h-4 w-4" />Excluir
            </Button>
          </div>
        </div>

        {doc.status === "processing" && (
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="flex items-center gap-4 p-6">
              <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
              <div><p className="font-semibold text-amber-800">Analisando documento com IA...</p><p className="text-sm text-amber-700">Isso pode levar até 30 segundos.</p></div>
            </CardContent>
          </Card>
        )}

        {doc.status === "failed" && (
          <Card className="border-destructive bg-destructive/5">
            <CardContent className="flex items-center gap-4 p-6">
              <AlertTriangle className="h-8 w-8 text-destructive" />
              <div><p className="font-semibold text-destructive">Falha na análise</p><p className="text-sm text-muted-foreground">Tente reanalisar.</p></div>
            </CardContent>
          </Card>
        )}

        {doc.status === "completed" && (
          <>
            {/* Resumo */}
            {doc.summary && (
              <Section title="Resumo Executivo" icon={<Sparkles className="h-5 w-5 text-violet-500" />}>
                <div className="prose prose-sm max-w-none">
                  {doc.summary.split("\n").map((p, i) => <p key={i} className="text-sm leading-relaxed mb-2">{p}</p>)}
                </div>
              </Section>
            )}

            {/* Stats row */}
            <div className="grid gap-4 md:grid-cols-4">
              <Card><CardContent className="pt-6"><div className="text-2xl font-bold">{findings.length}</div><p className="text-xs text-muted-foreground">Achados-chave</p></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-2xl font-bold">{topics.length}</div><p className="text-xs text-muted-foreground">Tópicos</p></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-2xl font-bold">{recommendations.length}</div><p className="text-xs text-muted-foreground">Recomendações</p></CardContent></Card>
              {sentiment && (
                <Card><CardContent className="pt-6"><div className={`text-2xl font-bold ${sentiment.overall?.toLowerCase() === "positivo" ? "text-green-600" : sentiment.overall?.toLowerCase() === "negativo" ? "text-red-600" : "text-gray-600"}`}>{sentiment.overall}</div><p className="text-xs text-muted-foreground">Sentimento</p></CardContent></Card>
              )}
            </div>

            {/* Achados-chave */}
            {findings.length > 0 && (
              <Section title={`Achados-Chave (${findings.length})`} icon={<Lightbulb className="h-5 w-5 text-amber-500" />}>
                <div className="space-y-3">
                  {findings.map((f, i) => (
                    <div key={i} className="rounded-lg border p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold">{f.title}</h4>
                        {priorityBadge(f.importance)}
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{f.description}</p>
                      {f.evidence && <p className="mt-2 text-xs italic text-muted-foreground">{f.evidence}</p>}
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Tópicos */}
            {topics.length > 0 && (
              <Section title={`Tópicos (${topics.length})`} icon={<Target className="h-5 w-5 text-blue-500" />}>
                <div className="flex flex-wrap gap-2">
                  {topics.map((t, i) => (
                    <Badge key={i} variant="secondary" className="py-1.5 px-3" title={t.description}>
                      {t.name} <span className="ml-1 text-xs opacity-60">({t.relevance})</span>
                    </Badge>
                  ))}
                </div>
              </Section>
            )}

            {/* SWOT */}
            {swot && (
              <Section title="Análise SWOT" icon={<ArrowUpDown className="h-5 w-5 text-indigo-500" />}>
                <div className="grid gap-4 md:grid-cols-2">
                  {([
                    { label: "Forças", items: swot.strengths, color: "emerald" },
                    { label: "Fraquezas", items: swot.weaknesses, color: "red" },
                    { label: "Oportunidades", items: swot.opportunities, color: "blue" },
                    { label: "Ameaças", items: swot.threats, color: "amber" },
                  ] as const).map(({ label, items, color }) => (
                    <div key={label} className={`rounded-lg border-l-4 border-${color}-400 bg-${color}-50/50 p-4`}>
                      <p className={`text-sm font-semibold text-${color}-700 mb-2`}>{label}</p>
                      <ul className="space-y-1">
                        {items?.map((item, j) => <li key={j} className="text-xs text-muted-foreground flex items-start gap-1.5"><span className={`text-${color}-500`}>•</span>{item}</li>)}
                      </ul>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Recomendações */}
            {recommendations.length > 0 && (
              <Section title={`Recomendações (${recommendations.length})`} icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}>
                <div className="space-y-2">
                  {recommendations.map((r, i) => (
                    <div key={i} className="rounded-lg border p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div><h4 className="text-sm font-semibold">{r.title}</h4><p className="text-sm text-muted-foreground mt-1">{r.description}</p></div>
                        {priorityBadge(r.priority)}
                      </div>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Ações */}
            {actionItems.length > 0 && (
              <Section title={`Plano de Ação (${actionItems.length})`} icon={<ListChecks className="h-5 w-5 text-teal-500" />}>
                <div className="space-y-2">
                  {actionItems.map((a, i) => (
                    <div key={i} className="flex items-center gap-3 rounded-lg border p-3">
                      <CheckCircle2 className="h-4 w-4 text-teal-500 shrink-0" />
                      <div className="flex-1"><p className="text-sm">{a.task}</p><p className="text-xs text-muted-foreground">{a.category}</p></div>
                      {priorityBadge(a.priority)}
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Conclusões */}
            {conclusions.length > 0 && (
              <Section title={`Conclusões (${conclusions.length})`} icon={<BookOpen className="h-5 w-5 text-purple-500" />}>
                <div className="space-y-3">
                  {conclusions.map((c, i) => (
                    <div key={i} className="rounded-lg border p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-semibold">{c.title}</h4>
                        <Badge className={c.confidence?.toLowerCase() === "alta" ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-600"}>{c.confidence}</Badge>
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">{c.description}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Público-alvo */}
            {audience && (
              <Section title="Público-Alvo" icon={<Users className="h-5 w-5 text-pink-500" />}>
                <div className="space-y-3">
                  <p className="text-sm"><span className="font-medium">Principal:</span> {audience.primary}</p>
                  {audience.segments?.length > 0 && <div className="flex flex-wrap gap-2">{audience.segments.map((s, i) => <Badge key={i} variant="outline">{s}</Badge>)}</div>}
                  {audience.insights && <p className="text-sm text-muted-foreground">{audience.insights}</p>}
                </div>
              </Section>
            )}

            {/* Citações */}
            {quotes.length > 0 && (
              <Section title={`Citações-Chave (${quotes.length})`} icon={<MessageSquareQuote className="h-5 w-5 text-rose-500" />}>
                <div className="space-y-3">
                  {quotes.map((q, i) => (
                    <div key={i} className="rounded-lg border-l-4 border-rose-300 bg-rose-50/50 p-4">
                      <p className="text-sm italic">&ldquo;{q.text}&rdquo;</p>
                      <p className="mt-2 text-xs text-muted-foreground">{q.context}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {/* Dados Estatísticos */}
            {stats?.hasData && stats.metrics?.length > 0 && (
              <Section title="Dados Estatísticos" icon={<BarChart3 className="h-5 w-5 text-cyan-500" />}>
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {stats.metrics.map((m, i) => (
                      <div key={i} className="rounded-lg border bg-card p-3 text-center">
                        <p className="text-2xl font-bold">{m.value}</p>
                        <p className="text-xs font-medium">{m.name}</p>
                        <p className="text-xs text-muted-foreground">{m.context}</p>
                      </div>
                    ))}
                  </div>
                  {stats.trends?.length > 0 && (
                    <div>
                      <p className="text-sm font-medium mb-2">Tendências</p>
                      <ul className="space-y-1">{stats.trends.map((t, i) => <li key={i} className="text-xs text-muted-foreground flex items-start gap-2"><TrendingUp className="h-3 w-3 shrink-0 mt-0.5 text-cyan-500" /> {t}</li>)}</ul>
                    </div>
                  )}
                </div>
              </Section>
            )}

            {/* Lacunas */}
            {quality?.gaps && quality.gaps.length > 0 && (
              <Section title="Lacunas Identificadas" icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}>
                <div className="space-y-2">
                  {quality.gaps.map((gap, i) => (
                    <div key={i} className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                      <span className="text-sm">{gap}</span>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </>
        )}

        {/* ========== ESTRATEGISTA IA ========== */}
        {doc.status === "completed" && (
          <div className="space-y-4">
            <Separator className="my-6" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white">
                  <Compass className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">Estrategista IA</h2>
                  <p className="text-sm text-muted-foreground">Como contar a história da pesquisa para o cliente</p>
                </div>
              </div>
              {!strategy && doc.strategyStatus !== "processing" && (
                <Button onClick={handleGenerateStrategy} disabled={generatingStrategy} className="bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700">
                  {generatingStrategy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Rocket className="mr-2 h-4 w-4" />}
                  Gerar Estratégia
                </Button>
              )}
              {strategy && (
                <Button variant="outline" size="sm" onClick={handleGenerateStrategy} disabled={generatingStrategy || doc.strategyStatus === "processing"}>
                  <RefreshCw className={`mr-2 h-4 w-4 ${doc.strategyStatus === "processing" ? "animate-spin" : ""}`} />Regerar
                </Button>
              )}
            </div>

            {doc.strategyStatus === "processing" && (
              <Card className="border-violet-300 bg-violet-50">
                <CardContent className="flex items-center gap-4 p-6">
                  <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
                  <div><p className="font-semibold text-violet-800">Montando a estratégia de apresentação...</p><p className="text-sm text-violet-700">Criando roteiro de storytelling, plano de ação e recomendações. Até 40 segundos.</p></div>
                </CardContent>
              </Card>
            )}

            {doc.strategyStatus === "failed" && !strategy && (
              <Card className="border-destructive bg-destructive/5">
                <CardContent className="flex items-center gap-4 p-6">
                  <AlertTriangle className="h-8 w-8 text-destructive" />
                  <div><p className="font-semibold text-destructive">Falha ao gerar estratégia</p><p className="text-sm text-muted-foreground">Tente gerar novamente.</p></div>
                </CardContent>
              </Card>
            )}

            {strategy && (
              <>
                {strategy.storytelling && (
                  <Section title="Storytelling — Roteiro para o Cliente" icon={<BookOpen className="h-5 w-5 text-violet-500" />} className="border-violet-200">
                    <div className="space-y-4">
                      <div className="rounded-xl bg-gradient-to-r from-violet-50 to-purple-50 border border-violet-200 p-5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-violet-500 mb-2">Como Abrir a Apresentação</p>
                        <p className="text-lg font-semibold text-violet-900 italic">&ldquo;{strategy.storytelling.hook}&rdquo;</p>
                      </div>
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Roteiro da Apresentação</p>
                        <div className="prose prose-sm max-w-none">{strategy.storytelling.narrative.split("\n").map((p, i) => <p key={i} className="text-sm leading-relaxed mb-2">{p}</p>)}</div>
                      </div>
                      {strategy.storytelling.emotionalAnchors?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Pontos que Conectam com o Cliente</p>
                          <div className="flex flex-wrap gap-2">{strategy.storytelling.emotionalAnchors.map((a, i) => <Badge key={i} variant="outline" className="bg-pink-50 text-pink-700 border-pink-200">{a}</Badge>)}</div>
                        </div>
                      )}
                      {strategy.storytelling.keyDataPoints?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Dados da Pesquisa para Destacar</p>
                          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{strategy.storytelling.keyDataPoints.map((d, i) => <div key={i} className="flex items-start gap-2 rounded-lg border p-3 bg-violet-50/50"><BarChart3 className="h-4 w-4 shrink-0 text-violet-500 mt-0.5" /><span className="text-sm">{d}</span></div>)}</div>
                        </div>
                      )}
                      <div className="rounded-xl bg-gradient-to-r from-purple-50 to-violet-50 border border-purple-200 p-5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-purple-500 mb-2">Como Fechar a Apresentação</p>
                        <p className="text-lg font-semibold text-purple-900 italic">&ldquo;{strategy.storytelling.closingStatement}&rdquo;</p>
                      </div>
                    </div>
                  </Section>
                )}

                {strategy.actionPlan && (
                  <Section title="Recomendações para o Cliente" icon={<Rocket className="h-5 w-5 text-emerald-500" />} className="border-emerald-200">
                    <div className="space-y-5">
                      {[
                        { label: "Agir Agora (0-30 dias)", items: strategy.actionPlan.immediate, color: "red" },
                        { label: "Próximos Passos (1-3 meses)", items: strategy.actionPlan.shortTerm, color: "amber" },
                        { label: "Visão de Futuro (3-12 meses)", items: strategy.actionPlan.longTerm, color: "blue" },
                      ].map(({ label, items }) => items?.length > 0 && (
                        <div key={label}>
                          <p className="text-sm font-semibold mb-3">{label}</p>
                          <div className="space-y-2">{items.map((item, i) => (
                            <div key={i} className="rounded-lg border p-4 hover:bg-muted/30 transition-colors">
                              <div className="flex items-start justify-between gap-4">
                                <div className="flex-1"><p className="text-sm font-medium">{item.action}</p><p className="text-xs text-muted-foreground mt-1">{item.details}</p></div>
                                <div className="flex gap-1.5 shrink-0"><Badge variant="outline" className="text-[10px]">Impacto: {item.impact}</Badge><Badge variant="outline" className="text-[10px]">Esforço: {item.effort}</Badge></div>
                              </div>
                            </div>
                          ))}</div>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}

                {strategy.improvements && (
                  <Section title="O que a Pesquisa Revelou" icon={<TrendingUp className="h-5 w-5 text-sky-500" />} className="border-sky-200">
                    <div className="space-y-5">
                      {strategy.improvements.doingWell?.length > 0 && (
                        <div>
                          <p className="text-sm font-semibold mb-2 flex items-center gap-2"><CheckCircle2 className="h-4 w-4 text-emerald-500" /> Pontos Fortes do Cliente</p>
                          <div className="grid gap-2 sm:grid-cols-2">{strategy.improvements.doingWell.map((item, i) => <div key={i} className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3"><CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" /><span className="text-sm">{item}</span></div>)}</div>
                        </div>
                      )}
                      {strategy.improvements.needsAttention?.length > 0 && (
                        <div>
                          <p className="text-sm font-semibold mb-2 flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" /> Pontos de Atenção</p>
                          <div className="space-y-2">{strategy.improvements.needsAttention.map((item, i) => <div key={i} className="rounded-lg border border-amber-200 bg-amber-50/50 p-4"><div className="flex items-center justify-between mb-1"><p className="text-sm font-medium">{item.area}</p><Badge variant="outline" className={item.urgency === "crítica" ? "bg-red-100 text-red-700 border-red-200" : item.urgency === "alta" ? "bg-amber-100 text-amber-700 border-amber-200" : "bg-gray-100 text-gray-600"}>{item.urgency}</Badge></div><p className="text-xs text-muted-foreground">{item.suggestion}</p></div>)}</div>
                        </div>
                      )}
                      {strategy.improvements.hiddenOpportunities?.length > 0 && (
                        <div>
                          <p className="text-sm font-semibold mb-2 flex items-center gap-2"><Eye className="h-4 w-4 text-violet-500" /> Oportunidades que a Pesquisa Revelou</p>
                          <div className="space-y-2">{strategy.improvements.hiddenOpportunities.map((item, i) => <div key={i} className="rounded-lg border border-violet-200 bg-violet-50/50 p-4"><p className="text-sm font-medium">{item.opportunity}</p><p className="text-xs text-muted-foreground mt-1"><span className="font-medium">Potencial:</span> {item.potential}</p><p className="text-xs text-muted-foreground"><span className="font-medium">Como capturar:</span> {item.howToCapture}</p></div>)}</div>
                        </div>
                      )}
                    </div>
                  </Section>
                )}

                {strategy.presentationOutline && (
                  <Section title="Estrutura da Apresentação ao Cliente" icon={<Presentation className="h-5 w-5 text-indigo-500" />} className="border-indigo-200">
                    <div className="space-y-4">
                      <div className="flex items-center justify-between rounded-lg bg-indigo-50 p-4 border border-indigo-200">
                        <div><p className="font-semibold text-indigo-900">{strategy.presentationOutline.title}</p><p className="text-xs text-indigo-700">{strategy.presentationOutline.audience} · {strategy.presentationOutline.duration}</p></div>
                        <Badge className="bg-indigo-100 text-indigo-700">{strategy.presentationOutline.slides?.length || 0} slides</Badge>
                      </div>
                      <div className="space-y-3">
                        {strategy.presentationOutline.slides?.map((slide, i) => (
                          <div key={i} className="rounded-lg border p-4 relative">
                            <div className="absolute -left-3 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-indigo-600 text-[10px] font-bold text-white">{i + 1}</div>
                            <p className="text-sm font-semibold ml-4">{slide.title}</p>
                            <p className="text-xs text-muted-foreground mt-1 ml-4">{slide.content}</p>
                            {slide.talkingPoints?.length > 0 && <ul className="mt-2 ml-4 space-y-1">{slide.talkingPoints.map((tp, j) => <li key={j} className="text-xs text-muted-foreground flex items-start gap-1.5"><Play className="h-3 w-3 shrink-0 mt-0.5 text-indigo-400" /> {tp}</li>)}</ul>}
                          </div>
                        ))}
                      </div>
                    </div>
                  </Section>
                )}

                {strategy.risks && strategy.risks.length > 0 && (
                  <Section title="Riscos Identificados pela Pesquisa" icon={<Shield className="h-5 w-5 text-red-500" />} className="border-red-200">
                    <div className="space-y-3">{strategy.risks.map((r, i) => (
                      <div key={i} className="rounded-lg border p-4">
                        <div className="flex items-start justify-between gap-4">
                          <p className="text-sm font-medium">{r.risk}</p>
                          <div className="flex gap-1.5 shrink-0">
                            <Badge variant="outline" className={r.probability === "alta" ? "bg-red-100 text-red-700 border-red-200" : r.probability === "média" ? "bg-amber-100 text-amber-700 border-amber-200" : "bg-green-100 text-green-700 border-green-200"}>P: {r.probability}</Badge>
                            <Badge variant="outline" className={r.impact === "alto" ? "bg-red-100 text-red-700 border-red-200" : r.impact === "médio" ? "bg-amber-100 text-amber-700 border-amber-200" : "bg-green-100 text-green-700 border-green-200"}>I: {r.impact}</Badge>
                          </div>
                        </div>
                        <p className="text-xs text-muted-foreground mt-2"><span className="font-medium">Mitigação:</span> {r.mitigation}</p>
                      </div>
                    ))}</div>
                  </Section>
                )}

                {strategy.strategicQuestions && strategy.strategicQuestions.length > 0 && (
                  <Section title="Perguntas para Provocar o Cliente" icon={<HelpCircle className="h-5 w-5 text-teal-500" />} className="border-teal-200">
                    <div className="space-y-3">{strategy.strategicQuestions.map((q, i) => (
                      <div key={i} className="rounded-lg border border-teal-200 bg-teal-50/50 p-4">
                        <p className="text-sm font-semibold text-teal-900">{q.question}</p>
                        <p className="text-xs text-muted-foreground mt-1"><span className="font-medium">Por quê:</span> {q.why}</p>
                        <p className="text-xs text-muted-foreground"><span className="font-medium">Insight esperado:</span> {q.expectedInsight}</p>
                      </div>
                    ))}</div>
                  </Section>
                )}

                {strategy.estimatedImpact && (
                  <Section title="Impacto Esperado para o Cliente" icon={<Gauge className="h-5 w-5 text-orange-500" />} className="border-orange-200">
                    <div className="space-y-4">
                      <p className="text-sm leading-relaxed">{strategy.estimatedImpact.summary}</p>
                      {strategy.estimatedImpact.metrics?.length > 0 && (
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead><tr className="border-b text-xs text-muted-foreground"><th className="text-left py-2 pr-4">Métrica</th><th className="text-left py-2 pr-4">Atual</th><th className="text-left py-2 pr-4">Meta</th><th className="text-left py-2">Prazo</th></tr></thead>
                            <tbody>{strategy.estimatedImpact.metrics.map((m, i) => <tr key={i} className="border-b last:border-0"><td className="py-2 pr-4 font-medium">{m.metric}</td><td className="py-2 pr-4 text-muted-foreground">{m.current}</td><td className="py-2 pr-4 text-emerald-600 font-medium">{m.target}</td><td className="py-2 text-muted-foreground">{m.timeframe}</td></tr>)}</tbody>
                          </table>
                        </div>
                      )}
                      {strategy.estimatedImpact.quickWins?.length > 0 && (
                        <div>
                          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2">Quick Wins</p>
                          <div className="grid gap-2 sm:grid-cols-2">{strategy.estimatedImpact.quickWins.map((w, i) => <div key={i} className="flex items-start gap-2 rounded-lg border border-orange-200 bg-orange-50/50 p-3"><Zap className="h-4 w-4 shrink-0 text-orange-500 mt-0.5" /><span className="text-sm">{w}</span></div>)}</div>
                        </div>
                      )}
                    </div>
                  </Section>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </AppLayout>
  );
}
