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
import { formatDate } from "@/lib/utils";
import {
  ArrowLeft,
  Upload,
  FileText,
  File,
  FileSpreadsheet,
  Loader2,
  Trash2,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FolderOpen,
  ArrowRight,
  Compass,
  TrendingUp,
  Target,
  Shield,
  Lightbulb,
  Zap,
  HelpCircle,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface DocItem {
  id: string;
  title: string;
  fileName: string;
  fileType: string;
  fileSize?: number;
  wordCount?: number;
  summary?: string;
  status: string;
  strategyStatus?: string | null;
  createdAt: string;
  topics?: { name: string }[];
  keyFindings?: { title: string }[];
}

interface CrossAnalysis {
  executiveSummary?: string;
  convergences?: { finding: string; documents: string[]; significance: string }[];
  contradictions?: { topic: string; perspectives: string[]; analysis: string }[];
  emergentPatterns?: { pattern: string; evidence: string; implication: string }[];
  integratedRecommendations?: { recommendation: string; priority: string; basedOn: string; details: string }[];
  gaps?: { gap: string; suggestion: string }[];
  overallAssessment?: { strengths: string[]; weaknesses: string[]; overallConclusion: string };
  suggestedNextSteps?: { step: string; rationale: string }[];
}

interface CollectionDetail {
  id: string;
  title: string;
  description?: string;
  crossAnalysis?: CrossAnalysis | null;
  crossAnalysisStatus?: string | null;
  documents: DocItem[];
  createdAt: string;
  updatedAt: string;
}

function fileIcon(type: string) {
  if (type === "pdf") return <FileText className="h-5 w-5 text-red-500" />;
  if (["csv", "xlsx", "xls"].includes(type)) return <FileSpreadsheet className="h-5 w-5 text-green-600" />;
  return <File className="h-5 w-5 text-blue-500" />;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Section({ title, icon, children, className = "" }: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={className}>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {icon}
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default function CollectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [col, setCol] = useState<CollectionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [generatingCross, setGeneratingCross] = useState(false);
  const prevCrossRef = useRef<string | null | undefined>(undefined);

  const token = typeof window !== "undefined" ? localStorage.getItem("kit-pulse-token") : null;

  const fetchCollection = useCallback(async () => {
    if (!id) return;
    try {
      const res = await api.get<{ data: CollectionDetail }>(`/documents/collections/${id}`);
      const data = res.data;

      const prevCross = prevCrossRef.current;
      if (prevCross === "processing" && data.crossAnalysisStatus === "completed") {
        toast.success("Análise cruzada concluída!", { description: "A síntese integrada dos documentos está pronta." });
      } else if (prevCross === "processing" && data.crossAnalysisStatus === "failed") {
        toast.error("Falha na análise cruzada");
      }

      const prevProcessing = col?.documents.filter(d => d.status === "processing").map(d => d.id) || [];
      for (const doc of data.documents) {
        if (prevProcessing.includes(doc.id) && doc.status === "completed") {
          toast.success(`"${doc.title}" analisado!`);
        }
      }

      prevCrossRef.current = data.crossAnalysisStatus;
      setCol(data);
    } catch {
      setCol(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchCollection();
  }, [fetchCollection]);

  useEffect(() => {
    const hasProcessing = col && (
      col.crossAnalysisStatus === "processing" ||
      col.documents.some(d => d.status === "processing")
    );
    if (!hasProcessing) return;
    const interval = setInterval(fetchCollection, 3000);
    return () => clearInterval(interval);
  }, [col, fetchCollection]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;

    setUploading(true);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("collectionId", id);

    try {
      const res = await fetch(`${API_URL}/documents/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const json = await res.json();
      if (json.success) {
        setCol(prev => prev ? { ...prev, documents: [json.data, ...prev.documents] } : prev);
        toast.success("Documento enviado! Analisando...");
      } else {
        toast.error(json.error || "Erro ao enviar");
      }
    } catch {
      toast.error("Erro ao enviar documento");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    if (!confirm("Excluir este documento?")) return;
    try {
      await api.delete(`/documents/${docId}`);
      setCol(prev => prev ? { ...prev, documents: prev.documents.filter(d => d.id !== docId) } : prev);
      toast.success("Documento excluído");
    } catch {
      toast.error("Erro ao excluir");
    }
  };

  const handleDeleteCollection = async () => {
    if (!id || !confirm("Excluir esta pasta e TODOS os documentos dentro dela?")) return;
    setDeleting(true);
    try {
      await api.delete(`/documents/collections/${id}`);
      router.push("/documents");
      toast.success("Pasta excluída");
    } catch {
      toast.error("Erro ao excluir pasta");
      setDeleting(false);
    }
  };

  const handleCrossAnalysis = async () => {
    if (!id) return;
    setGeneratingCross(true);
    try {
      await fetch(`${API_URL}/documents/collections/${id}/cross-analysis`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      });
      setCol(prev => prev ? { ...prev, crossAnalysisStatus: "processing" } : prev);
      prevCrossRef.current = "processing";
    } catch {
      toast.error("Erro ao iniciar análise");
    } finally {
      setGeneratingCross(false);
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="space-y-6 animate-pulse">
          <div className="flex items-center gap-4">
            <div className="h-9 w-9 rounded bg-muted" />
            <div className="space-y-2">
              <div className="h-7 w-64 rounded bg-muted" />
              <div className="h-4 w-40 rounded bg-muted" />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i}>
                <CardHeader><div className="h-5 w-40 rounded bg-muted" /></CardHeader>
                <CardContent className="space-y-2">
                  <div className="h-4 w-full rounded bg-muted" />
                  <div className="h-4 w-3/4 rounded bg-muted" />
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </AppLayout>
    );
  }

  if (!col) {
    return (
      <AppLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Pasta não encontrada.</p>
          <Link href="/documents">
            <Button variant="link" className="mt-2">Voltar</Button>
          </Link>
        </div>
      </AppLayout>
    );
  }

  const analyzedDocs = col.documents.filter(d => d.status === "completed");
  const processingDocs = col.documents.filter(d => d.status === "processing");
  const cross = col.crossAnalysis as CrossAnalysis | null;

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <Link href="/documents">
              <Button variant="ghost" size="icon"><ArrowLeft className="h-4 w-4" /></Button>
            </Link>
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                <FolderOpen className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight">{col.title}</h1>
                {col.description && (
                  <p className="text-sm text-muted-foreground">{col.description}</p>
                )}
                <p className="text-xs text-muted-foreground">
                  {col.documents.length} documentos · {analyzedDocs.length} analisados
                </p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.csv,.docx,.doc,.xlsx,.xls,.json,.md"
              className="hidden"
              onChange={handleUpload}
              disabled={uploading}
            />
            <Button onClick={() => fileInputRef.current?.click()} disabled={uploading}>
              {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
              {uploading ? "Enviando..." : "Upload"}
            </Button>
            <Button variant="destructive" size="sm" onClick={handleDeleteCollection} disabled={deleting}>
              <Trash2 className="mr-2 h-4 w-4" />
              Excluir Pasta
            </Button>
          </div>
        </div>

        {/* Documents List */}
        {col.documents.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-16">
            <FileText className="mb-4 h-16 w-16 text-muted-foreground/30" />
            <h3 className="text-lg font-semibold">Nenhum documento nesta pasta</h3>
            <p className="mb-6 max-w-lg text-center text-sm text-muted-foreground">
              Faça upload de PDFs, planilhas, relatórios ou qualquer documento.
              A IA analisa cada um individualmente e depois você pode gerar uma análise cruzada de todos.
            </p>
            <Button onClick={() => fileInputRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />
              Enviar Documento
            </Button>
          </Card>
        ) : (
          <div className="space-y-2">
            {col.documents.map((doc) => (
              <Card key={doc.id} className="group transition-shadow hover:shadow-md">
                <CardContent className="flex items-center gap-4 p-4">
                  <Link href={`/documents/${col.id}/${doc.id}`} className="flex flex-1 items-center gap-4 min-w-0 cursor-pointer">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                      {fileIcon(doc.fileType)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium truncate">{doc.title}</p>
                        {doc.status === "processing" && (
                          <Badge variant="secondary"><Loader2 className="mr-1 h-3 w-3 animate-spin" />Analisando</Badge>
                        )}
                        {doc.status === "completed" && (
                          <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
                            <CheckCircle2 className="mr-1 h-3 w-3" />Analisado
                          </Badge>
                        )}
                        {doc.status === "failed" && (
                          <Badge variant="destructive">Erro</Badge>
                        )}
                        {doc.strategyStatus === "completed" && (
                          <Badge className="bg-violet-100 text-violet-700 border-violet-200 text-[10px]">
                            <Compass className="mr-1 h-3 w-3" />Estratégia
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {doc.fileName} · {formatFileSize(doc.fileSize)}
                        {doc.summary && ` · ${doc.summary.substring(0, 80)}...`}
                      </p>
                    </div>
                    <div className="hidden sm:flex items-center gap-3 shrink-0 text-xs text-muted-foreground">
                      {doc.topics && (doc.topics as { name: string }[]).length > 0 && (
                        <div className="flex gap-1">
                          {(doc.topics as { name: string }[]).slice(0, 2).map((t, i) => (
                            <Badge key={i} variant="outline" className="text-[10px]">{t.name}</Badge>
                          ))}
                        </div>
                      )}
                      <span>{formatDate(doc.createdAt)}</span>
                      <ArrowRight className="h-4 w-4" />
                    </div>
                  </Link>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-colors"
                    onClick={() => handleDeleteDoc(doc.id)}
                    title="Excluir documento"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Cross Analysis Section */}
        {col.documents.length > 0 && (
          <>
            <Separator className="my-4" />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-purple-600 text-white">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-xl font-bold">Análise Cruzada</h2>
                  <p className="text-sm text-muted-foreground">
                    Síntese integrada de todos os {analyzedDocs.length} documentos analisados
                  </p>
                </div>
              </div>

              {analyzedDocs.length >= 1 && (
                <div className="flex gap-2">
                  {!cross && col.crossAnalysisStatus !== "processing" && (
                    <Button
                      onClick={handleCrossAnalysis}
                      disabled={generatingCross}
                      className="bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700"
                    >
                      {generatingCross ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
                      Gerar Análise Cruzada
                    </Button>
                  )}
                  {cross && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCrossAnalysis}
                      disabled={generatingCross || col.crossAnalysisStatus === "processing"}
                    >
                      <RefreshCw className={`mr-2 h-4 w-4 ${col.crossAnalysisStatus === "processing" ? "animate-spin" : ""}`} />
                      Regerar
                    </Button>
                  )}
                </div>
              )}
            </div>

            {analyzedDocs.length === 0 && (
              <Card className="border-amber-200 bg-amber-50">
                <CardContent className="flex items-center gap-3 p-4">
                  <Clock className="h-5 w-5 text-amber-600" />
                  <p className="text-sm text-amber-800">
                    Aguardando documentos serem analisados para gerar a análise cruzada.
                  </p>
                </CardContent>
              </Card>
            )}

            {col.crossAnalysisStatus === "processing" && (
              <Card className="border-violet-300 bg-violet-50">
                <CardContent className="flex items-center gap-4 p-6">
                  <Loader2 className="h-8 w-8 animate-spin text-violet-600" />
                  <div>
                    <p className="font-semibold text-violet-800">Gerando análise cruzada...</p>
                    <p className="text-sm text-violet-700">
                      Cruzando dados de {analyzedDocs.length} documentos para encontrar padrões, convergências e insights integrados.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {col.crossAnalysisStatus === "failed" && !cross && (
              <Card className="border-destructive bg-destructive/5">
                <CardContent className="flex items-center gap-4 p-6">
                  <AlertTriangle className="h-8 w-8 text-destructive" />
                  <div>
                    <p className="font-semibold text-destructive">Falha na análise cruzada</p>
                    <p className="text-sm text-muted-foreground">Tente gerar novamente.</p>
                  </div>
                </CardContent>
              </Card>
            )}

            {cross && (
              <div className="space-y-4">
                {/* Resumo Executivo */}
                {cross.executiveSummary && (
                  <Section title="Resumo Executivo Integrado" icon={<Sparkles className="h-5 w-5 text-violet-500" />} className="border-violet-200">
                    <div className="prose prose-sm max-w-none">
                      {cross.executiveSummary.split("\n").map((p, i) => (
                        <p key={i} className="text-sm leading-relaxed mb-2">{p}</p>
                      ))}
                    </div>
                  </Section>
                )}

                {/* Convergências */}
                {cross.convergences && cross.convergences.length > 0 && (
                  <Section title={`Convergências (${cross.convergences.length})`} icon={<Target className="h-5 w-5 text-emerald-500" />} className="border-emerald-200">
                    <div className="space-y-3">
                      {cross.convergences.map((c, i) => (
                        <div key={i} className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-4">
                          <p className="text-sm font-medium">{c.finding}</p>
                          <p className="text-xs text-muted-foreground mt-1">{c.significance}</p>
                          <div className="flex flex-wrap gap-1 mt-2">
                            {c.documents.map((d, j) => (
                              <Badge key={j} variant="outline" className="text-[10px]">{d}</Badge>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}

                {/* Contradições */}
                {cross.contradictions && cross.contradictions.length > 0 && (
                  <Section title={`Contradições (${cross.contradictions.length})`} icon={<AlertTriangle className="h-5 w-5 text-amber-500" />} className="border-amber-200">
                    <div className="space-y-3">
                      {cross.contradictions.map((c, i) => (
                        <div key={i} className="rounded-lg border border-amber-200 bg-amber-50/50 p-4">
                          <p className="text-sm font-medium">{c.topic}</p>
                          <div className="mt-2 space-y-1">
                            {c.perspectives.map((p, j) => (
                              <p key={j} className="text-xs text-muted-foreground flex items-start gap-2">
                                <span className="shrink-0 font-medium text-amber-600">•</span> {p}
                              </p>
                            ))}
                          </div>
                          <p className="text-xs text-muted-foreground mt-2 italic">{c.analysis}</p>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}

                {/* Padrões Emergentes */}
                {cross.emergentPatterns && cross.emergentPatterns.length > 0 && (
                  <Section title={`Padrões Emergentes (${cross.emergentPatterns.length})`} icon={<TrendingUp className="h-5 w-5 text-blue-500" />} className="border-blue-200">
                    <div className="space-y-3">
                      {cross.emergentPatterns.map((p, i) => (
                        <div key={i} className="rounded-lg border border-blue-200 bg-blue-50/50 p-4">
                          <p className="text-sm font-medium">{p.pattern}</p>
                          <p className="text-xs text-muted-foreground mt-1"><span className="font-medium">Evidência:</span> {p.evidence}</p>
                          <p className="text-xs text-muted-foreground"><span className="font-medium">Implicação:</span> {p.implication}</p>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}

                {/* Recomendações Integradas */}
                {cross.integratedRecommendations && cross.integratedRecommendations.length > 0 && (
                  <Section title={`Recomendações Integradas (${cross.integratedRecommendations.length})`} icon={<Lightbulb className="h-5 w-5 text-amber-500" />} className="border-amber-200">
                    <div className="space-y-2">
                      {cross.integratedRecommendations.map((r, i) => (
                        <div key={i} className="rounded-lg border p-4 hover:bg-muted/30 transition-colors">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <p className="text-sm font-medium">{r.recommendation}</p>
                              <p className="text-xs text-muted-foreground mt-1">{r.details}</p>
                              <p className="text-xs text-muted-foreground mt-1"><span className="font-medium">Baseado em:</span> {r.basedOn}</p>
                            </div>
                            <Badge variant="outline" className={
                              r.priority === "alta" ? "bg-red-100 text-red-700 border-red-200" :
                              r.priority === "média" ? "bg-amber-100 text-amber-700 border-amber-200" :
                              "bg-gray-100 text-gray-600"
                            }>{r.priority}</Badge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}

                {/* Lacunas */}
                {cross.gaps && cross.gaps.length > 0 && (
                  <Section title={`Lacunas Identificadas (${cross.gaps.length})`} icon={<HelpCircle className="h-5 w-5 text-orange-500" />} className="border-orange-200">
                    <div className="space-y-2">
                      {cross.gaps.map((g, i) => (
                        <div key={i} className="rounded-lg border border-orange-200 bg-orange-50/50 p-4">
                          <p className="text-sm font-medium">{g.gap}</p>
                          <p className="text-xs text-muted-foreground mt-1">{g.suggestion}</p>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}

                {/* Avaliação Geral */}
                {cross.overallAssessment && (
                  <Section title="Avaliação Geral" icon={<Shield className="h-5 w-5 text-indigo-500" />} className="border-indigo-200">
                    <div className="space-y-4">
                      {cross.overallAssessment.strengths?.length > 0 && (
                        <div>
                          <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                            <CheckCircle2 className="h-4 w-4 text-emerald-500" /> Pontos Fortes
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {cross.overallAssessment.strengths.map((s, i) => (
                              <div key={i} className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3">
                                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500 mt-0.5" />
                                <span className="text-sm">{s}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {cross.overallAssessment.weaknesses?.length > 0 && (
                        <div>
                          <p className="text-sm font-semibold mb-2 flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-500" /> Limitações
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {cross.overallAssessment.weaknesses.map((w, i) => (
                              <div key={i} className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
                                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500 mt-0.5" />
                                <span className="text-sm">{w}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {cross.overallAssessment.overallConclusion && (
                        <div className="rounded-xl bg-gradient-to-r from-indigo-50 to-violet-50 border border-indigo-200 p-5">
                          <p className="text-xs font-semibold uppercase tracking-wider text-indigo-500 mb-2">Conclusão Geral</p>
                          <p className="text-sm leading-relaxed">{cross.overallAssessment.overallConclusion}</p>
                        </div>
                      )}
                    </div>
                  </Section>
                )}

                {/* Próximos Passos */}
                {cross.suggestedNextSteps && cross.suggestedNextSteps.length > 0 && (
                  <Section title="Próximos Passos Sugeridos" icon={<Zap className="h-5 w-5 text-yellow-500" />} className="border-yellow-200">
                    <div className="space-y-2">
                      {cross.suggestedNextSteps.map((s, i) => (
                        <div key={i} className="flex items-start gap-3 rounded-lg border p-4">
                          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-yellow-100 text-yellow-700 text-xs font-bold">
                            {i + 1}
                          </div>
                          <div>
                            <p className="text-sm font-medium">{s.step}</p>
                            <p className="text-xs text-muted-foreground mt-1">{s.rationale}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </Section>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
