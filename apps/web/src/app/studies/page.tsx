"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { STUDY_STATUS_LABELS } from "@kit-pulse/shared";
import { Plus, FlaskConical, Video, Lightbulb, Search, Trash2, Loader2 } from "lucide-react";
import { Input } from "@/components/ui/input";

interface Study {
  id: string;
  title: string;
  status: string;
  description?: string;
  updatedAt: string;
  _count: { interviews: number; insights: number };
}

function SkeletonCard() {
  return (
    <Card className="animate-pulse">
      <CardHeader className="space-y-3">
        <div className="flex items-start justify-between">
          <div className="h-5 w-3/5 rounded bg-muted" />
          <div className="h-5 w-16 rounded-full bg-muted" />
        </div>
        <div className="space-y-2">
          <div className="h-4 w-full rounded bg-muted" />
          <div className="h-4 w-4/5 rounded bg-muted" />
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-4">
          <div className="h-4 w-12 rounded bg-muted" />
          <div className="h-4 w-12 rounded bg-muted" />
          <div className="ml-auto h-4 w-20 rounded bg-muted" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function StudiesPage() {
  const [studies, setStudies] = useState<Study[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [deletingStudy, setDeletingStudy] = useState<Study | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    api
      .get<{ data: Study[] }>("/studies")
      .then((res) => setStudies(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  async function handleDelete() {
    if (!deletingStudy) return;
    setDeleting(true);
    try {
      await api.delete(`/studies/${deletingStudy.id}`);
      setStudies((prev) => prev.filter((s) => s.id !== deletingStudy.id));
      setDeletingStudy(null);
      toast.success("Pesquisa excluída com sucesso");
    } catch {
      toast.error("Erro ao excluir pesquisa");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = studies.filter((s) =>
    s.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Pesquisas</h1>
            <p className="text-muted-foreground">
              Gerencie suas pesquisas qualitativas.
            </p>
          </div>
          <Link href="/studies/new">
            <Button>
              <Plus className="mr-2 h-4 w-4" />
              Nova Pesquisa
            </Button>
          </Link>
        </div>

        <div className="relative max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar pesquisas..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-12">
            <FlaskConical className="mb-4 h-12 w-12 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold">
              {search ? "Nenhum resultado" : "Nenhuma pesquisa ainda"}
            </h3>
            <p className="mb-4 text-sm text-muted-foreground">
              {search
                ? "Tente buscar com outros termos."
                : "Crie sua primeira pesquisa para começar."}
            </p>
            {!search && (
              <Link href="/studies/new">
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  Criar Pesquisa
                </Button>
              </Link>
            )}
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((study) => (
              <Card key={study.id} className="group relative cursor-pointer transition-shadow hover:shadow-md">
                <Link href={`/studies/${study.id}`} className="absolute inset-0 z-0" />
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-base">{study.title}</CardTitle>
                    <div className="flex items-center gap-1.5">
                      <Badge variant="secondary">
                        {STUDY_STATUS_LABELS[study.status] || study.status}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="relative z-10 h-7 w-7 text-muted-foreground/50 hover:text-destructive hover:bg-destructive/10 transition-colors"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDeletingStudy(study);
                        }}
                        title="Excluir pesquisa"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  {study.description && (
                    <p className="line-clamp-2 text-sm text-muted-foreground">
                      {study.description}
                    </p>
                  )}
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Video className="h-3 w-3" /> {study._count.interviews}
                    </span>
                    <span className="flex items-center gap-1">
                      <Lightbulb className="h-3 w-3" /> {study._count.insights}
                    </span>
                    <span className="ml-auto">{formatDate(study.updatedAt)}</span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={!!deletingStudy} onOpenChange={(open) => !open && setDeletingStudy(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Pesquisa</DialogTitle>
              <DialogDescription>
                Tem certeza que deseja excluir &ldquo;{deletingStudy?.title}&rdquo;? Todas as entrevistas e insights relacionados também serão removidos. Esta ação não pode ser desfeita.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeletingStudy(null)} disabled={deleting}>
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
