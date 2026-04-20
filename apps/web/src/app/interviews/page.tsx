"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/utils";
import { INTERVIEW_STATUS_LABELS } from "@kit-pulse/shared";
import {
  Video,
  Play,
  Clock,
  CheckCircle2,
  Lightbulb,
  Loader2,
  XCircle,
  Pencil,
  Trash2,
} from "lucide-react";

interface Interview {
  id: string;
  participantName: string;
  status: string;
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  duration?: number;
  study: { id: string; title: string };
  transcript?: { id: string } | null;
  _count: { insights: number };
}

const statusConfig: Record<string, { icon: React.ReactNode; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  SCHEDULED: { icon: <Clock className="h-4 w-4" />, variant: "secondary" },
  IN_PROGRESS: { icon: <Play className="h-4 w-4" />, variant: "default" },
  COMPLETED: { icon: <CheckCircle2 className="h-4 w-4" />, variant: "outline" },
  CANCELLED: { icon: <XCircle className="h-4 w-4" />, variant: "destructive" },
  FAILED: { icon: <XCircle className="h-4 w-4" />, variant: "destructive" },
};

export default function InterviewsPage() {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingInterview, setEditingInterview] = useState<Interview | null>(null);
  const [deletingInterview, setDeletingInterview] = useState<Interview | null>(null);
  const [editForm, setEditForm] = useState({ participantName: "" });
  const [saving, setSaving] = useState(false);

  const fetchInterviews = useCallback(() => {
    api
      .get<{ data: Interview[] }>("/interviews")
      .then((res) => setInterviews(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchInterviews();
  }, [fetchInterviews]);

  function openEdit(interview: Interview) {
    setEditForm({ participantName: interview.participantName });
    setEditingInterview(interview);
  }

  async function handleSaveEdit() {
    if (!editingInterview) return;
    setSaving(true);
    try {
      await api.put(`/interviews/${editingInterview.id}`, {
        participantName: editForm.participantName,
      });
      setEditingInterview(null);
      fetchInterviews();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deletingInterview) return;
    setSaving(true);
    try {
      await api.delete(`/interviews/${deletingInterview.id}`);
      setDeletingInterview(null);
      fetchInterviews();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  const completed = interviews.filter((i) => i.status === "COMPLETED");
  const inProgress = interviews.filter((i) => i.status === "IN_PROGRESS");
  const scheduled = interviews.filter((i) => i.status === "SCHEDULED");
  const totalInsights = interviews.reduce((sum, i) => sum + i._count.insights, 0);

  return (
    <AppLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Entrevistas</h1>
          <p className="text-muted-foreground">
            Todas as entrevistas de todas as pesquisas
          </p>
        </div>

        {/* Stats */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">{interviews.length}</div>
              <p className="text-xs text-muted-foreground">Total</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-green-600">{completed.length}</div>
              <p className="text-xs text-muted-foreground">Concluídas</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-blue-600">{inProgress.length + scheduled.length}</div>
              <p className="text-xs text-muted-foreground">Em andamento / Agendadas</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-amber-600">{totalInsights}</div>
              <p className="text-xs text-muted-foreground">Insights gerados</p>
            </CardContent>
          </Card>
        </div>

        {loading ? (
          <>
            <div className="grid gap-4 md:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Card key={i} className="animate-pulse">
                  <CardContent className="pt-6 space-y-2">
                    <div className="h-8 w-12 rounded bg-muted" />
                    <div className="h-3 w-24 rounded bg-muted" />
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Card key={i} className="animate-pulse">
                  <CardContent className="flex items-center gap-4 p-4">
                    <div className="h-10 w-10 rounded-full bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-2/5 rounded bg-muted" />
                      <div className="h-3 w-1/3 rounded bg-muted" />
                    </div>
                    <div className="hidden sm:flex items-center gap-3">
                      <div className="h-4 w-16 rounded bg-muted" />
                      <div className="h-4 w-24 rounded bg-muted" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        ) : interviews.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-16">
            <Video className="mb-4 h-12 w-12 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold">Nenhuma entrevista ainda</h3>
            <p className="mt-1 max-w-sm text-center text-sm text-muted-foreground">
              Crie uma pesquisa e agende entrevistas para começar.
            </p>
            <Link href="/studies">
              <Button className="mt-4" size="sm">
                Ir para Pesquisas
              </Button>
            </Link>
          </Card>
        ) : (
          <div className="space-y-2">
            {interviews.map((interview) => {
              const config = statusConfig[interview.status] || statusConfig.SCHEDULED;
              return (
                <Card key={interview.id} className="transition-shadow hover:shadow-md">
                  <CardContent className="flex items-center gap-4 p-4">
                    <Link href={`/interviews/${interview.id}`} className="flex flex-1 items-center gap-4 min-w-0 cursor-pointer">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted">
                        {config.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="font-medium truncate">{interview.participantName}</p>
                          <Badge variant={config.variant} className="shrink-0">
                            {INTERVIEW_STATUS_LABELS[interview.status] || interview.status}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground truncate">
                          Pesquisa: {interview.study.title}
                        </p>
                      </div>
                      <div className="hidden sm:flex items-center gap-4 shrink-0 text-sm text-muted-foreground">
                        {interview._count.insights > 0 && (
                          <span className="flex items-center gap-1">
                            <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                            {interview._count.insights}
                          </span>
                        )}
                        {interview.transcript && (
                          <Badge variant="outline" className="text-xs">
                            Transcrito
                          </Badge>
                        )}
                        <span className="text-xs">
                          {interview.endedAt
                            ? formatDateTime(interview.endedAt)
                            : interview.startedAt
                              ? formatDateTime(interview.startedAt)
                              : interview.scheduledAt
                                ? formatDateTime(interview.scheduledAt)
                                : "Sem data"}
                        </span>
                      </div>
                    </Link>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => openEdit(interview)}
                        title="Editar"
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeletingInterview(interview)}
                        title="Excluir"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        {/* Edit Dialog */}
        <Dialog open={!!editingInterview} onOpenChange={(open) => !open && setEditingInterview(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Entrevista</DialogTitle>
              <DialogDescription>
                Altere o nome do participante desta entrevista.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="participantName">Nome do participante</Label>
                <Input
                  id="participantName"
                  value={editForm.participantName}
                  onChange={(e) => setEditForm({ participantName: e.target.value })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditingInterview(null)} disabled={saving}>
                Cancelar
              </Button>
              <Button onClick={handleSaveEdit} disabled={saving || !editForm.participantName.trim()}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Salvar
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Confirmation Dialog */}
        <Dialog open={!!deletingInterview} onOpenChange={(open) => !open && setDeletingInterview(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Entrevista</DialogTitle>
              <DialogDescription>
                Tem certeza? Os insights relacionados também serão excluídos.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeletingInterview(null)} disabled={saving}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleDelete} disabled={saving}>
                {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Excluir
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
