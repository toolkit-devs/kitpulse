"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Upload,
  FileText,
  Lightbulb,
  Sparkles,
  Trash2,
  Loader2,
  ChevronDown,
  ChevronUp,
  File,
  FileSpreadsheet,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface StudyDocument {
  id: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  fileSize?: number;
  summary?: string;
  keyFindings?: string[];
  suggestions?: string[];
  status: string;
  createdAt: string;
}

function formatFileSize(bytes?: number): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIcon(type: string) {
  if (type === "pdf") return <FileText className="h-5 w-5 text-red-500" />;
  if (["csv", "xlsx", "xls"].includes(type)) return <FileSpreadsheet className="h-5 w-5 text-green-600" />;
  return <File className="h-5 w-5 text-blue-500" />;
}

export default function DocumentsPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [documents, setDocuments] = useState<StudyDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [expandedDoc, setExpandedDoc] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const token = typeof window !== "undefined" ? localStorage.getItem("kit-pulse-token") : null;

  const loadDocuments = useCallback(async () => {
    if (!studyId) return;
    try {
      const res = await fetch(`${API_URL}/documents/${studyId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (json.success) {
        setDocuments(json.data);
        if (json.data.length > 0 && !expandedDoc) {
          setExpandedDoc(json.data[0].id);
        }
      }
    } catch {
      setError("Erro ao carregar documentos");
    } finally {
      setLoading(false);
    }
  }, [studyId, token, expandedDoc]);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !studyId) return;

    setUploading(true);
    setUploadProgress("Enviando arquivo...");
    setError(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      setUploadProgress("Extraindo texto e analisando com IA...");

      const res = await fetch(`${API_URL}/documents/${studyId}/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const json = await res.json();

      if (json.success) {
        setDocuments((prev) => [json.data, ...prev]);
        setExpandedDoc(json.data.id);
        setUploadProgress(null);
      } else {
        setError(json.error || "Erro ao processar documento");
        setUploadProgress(null);
      }
    } catch {
      setError("Erro ao enviar documento");
      setUploadProgress(null);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (docId: string) => {
    if (!confirm("Tem certeza que deseja excluir este documento?")) return;
    try {
      await fetch(`${API_URL}/documents/${studyId}/${docId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setDocuments((prev) => prev.filter((d) => d.id !== docId));
      if (expandedDoc === docId) setExpandedDoc(null);
    } catch {
      setError("Erro ao excluir documento");
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex h-64 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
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
              <h1 className="text-2xl font-bold tracking-tight">Documentos</h1>
              <p className="text-sm text-muted-foreground">
                Suba arquivos para análise automática com IA
              </p>
            </div>
          </div>
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.csv,.docx,.doc,.xlsx,.xls"
              className="hidden"
              onChange={handleUpload}
              disabled={uploading}
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
            >
              {uploading ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Upload className="mr-2 h-4 w-4" />
              )}
              {uploading ? "Processando..." : "Enviar Documento"}
            </Button>
          </div>
        </div>

        {error && (
          <Card className="border-destructive bg-destructive/5">
            <CardContent className="flex items-center justify-between p-4">
              <span className="text-sm text-destructive">{error}</span>
              <button className="text-xs underline text-muted-foreground" onClick={() => setError(null)}>
                fechar
              </button>
            </CardContent>
          </Card>
        )}

        {uploadProgress && (
          <Card className="border-primary/30 bg-primary/5">
            <CardContent className="flex items-center gap-3 p-4">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <div>
                <p className="text-sm font-medium">{uploadProgress}</p>
                <p className="text-xs text-muted-foreground">
                  Isso pode levar alguns segundos dependendo do tamanho do arquivo.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {documents.length === 0 && !uploading && (
          <Card className="flex flex-col items-center justify-center py-16">
            <FileText className="mb-4 h-16 w-16 text-muted-foreground/30" />
            <h3 className="text-lg font-semibold">Nenhum documento enviado</h3>
            <p className="mb-6 max-w-md text-center text-sm text-muted-foreground">
              Suba PDFs, planilhas, transcrições ou qualquer documento relacionado à sua pesquisa.
              A IA vai analisar automaticamente e gerar um resumo, achados-chave e sugestões.
            </p>
            <Button onClick={() => fileInputRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />
              Enviar Primeiro Documento
            </Button>
          </Card>
        )}

        {documents.map((doc) => {
          const isExpanded = expandedDoc === doc.id;
          const findings = (doc.keyFindings || []) as string[];
          const suggestions = (doc.suggestions || []) as string[];

          return (
            <Card key={doc.id} className={isExpanded ? "border-primary/30" : ""}>
              <CardHeader
                className="cursor-pointer"
                onClick={() => setExpandedDoc(isExpanded ? null : doc.id)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    {fileIcon(doc.fileType)}
                    <div>
                      <CardTitle className="text-base">{doc.fileName}</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {formatFileSize(doc.fileSize)} · {new Date(doc.createdAt).toLocaleDateString("pt-BR")}
                      </p>
                    </div>
                    <Badge
                      variant={doc.status === "completed" ? "default" : doc.status === "processing" ? "secondary" : "destructive"}
                    >
                      {doc.status === "completed" ? "Analisado" : doc.status === "processing" ? "Processando" : "Erro"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(doc.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                </div>
              </CardHeader>

              {isExpanded && doc.status === "completed" && (
                <CardContent className="space-y-6 pt-0">
                  {doc.summary && (
                    <div>
                      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                        <Sparkles className="h-4 w-4 text-primary" />
                        Resumo da IA
                      </h4>
                      <div className="rounded-lg bg-muted/50 p-4 text-sm leading-relaxed whitespace-pre-wrap">
                        {doc.summary}
                      </div>
                    </div>
                  )}

                  {findings.length > 0 && (
                    <div>
                      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                        <Lightbulb className="h-4 w-4 text-amber-500" />
                        Achados-Chave
                      </h4>
                      <div className="space-y-2">
                        {findings.map((finding, i) => (
                          <div
                            key={i}
                            className="flex gap-3 rounded-lg border bg-card p-3 text-sm"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-700">
                              {i + 1}
                            </span>
                            <span>{finding}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {suggestions.length > 0 && (
                    <div>
                      <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold">
                        <Sparkles className="h-4 w-4 text-emerald-500" />
                        Sugestões para a Pesquisa
                      </h4>
                      <div className="space-y-2">
                        {suggestions.map((suggestion, i) => (
                          <div
                            key={i}
                            className="flex gap-3 rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 text-sm"
                          >
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                              →
                            </span>
                            <span>{suggestion}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </AppLayout>
  );
}
