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
  UserSearch,
  Plus,
  Search,
  Loader2,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Target,
} from "lucide-react";

interface RecruitmentSearch {
  id: string;
  title: string;
  profileDescription: string;
  status: string;
  results: any;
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

export default function RecruitmentPage() {
  const [searches, setSearches] = useState<RecruitmentSearch[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", profileDescription: "" });
  const [deletingItem, setDeletingItem] = useState<RecruitmentSearch | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchSearches = useCallback(async () => {
    try {
      const res = await api.get<{ success: boolean; data: RecruitmentSearch[] }>("/recruitment");
      setSearches(res.data);
    } catch {
      toast.error("Erro ao carregar buscas");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSearches();
  }, [fetchSearches]);

  useEffect(() => {
    const hasProcessing = searches.some((s) => s.status === "processing");
    if (!hasProcessing) return;

    const interval = setInterval(async () => {
      try {
        const res = await api.get<{ success: boolean; data: RecruitmentSearch[] }>("/recruitment");
        const prev = searches;
        setSearches(res.data);

        for (const item of res.data) {
          const old = prev.find((p) => p.id === item.id);
          if (old?.status === "processing" && item.status === "completed") {
            toast.success(`Busca "${item.title}" concluída!`);
          }
          if (old?.status === "processing" && item.status === "failed") {
            toast.error(`Busca "${item.title}" falhou.`);
          }
        }
      } catch {}
    }, 5000);

    return () => clearInterval(interval);
  }, [searches]);

  async function handleCreate() {
    if (!form.title.trim() || !form.profileDescription.trim()) return;
    setCreating(true);
    try {
      await api.post("/recruitment", form);
      toast.success("Busca iniciada! A IA está processando...");
      setShowCreate(false);
      setForm({ title: "", profileDescription: "" });
      fetchSearches();
    } catch {
      toast.error("Erro ao criar busca");
    } finally {
      setCreating(false);
    }
  }

  async function handleDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await api.delete(`/recruitment/${deletingItem.id}`);
      toast.success("Busca removida");
      setDeletingItem(null);
      fetchSearches();
    } catch {
      toast.error("Erro ao deletar busca");
    } finally {
      setDeleting(false);
    }
  }

  const filtered = searches.filter(
    (s) =>
      s.title.toLowerCase().includes(search.toLowerCase()) ||
      s.profileDescription.toLowerCase().includes(search.toLowerCase())
  );

  const statusBadge = (status: string) => {
    switch (status) {
      case "completed":
        return (
          <Badge variant="default" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Concluída
          </Badge>
        );
      case "processing":
        return (
          <Badge variant="secondary" className="bg-blue-500/10 text-blue-600 border-blue-500/20">
            <Loader2 className="mr-1 h-3 w-3 animate-spin" />
            Processando
          </Badge>
        );
      case "failed":
        return (
          <Badge variant="destructive" className="bg-red-500/10 text-red-600 border-red-500/20">
            <AlertCircle className="mr-1 h-3 w-3" />
            Erro
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <AppLayout>
      <div className="space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Recrutamento</h1>
            <p className="text-muted-foreground mt-1">
              Encontre participantes ideais para suas pesquisas com IA
            </p>
          </div>
          <Button onClick={() => setShowCreate(true)} className="gap-2">
            <Plus className="h-4 w-4" />
            Nova Busca
          </Button>
        </div>

        {searches.length > 0 && (
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Filtrar buscas..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 max-w-sm"
            />
          </div>
        )}

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <div className="rounded-full bg-primary/10 p-4 mb-4">
                <UserSearch className="h-8 w-8 text-primary" />
              </div>
              <h3 className="font-semibold text-lg mb-2">
                {searches.length === 0 ? "Nenhuma busca ainda" : "Nenhum resultado"}
              </h3>
              <p className="text-muted-foreground max-w-md mb-6">
                {searches.length === 0
                  ? "Descreva o perfil do participante que procura e a IA vai mapear onde encontrá-los: comunidades, hashtags, páginas e gerar mensagens de abordagem."
                  : "Tente outro termo de busca."}
              </p>
              {searches.length === 0 && (
                <Button onClick={() => setShowCreate(true)} className="gap-2">
                  <Plus className="h-4 w-4" />
                  Criar primeira busca
                </Button>
              )}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((item) => (
              <Card key={item.id} className="group relative transition-shadow hover:shadow-md">
                <button
                  onClick={() => setDeletingItem(item)}
                  className="absolute right-3 top-3 rounded-md p-1.5 text-muted-foreground/50 hover:text-destructive transition-colors"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <Link href={`/recruitment/${item.id}`}>
                  <CardHeader>
                    <div className="flex items-start gap-3 pr-8">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                        <Target className="h-5 w-5 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <CardTitle className="text-base truncate">{item.title}</CardTitle>
                        <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                          {item.profileDescription}
                        </p>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      {statusBadge(item.status)}
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {formatDate(item.createdAt)}
                      </span>
                    </div>
                  </CardContent>
                </Link>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Dialog: Criar busca */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Nova Busca de Recrutamento</DialogTitle>
            <DialogDescription>
              Descreva o perfil do participante ideal. A IA vai buscar na internet e sugerir perfis,
              canais e mensagens de abordagem.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="title">Título da busca</Label>
              <Input
                id="title"
                placeholder="Ex: Mulheres que trabalham home office"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile">Perfil desejado</Label>
              <Textarea
                id="profile"
                placeholder="Descreva em detalhes o perfil que procura. Ex: Mulheres moradoras de São Paulo, que trabalham em regime home office e participam de comunidades online sobre carreira e produtividade..."
                rows={5}
                value={form.profileDescription}
                onChange={(e) => setForm((f) => ({ ...f, profileDescription: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">
                Quanto mais detalhada a descrição, melhores os resultados.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleCreate}
              disabled={creating || !form.title.trim() || !form.profileDescription.trim()}
              className="gap-2"
            >
              {creating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Iniciando...
                </>
              ) : (
                <>
                  <UserSearch className="h-4 w-4" />
                  Iniciar Busca
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Confirmar exclusão */}
      <Dialog open={!!deletingItem} onOpenChange={() => setDeletingItem(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar exclusão</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja apagar a busca &quot;{deletingItem?.title}&quot;? Esta ação não
              pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeletingItem(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting} className="gap-2">
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Apagar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
