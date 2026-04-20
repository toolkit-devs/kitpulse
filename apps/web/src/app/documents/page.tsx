"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  FolderOpen,
  Plus,
  Search,
  FileText,
  Loader2,
  Trash2,
  CheckCircle2,
  Clock,
  Sparkles,
  FolderPlus,
} from "lucide-react";

interface Collection {
  id: string;
  title: string;
  description?: string;
  crossAnalysisStatus?: string | null;
  documentCount: number;
  analyzedCount: number;
  processingCount: number;
  createdAt: string;
  updatedAt: string;
}

function SkeletonCard() {
  return (
    <Card className="animate-pulse">
      <CardHeader className="space-y-3">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-lg bg-muted" />
          <div className="flex-1 space-y-2">
            <div className="h-5 w-3/5 rounded bg-muted" />
            <div className="h-4 w-4/5 rounded bg-muted" />
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          <div className="h-4 w-20 rounded bg-muted" />
          <div className="h-4 w-16 rounded bg-muted" />
          <div className="ml-auto h-4 w-24 rounded bg-muted" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function DocumentsPage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", description: "" });
  const [deletingCol, setDeletingCol] = useState<Collection | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadCollections = useCallback(async () => {
    try {
      const res = await api.get<{ data: Collection[] }>("/documents/collections");
      setCollections(res.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  async function handleCreate() {
    if (!form.title.trim()) return;
    setCreating(true);
    try {
      const res = await api.post<{ data: Collection }>("/documents/collections", {
        title: form.title.trim(),
        description: form.description.trim() || undefined,
      });
      setCollections((prev) => [{ ...res.data, documentCount: 0, analyzedCount: 0, processingCount: 0 }, ...prev]);
      setShowCreate(false);
      setForm({ title: "", description: "" });
      toast.success("Pasta criada com sucesso");
    } catch {
      toast.error("Erro ao criar pasta");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete() {
    if (!deletingCol) return;
    setDeleting(true);
    try {
      await api.delete(`/documents/collections/${deletingCol.id}`);
      setCollections((prev) => prev.filter((c) => c.id !== deletingCol.id));
      setDeletingCol(null);
      toast.success("Pasta excluída com sucesso");
    } catch {
      toast.error("Erro ao excluir pasta");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = collections.filter((c) =>
    c.title.toLowerCase().includes(search.toLowerCase()) ||
    c.description?.toLowerCase().includes(search.toLowerCase())
  );

  const totalDocs = collections.reduce((s, c) => s + c.documentCount, 0);
  const totalAnalyzed = collections.reduce((s, c) => s + c.analyzedCount, 0);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Documentos</h1>
            <p className="text-muted-foreground">
              Organize seus documentos em pastas e obtenha análises cruzadas com IA
            </p>
          </div>
          <Button onClick={() => setShowCreate(true)}>
            <FolderPlus className="mr-2 h-4 w-4" />
            Nova Pasta
          </Button>
        </div>

        {!loading && collections.length > 0 && (
          <>
            <div className="grid gap-4 md:grid-cols-3">
              <Card>
                <CardContent className="pt-6">
                  <div className="text-2xl font-bold">{collections.length}</div>
                  <p className="text-xs text-muted-foreground">Pastas</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <div className="text-2xl font-bold text-blue-600">{totalDocs}</div>
                  <p className="text-xs text-muted-foreground">Documentos</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <div className="text-2xl font-bold text-emerald-600">{totalAnalyzed}</div>
                  <p className="text-xs text-muted-foreground">Analisados</p>
                </CardContent>
              </Card>
            </div>

            <div className="relative max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar pastas..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
          </>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-16">
            <FolderOpen className="mb-4 h-16 w-16 text-muted-foreground/30" />
            <h3 className="text-lg font-semibold">
              {search ? "Nenhum resultado" : "Nenhuma pasta de documentos"}
            </h3>
            <p className="mb-6 max-w-lg text-center text-sm text-muted-foreground">
              {search
                ? "Tente buscar com outros termos."
                : "Crie uma pasta para organizar seus documentos. Faça upload de PDFs, planilhas, relatórios e obtenha análises individuais e cruzadas com IA."}
            </p>
            {!search && (
              <Button onClick={() => setShowCreate(true)}>
                <FolderPlus className="mr-2 h-4 w-4" />
                Criar Pasta
              </Button>
            )}
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((col) => (
              <Card key={col.id} className="group relative cursor-pointer transition-shadow hover:shadow-md">
                <Link href={`/documents/${col.id}`} className="absolute inset-0 z-0" />
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                      <FolderOpen className="h-5 w-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base truncate">{col.title}</CardTitle>
                        <div className="flex items-center gap-1 shrink-0">
                          {col.crossAnalysisStatus === "completed" && (
                            <Badge className="bg-violet-100 text-violet-700 border-violet-200 text-[10px]">
                              <Sparkles className="mr-1 h-3 w-3" />Análise
                            </Badge>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            className="relative z-10 h-7 w-7 text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-colors"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setDeletingCol(col);
                            }}
                            title="Excluir pasta"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                      {col.description && (
                        <p className="text-sm text-muted-foreground line-clamp-2 mt-1">
                          {col.description}
                        </p>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <FileText className="h-3 w-3" /> {col.documentCount} docs
                    </span>
                    {col.analyzedCount > 0 && (
                      <span className="flex items-center gap-1 text-emerald-600">
                        <CheckCircle2 className="h-3 w-3" /> {col.analyzedCount} analisados
                      </span>
                    )}
                    {col.processingCount > 0 && (
                      <span className="flex items-center gap-1 text-amber-600">
                        <Clock className="h-3 w-3" /> {col.processingCount} processando
                      </span>
                    )}
                    <span className="ml-auto">{formatDate(col.updatedAt)}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Create Dialog */}
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Nova Pasta de Documentos</DialogTitle>
              <DialogDescription>
                Crie uma pasta para agrupar documentos relacionados e obter uma análise cruzada.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="col-title">Nome da pasta</Label>
                <Input
                  id="col-title"
                  placeholder="Ex: Pesquisa Satisfação Q1 2026"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && handleCreate()}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="col-desc">Descrição (opcional)</Label>
                <Textarea
                  id="col-desc"
                  placeholder="Descreva o objetivo desta pasta de documentos..."
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowCreate(false)} disabled={creating}>
                Cancelar
              </Button>
              <Button onClick={handleCreate} disabled={creating || !form.title.trim()}>
                {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FolderPlus className="mr-2 h-4 w-4" />}
                Criar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Dialog */}
        <Dialog open={!!deletingCol} onOpenChange={(open) => !open && setDeletingCol(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Pasta</DialogTitle>
              <DialogDescription>
                Tem certeza que deseja excluir &ldquo;{deletingCol?.title}&rdquo;? Todos os {deletingCol?.documentCount || 0} documentos e suas análises serão removidos permanentemente.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeletingCol(null)} disabled={deleting}>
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
