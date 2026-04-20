"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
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
import { formatDate, formatDateTime } from "@/lib/utils";
import { STUDY_STATUS_LABELS, INTERVIEW_STATUS_LABELS } from "@kit-pulse/shared";
import {
  ArrowLeft,
  Video,
  Lightbulb,
  Plus,
  FileText,
  Play,
  Clock,
  CheckCircle2,
  Bot,
  BookOpen,
  BarChart3,
  PencilRuler,
  Pencil,
  Trash2,
  ChevronRight,
  Circle,
  Settings,
  MessageSquare,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

interface Interview {
  id: string;
  participantName: string;
  status: string;
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  duration?: number;
}

interface StudyDetail {
  id: string;
  title: string;
  description?: string;
  objective?: string;
  brief?: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  discussionGuide: { id: string; sections: unknown[] } | null;
  interviews: Interview[];
  _count: { insights: number; stories: number };
  synthesis?: { id: string } | null;
}

const statusIcon: Record<string, React.ReactNode> = {
  SCHEDULED: <Clock className="h-4 w-4 text-blue-500" />,
  IN_PROGRESS: <Play className="h-4 w-4 text-green-500" />,
  COMPLETED: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
};

export default function StudyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [study, setStudy] = useState<StudyDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editForm, setEditForm] = useState({ title: "", description: "", objective: "" });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteInterviewId, setDeleteInterviewId] = useState<string | null>(null);
  const [deletingInterview, setDeletingInterview] = useState(false);

  // Share
  const [shareOpen, setShareOpen] = useState(false);
  const [shareEmail, setShareEmail] = useState("");
  const [shareRole, setShareRole] = useState<"VIEW" | "EDIT">("VIEW");
  const [sharing, setSharing] = useState(false);
  const [members, setMembers] = useState<{ id: string; userId: string; role: string; name: string; email: string }[]>([]);
  const [owner, setOwner] = useState<{ id: string; name: string; email: string } | null>(null);

  const fetchMembers = useCallback(() => {
    if (!id) return;
    api
      .get<{ data: { owner: { id: string; name: string; email: string }; members: any[] } }>(`/studies/${id}/members`)
      .then((res) => {
        setOwner(res.data.owner);
        setMembers(res.data.members);
      })
      .catch(() => {});
  }, [id]);

  async function handleAddMember() {
    if (!id || !shareEmail.trim()) return;
    setSharing(true);
    try {
      await api.post(`/studies/${id}/members`, { email: shareEmail, role: shareRole });
      setShareEmail("");
      fetchMembers();
      toast.success("Membro adicionado!");
    } catch (err: any) {
      toast.error(err?.message || "Erro ao adicionar membro");
    } finally {
      setSharing(false);
    }
  }

  async function handleRemoveMember(memberId: string) {
    if (!id) return;
    try {
      await api.delete(`/studies/${id}/members/${memberId}`);
      fetchMembers();
      toast.success("Membro removido");
    } catch {
      toast.error("Erro ao remover membro");
    }
  }

  const fetchStudy = useCallback(() => {
    if (!id) return;
    api
      .get<{ data: StudyDetail }>(`/studies/${id}`)
      .then((res) => setStudy(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    fetchStudy();
  }, [fetchStudy]);

  function openEditDialog() {
    if (!study) return;
    setEditForm({
      title: study.title,
      description: study.description || "",
      objective: study.objective || "",
    });
    setEditOpen(true);
  }

  async function handleSave() {
    if (!id) return;
    setSaving(true);
    try {
      await api.put(`/studies/${id}`, editForm);
      setEditOpen(false);
      fetchStudy();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!id) return;
    setDeleting(true);
    try {
      await api.delete(`/studies/${id}`);
      router.push("/studies");
    } catch (err) {
      console.error(err);
      setDeleting(false);
    }
  }

  async function handleDeleteInterview() {
    if (!deleteInterviewId) return;
    setDeletingInterview(true);
    try {
      await api.delete(`/interviews/${deleteInterviewId}`);
      setDeleteInterviewId(null);
      fetchStudy();
    } catch (err) {
      console.error(err);
    } finally {
      setDeletingInterview(false);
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

  if (!study) {
    return (
      <AppLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Pesquisa não encontrada.</p>
          <Link href="/studies">
            <Button variant="link" className="mt-2">Voltar às pesquisas</Button>
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <Link href="/studies">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-3xl font-bold tracking-tight">{study.title}</h1>
                <Badge variant="secondary">
                  {STUDY_STATUS_LABELS[study.status] || study.status}
                </Badge>
              </div>
              {study.description && (
                <p className="mt-1 text-muted-foreground">{study.description}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => { setShareOpen(true); fetchMembers(); }}
            >
              <Users className="mr-2 h-4 w-4" />
              Compartilhar
            </Button>
            <Button variant="outline" size="sm" onClick={openEditDialog}>
              <Pencil className="mr-2 h-4 w-4" />
              Editar
            </Button>
            <Button variant="destructive" size="sm" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="mr-2 h-4 w-4" />
              Excluir
            </Button>
          </div>
        </div>

        {study.objective && (
          <p className="text-sm text-muted-foreground -mt-2">{study.objective}</p>
        )}

        {/* Fluxo de Pesquisa */}
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Fluxo de Pesquisa</h2>
          <div className="space-y-0">
            {(() => {
              const completedInterviews = study.interviews.filter((i) => i.status === "COMPLETED").length;
              const hasGuide = !!study.discussionGuide;
              const hasInterviews = study.interviews.length > 0;
              const hasInsights = study._count.insights > 0;
              const hasSynthesis = !!study.synthesis;
              const hasStories = (study._count as any).stories > 0;
              const steps = [
                {
                  num: 1,
                  title: "Configurar Pesquisa",
                  description: "Defina objetivos, público-alvo e metodologia",
                  status: study.objective ? "completed" : "current" as string,
                  detail: study.objective ? "Objetivo definido" : "Configure a pesquisa",
                  href: `/studies/${study.id}/design`,
                  icon: Settings,
                  action: "Abrir Design",
                },
                {
                  num: 2,
                  title: "Guia de Discussão",
                  description: "Perguntas e tópicos para as entrevistas",
                  status: hasGuide ? "completed" : study.objective ? "current" : "pending",
                  detail: hasGuide
                    ? `${(study.discussionGuide!.sections as any[]).length} seções configuradas`
                    : "Crie ou gere com IA",
                  href: `/studies/${study.id}/guide`,
                  icon: FileText,
                  action: hasGuide ? "Editar Guia" : "Criar Guia",
                },
                {
                  num: 3,
                  title: "Entrevistas",
                  description: "Entreviste participantes com IA moderadora",
                  status: completedInterviews > 0 ? "completed" : hasInterviews ? "current" : hasGuide ? "current" : "pending",
                  detail: hasInterviews
                    ? `${completedInterviews} de ${study.interviews.length} concluídas`
                    : "Nenhuma entrevista agendada",
                  href: `/studies/${study.id}/interviews/new`,
                  icon: MessageSquare,
                  action: "Nova Entrevista",
                },
                {
                  num: 4,
                  title: "Insights",
                  description: "Descubra padrões e temas nos dados",
                  status: hasInsights ? "completed" : completedInterviews > 0 ? "current" : "pending",
                  detail: hasInsights
                    ? `${study._count.insights} insights extraídos`
                    : "Gerados automaticamente após entrevistas",
                  href: `/studies/${study.id}/insights`,
                  icon: Lightbulb,
                  action: "Ver Insights",
                },
                {
                  num: 5,
                  title: "Síntese & Stories",
                  description: "Gere relatórios e narrativas visuais",
                  status: hasSynthesis || hasStories ? "completed" : hasInsights ? "current" : "pending",
                  detail: hasSynthesis
                    ? "Síntese gerada"
                    : hasStories
                      ? "Stories criadas"
                      : "Gere a síntese consolidada",
                  href: `/studies/${study.id}/synthesis`,
                  icon: BarChart3,
                  action: "Ver Síntese",
                },
              ];

              return steps.map((step, idx) => (
                <div key={step.num} className="flex gap-4">
                  <div className="flex flex-col items-center">
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${
                        step.status === "completed"
                          ? "border-emerald-500 bg-emerald-500 text-white"
                          : step.status === "current"
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-muted-foreground/30 bg-muted text-muted-foreground"
                      }`}
                    >
                      {step.status === "completed" ? (
                        <CheckCircle2 className="h-5 w-5" />
                      ) : (
                        step.num
                      )}
                    </div>
                    {idx < steps.length - 1 && (
                      <div
                        className={`w-0.5 flex-1 min-h-[16px] ${
                          step.status === "completed"
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/20"
                        }`}
                      />
                    )}
                  </div>
                  <Link href={step.href} className="flex-1 pb-4">
                    <Card
                      className={`transition-all hover:shadow-md cursor-pointer ${
                        step.status === "current" ? "border-primary/40 shadow-sm" : ""
                      }`}
                    >
                      <CardContent className="flex items-center gap-4 p-4">
                        <step.icon
                          className={`h-5 w-5 shrink-0 ${
                            step.status === "completed"
                              ? "text-emerald-500"
                              : step.status === "current"
                                ? "text-primary"
                                : "text-muted-foreground/50"
                          }`}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="font-medium text-sm">{step.title}</p>
                            {step.status === "completed" && (
                              <Badge variant="secondary" className="bg-emerald-100 text-emerald-700 text-[10px] px-1.5 py-0">
                                Concluído
                              </Badge>
                            )}
                            {step.status === "current" && (
                              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                                Em andamento
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {step.detail}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          variant={step.status === "current" ? "default" : "outline"}
                          className="shrink-0 text-xs"
                          tabIndex={-1}
                        >
                          {step.action}
                          <ChevronRight className="ml-1 h-3 w-3" />
                        </Button>
                      </CardContent>
                    </Card>
                  </Link>
                </div>
              ));
            })()}
          </div>
        </div>

        {/* Ferramentas */}
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Ferramentas</h2>
          <div className="grid gap-3 md:grid-cols-3">
            <Link href={`/studies/${study.id}/agent`}>
              <Card className="cursor-pointer transition-all hover:shadow-md h-full">
                <CardContent className="flex items-center gap-3 p-4">
                  <Bot className="h-5 w-5 text-primary shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Assistente IA</p>
                    <p className="text-xs text-muted-foreground">Pergunte sobre os dados</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
            <Link href={`/studies/${study.id}/stories`}>
              <Card className="cursor-pointer transition-all hover:shadow-md h-full">
                <CardContent className="flex items-center gap-3 p-4">
                  <BookOpen className="h-5 w-5 text-primary shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Stories</p>
                    <p className="text-xs text-muted-foreground">Narrativas visuais</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
            <Link href={`/studies/${study.id}/forms`}>
              <Card className="cursor-pointer transition-all hover:shadow-md h-full">
                <CardContent className="flex items-center gap-3 p-4">
                  <FileText className="h-5 w-5 text-primary shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Formulários</p>
                    <p className="text-xs text-muted-foreground">Coletar dados com formulários</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
            <Link href={`/studies/${study.id}/design`}>
              <Card className="cursor-pointer transition-all hover:shadow-md h-full">
                <CardContent className="flex items-center gap-3 p-4">
                  <PencilRuler className="h-5 w-5 text-primary shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Design da Pesquisa</p>
                    <p className="text-xs text-muted-foreground">Refinar com IA</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          </div>
        </div>

        <Separator />

        {/* Lista de Entrevistas */}
        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Entrevistas ({study.interviews.length})</h2>
            <Link href={`/studies/${study.id}/interviews/new`}>
              <Button size="sm">
                <Plus className="mr-2 h-4 w-4" />
                Nova Entrevista
              </Button>
            </Link>
          </div>

          {study.interviews.length === 0 ? (
            <Card className="flex flex-col items-center justify-center py-8">
              <MessageSquare className="mb-3 h-10 w-10 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                Nenhuma entrevista agendada ainda.
              </p>
              <Link href={`/studies/${study.id}/interviews/new`}>
                <Button size="sm" className="mt-3">
                  <Plus className="mr-2 h-4 w-4" />
                  Agendar Entrevista
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="space-y-2">
              {study.interviews.map((interview) => (
                <div key={interview.id} className="group">
                  <Card className="cursor-pointer transition-shadow hover:shadow-md">
                    <CardContent className="flex items-center gap-4 p-4">
                      <Link href={`/interviews/${interview.id}`} className="flex flex-1 items-center gap-4 min-w-0">
                        {statusIcon[interview.status] || (
                          <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{interview.participantName}</p>
                          <p className="text-xs text-muted-foreground truncate">
                            {interview.scheduledAt
                              ? formatDateTime(interview.scheduledAt)
                              : "Sem data agendada"}
                          </p>
                        </div>
                        <Badge variant="outline" className="shrink-0">
                          {INTERVIEW_STATUS_LABELS[interview.status] || interview.status}
                        </Badge>
                      </Link>
                      <button
                        onClick={() => setDeleteInterviewId(interview.id)}
                        className="shrink-0 rounded-md p-1.5 text-muted-foreground/50 hover:bg-destructive/10 hover:text-destructive transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </CardContent>
                  </Card>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Modal de edição */}
        <Dialog open={editOpen} onOpenChange={setEditOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Pesquisa</DialogTitle>
              <DialogDescription>
                Altere as informações da pesquisa abaixo.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label htmlFor="edit-title">Título</Label>
                <Input
                  id="edit-title"
                  value={editForm.title}
                  onChange={(e) => setEditForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description">Descrição</Label>
                <Textarea
                  id="edit-description"
                  rows={3}
                  value={editForm.description}
                  onChange={(e) => setEditForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-objective">Objetivo</Label>
                <Textarea
                  id="edit-objective"
                  rows={3}
                  value={editForm.objective}
                  onChange={(e) => setEditForm((f) => ({ ...f, objective: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditOpen(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button onClick={handleSave} disabled={saving}>
                {saving ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal de confirmação de exclusão do estudo */}
        <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Pesquisa</DialogTitle>
              <DialogDescription>
                Tem certeza? Esta ação não pode ser desfeita.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteOpen(false)} disabled={deleting}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                {deleting ? "Excluindo..." : "Excluir"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal de confirmação de exclusão de entrevista */}
        <Dialog open={!!deleteInterviewId} onOpenChange={(open) => { if (!open) setDeleteInterviewId(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Entrevista</DialogTitle>
              <DialogDescription>
                Tem certeza que deseja excluir esta entrevista? Todos os dados, transcrições e insights associados serão removidos permanentemente.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteInterviewId(null)} disabled={deletingInterview}>
                Cancelar
              </Button>
              <Button variant="destructive" onClick={handleDeleteInterview} disabled={deletingInterview}>
                {deletingInterview ? "Excluindo..." : "Excluir Entrevista"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Modal de compartilhamento */}
        <Dialog open={shareOpen} onOpenChange={setShareOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Compartilhar Pesquisa</DialogTitle>
              <DialogDescription>
                Adicione pessoas para colaborar nesta pesquisa.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="flex gap-2">
                <Input
                  placeholder="E-mail do usuário"
                  value={shareEmail}
                  onChange={(e) => setShareEmail(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") handleAddMember(); }}
                  className="flex-1"
                />
                <select
                  value={shareRole}
                  onChange={(e) => setShareRole(e.target.value as "VIEW" | "EDIT")}
                  className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="VIEW">Visualizar</option>
                  <option value="EDIT">Editar</option>
                </select>
                <Button onClick={handleAddMember} disabled={sharing || !shareEmail.trim()}>
                  {sharing ? "..." : "Adicionar"}
                </Button>
              </div>

              <Separator />

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase">Membros</p>

                {owner && (
                  <div className="flex items-center justify-between py-2">
                    <div>
                      <p className="text-sm font-medium">{owner.name}</p>
                      <p className="text-xs text-muted-foreground">{owner.email}</p>
                    </div>
                    <Badge variant="secondary">Dono</Badge>
                  </div>
                )}

                {members.length === 0 && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nenhum membro adicionado.
                  </p>
                )}

                {members.map((m) => (
                  <div key={m.id} className="flex items-center justify-between py-2">
                    <div>
                      <p className="text-sm font-medium">{m.name}</p>
                      <p className="text-xs text-muted-foreground">{m.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">
                        {m.role === "EDIT" ? "Editar" : "Visualizar"}
                      </Badge>
                      <button
                        onClick={() => handleRemoveMember(m.id)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive transition-colors"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
