"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { ArrowLeft, Plus, FileText, Trash2 } from "lucide-react";

interface FormItem {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  token: string;
  createdAt: string;
  _count: { questions: number; responses: number };
}

const statusLabels: Record<string, string> = {
  DRAFT: "Rascunho",
  PUBLISHED: "Publicado",
  CLOSED: "Encerrado",
};

const statusColors: Record<string, string> = {
  DRAFT: "bg-amber-100 text-amber-800",
  PUBLISHED: "bg-emerald-100 text-emerald-800",
  CLOSED: "bg-zinc-100 text-zinc-600",
};

export default function StudyFormsPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [forms, setForms] = useState<FormItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchForms = useCallback(() => {
    if (!studyId) return;
    api
      .get<{ data: FormItem[] }>(`/forms/study/${studyId}`)
      .then((res) => setForms(res.data))
      .catch(() => toast.error("Erro ao carregar formulários"))
      .finally(() => setLoading(false));
  }, [studyId]);

  useEffect(() => {
    fetchForms();
  }, [fetchForms]);

  async function handleCreate() {
    if (!studyId || !newTitle.trim()) return;
    setCreating(true);
    try {
      await api.post("/forms", {
        studyId,
        title: newTitle,
        description: newDesc || undefined,
      });
      setCreateOpen(false);
      setNewTitle("");
      setNewDesc("");
      fetchForms();
      toast.success("Formulário criado!");
    } catch {
      toast.error("Erro ao criar formulário");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await api.delete(`/forms/${deleteId}`);
      setDeleteId(null);
      fetchForms();
      toast.success("Formulário excluído");
    } catch {
      toast.error("Erro ao excluir formulário");
    } finally {
      setDeleting(false);
    }
  }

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
            <h1 className="text-2xl font-bold">Formulários</h1>
          </div>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Novo Formulário
          </Button>
        </div>

        {forms.length === 0 ? (
          <Card className="py-12 text-center">
            <FileText className="mx-auto mb-4 h-12 w-12 text-muted-foreground/50" />
            <p className="text-muted-foreground mb-4">Nenhum formulário criado ainda.</p>
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Criar Formulário
            </Button>
          </Card>
        ) : (
          <div className="space-y-2">
            {forms.map((form) => (
              <Card key={form.id} className="transition-shadow hover:shadow-md">
                <CardContent className="flex items-center gap-4 p-4">
                  <Link
                    href={`/studies/${studyId}/forms/${form.id}`}
                    className="flex flex-1 items-center gap-4 min-w-0"
                  >
                    <FileText className="h-5 w-5 text-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{form.title}</p>
                      {form.description && (
                        <p className="text-xs text-muted-foreground truncate">{form.description}</p>
                      )}
                      <div className="flex gap-2 mt-1">
                        <Badge className={statusColors[form.status]} variant="secondary">
                          {statusLabels[form.status] || form.status}
                        </Badge>
                        <span className="text-xs text-muted-foreground">
                          {form._count.questions} perguntas · {form._count.responses} respostas
                        </span>
                      </div>
                    </div>
                  </Link>
                  <button
                    onClick={() => setDeleteId(form.id)}
                    className="shrink-0 rounded-md p-1.5 text-muted-foreground/50 hover:bg-destructive/10 hover:text-destructive transition-colors"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Create dialog */}
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Novo Formulário</DialogTitle>
              <DialogDescription>Crie um formulário para coletar dados dos participantes.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Título</Label>
                <Input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex: Pesquisa de Satisfação"
                />
              </div>
              <div className="space-y-2">
                <Label>Descrição (opcional)</Label>
                <Textarea
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  rows={3}
                  placeholder="Descreva o objetivo do formulário..."
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancelar</Button>
              <Button onClick={handleCreate} disabled={creating || !newTitle.trim()}>
                {creating ? "Criando..." : "Criar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete dialog */}
        <Dialog open={!!deleteId} onOpenChange={(open) => { if (!open) setDeleteId(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Formulário</DialogTitle>
              <DialogDescription>
                Tem certeza? Todas as perguntas e respostas serão perdidas.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteId(null)} disabled={deleting}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                {deleting ? "Excluindo..." : "Excluir"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
