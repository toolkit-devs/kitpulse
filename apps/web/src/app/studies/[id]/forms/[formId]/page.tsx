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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { toast } from "sonner";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Pencil,
  Clipboard,
  Sparkles,
  Globe,
  Ban,
} from "lucide-react";

interface FormQuestion {
  id: string;
  type: string;
  label: string;
  required: boolean;
  options?: unknown;
  placeholder?: string | null;
  order: number;
}

interface FormData {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  token: string;
  studyId: string;
  questions: FormQuestion[];
  _count: { responses: number };
}

const QUESTION_TYPES: Record<string, string> = {
  TEXT: "Texto curto",
  TEXTAREA: "Texto longo",
  SINGLE_CHOICE: "Escolha única",
  MULTIPLE_CHOICE: "Múltipla escolha",
  SCALE: "Escala (1-10)",
  NUMBER: "Número",
  EMAIL: "E-mail",
  DATE: "Data",
};

export default function FormBuilderPage() {
  const { id: studyId, formId } = useParams<{ id: string; formId: string }>();
  const [form, setForm] = useState<FormData | null>(null);
  const [loading, setLoading] = useState(true);

  // Add question dialog
  const [addQOpen, setAddQOpen] = useState(false);
  const [newQType, setNewQType] = useState("TEXT");
  const [newQLabel, setNewQLabel] = useState("");
  const [newQRequired, setNewQRequired] = useState(false);
  const [newQOptions, setNewQOptions] = useState("");
  const [addingQ, setAddingQ] = useState(false);

  // Edit question dialog
  const [editQOpen, setEditQOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<FormQuestion | null>(null);
  const [editQType, setEditQType] = useState("TEXT");
  const [editQLabel, setEditQLabel] = useState("");
  const [editQRequired, setEditQRequired] = useState(false);
  const [editQOptions, setEditQOptions] = useState("");
  const [savingQ, setSavingQ] = useState(false);

  // Edit form dialog
  const [editFormOpen, setEditFormOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDesc, setEditDesc] = useState("");

  // AI generate dialog
  const [generateOpen, setGenerateOpen] = useState(false);
  const [generateDescription, setGenerateDescription] = useState("");
  const [generating, setGenerating] = useState(false);

  const fetchForm = useCallback(() => {
    if (!formId) return;
    api
      .get<{ data: FormData }>(`/forms/${formId}`)
      .then((res) => setForm(res.data))
      .catch(() => toast.error("Erro ao carregar formulário"))
      .finally(() => setLoading(false));
  }, [formId]);

  useEffect(() => {
    fetchForm();
  }, [fetchForm]);

  async function handleAddQuestion() {
    if (!form || !newQLabel.trim()) return;
    setAddingQ(true);
    try {
      const opts =
        newQType === "SINGLE_CHOICE" || newQType === "MULTIPLE_CHOICE"
          ? newQOptions.split("\n").map((o) => o.trim()).filter(Boolean)
          : newQType === "SCALE"
            ? { min: 1, max: 10 }
            : undefined;

      await api.post(`/forms/${form.id}/questions`, {
        type: newQType,
        label: newQLabel,
        required: newQRequired,
        options: opts,
      });
      setAddQOpen(false);
      setNewQLabel("");
      setNewQOptions("");
      setNewQRequired(false);
      setNewQType("TEXT");
      fetchForm();
      toast.success("Pergunta adicionada!");
    } catch {
      toast.error("Erro ao adicionar pergunta");
    } finally {
      setAddingQ(false);
    }
  }

  function openEditQuestion(q: FormQuestion) {
    setEditingQuestion(q);
    setEditQType(q.type);
    setEditQLabel(q.label);
    setEditQRequired(q.required);
    if (q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") {
      const opts = Array.isArray(q.options) ? (q.options as string[]).join("\n") : "";
      setEditQOptions(opts);
    } else if (q.type === "SCALE") {
      setEditQOptions("1-10");
    } else {
      setEditQOptions("");
    }
    setEditQOpen(true);
  }

  async function handleUpdateQuestion() {
    if (!form || !editingQuestion || !editQLabel.trim()) return;
    setSavingQ(true);
    try {
      const opts =
        editQType === "SINGLE_CHOICE" || editQType === "MULTIPLE_CHOICE"
          ? editQOptions.split("\n").map((o) => o.trim()).filter(Boolean)
          : editQType === "SCALE"
            ? { min: 1, max: 10 }
            : undefined;

      await api.put(`/forms/${form.id}/questions/${editingQuestion.id}`, {
        type: editQType,
        label: editQLabel,
        required: editQRequired,
        options: opts,
      });
      setEditQOpen(false);
      setEditingQuestion(null);
      fetchForm();
      toast.success("Pergunta atualizada!");
    } catch {
      toast.error("Erro ao atualizar pergunta");
    } finally {
      setSavingQ(false);
    }
  }

  async function handleDeleteQuestion(questionId: string) {
    if (!form) return;
    try {
      await api.delete(`/forms/${form.id}/questions/${questionId}`);
      fetchForm();
      toast.success("Pergunta removida");
    } catch {
      toast.error("Erro ao remover pergunta");
    }
  }

  async function handleChangeStatus(newStatus: string) {
    if (!form) return;
    try {
      await api.put(`/forms/${form.id}`, { status: newStatus });
      fetchForm();
      const labels: Record<string, string> = {
        PUBLISHED: "Formulário publicado!",
        CLOSED: "Formulário encerrado.",
        DRAFT: "Formulário voltou para rascunho.",
      };
      toast.success(labels[newStatus] ?? "Status atualizado");
    } catch {
      toast.error("Erro ao alterar status");
    }
  }

  function copyLink() {
    if (!form) return;
    const url = `${typeof window !== "undefined" ? window.location.origin : ""}/form/${form.token}`;
    navigator.clipboard.writeText(url);
    toast.success("Link copiado!");
  }

  async function handleGenerateQuestions() {
    if (!form || !generateDescription.trim()) return;
    setGenerating(true);
    try {
      await api.post(`/forms/${form.id}/generate-questions`, {
        description: generateDescription,
      });
      setGenerateOpen(false);
      setGenerateDescription("");
      fetchForm();
      toast.success("Perguntas geradas com IA!");
    } catch {
      toast.error("Erro ao gerar perguntas com IA");
    } finally {
      setGenerating(false);
    }
  }

  async function handleEditForm() {
    if (!form) return;
    try {
      await api.put(`/forms/${form.id}`, {
        title: editTitle,
        description: editDesc || undefined,
      });
      setEditFormOpen(false);
      fetchForm();
      toast.success("Formulário atualizado!");
    } catch {
      toast.error("Erro ao atualizar formulário");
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

  if (!form) {
    return (
      <AppLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Formulário não encontrado.</p>
          <Link href={`/studies/${studyId}`}>
            <Button variant="link" className="mt-2">Voltar à pesquisa</Button>
          </Link>
        </div>
      </AppLayout>
    );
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

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/studies/${studyId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold">{form.title}</h1>
                <Badge className={statusColors[form.status]}>
                  {statusLabels[form.status] || form.status}
                </Badge>
                <Badge variant="outline">{form._count.responses} respostas</Badge>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            {form.status === "DRAFT" && (
              <Button size="sm" onClick={() => handleChangeStatus("PUBLISHED")}>
                <Globe className="mr-2 h-4 w-4" />
                Publicar
              </Button>
            )}
            {form.status === "PUBLISHED" && (
              <>
                <Button variant="outline" size="sm" onClick={() => handleChangeStatus("DRAFT")}>
                  Voltar para rascunho
                </Button>
                <Button variant="destructive" size="sm" onClick={() => handleChangeStatus("CLOSED")}>
                  <Ban className="mr-2 h-4 w-4" />
                  Encerrar
                </Button>
              </>
            )}
            {form.status === "CLOSED" && (
              <>
                <Button size="sm" onClick={() => handleChangeStatus("PUBLISHED")}>
                  <Globe className="mr-2 h-4 w-4" />
                  Reabrir
                </Button>
                <Button variant="outline" size="sm" onClick={() => handleChangeStatus("DRAFT")}>
                  Voltar para rascunho
                </Button>
              </>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setEditTitle(form.title);
                setEditDesc(form.description || "");
                setEditFormOpen(true);
              }}
            >
              <Pencil className="mr-2 h-4 w-4" />
              Editar
            </Button>
            <Button variant="outline" size="sm" onClick={copyLink}>
              <Clipboard className="mr-2 h-4 w-4" />
              Copiar link
            </Button>
          </div>
        </div>

        {form.description && (
          <p className="text-sm text-muted-foreground">{form.description}</p>
        )}

        {form.status === "DRAFT" && (
          <div className="flex items-center gap-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
            <div className="flex-1">
              <p className="text-sm font-medium text-amber-800">Este formulário está em rascunho</p>
              <p className="text-xs text-amber-600">Publique para que as pessoas possam responder pelo link.</p>
            </div>
            <Button size="sm" onClick={() => handleChangeStatus("PUBLISHED")}>
              <Globe className="mr-2 h-4 w-4" />
              Publicar agora
            </Button>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4">
            <h2 className="font-semibold">Perguntas ({form.questions.length})</h2>
            {form.questions.length === 0 ? (
              <Card className="py-8 text-center">
                <p className="text-muted-foreground mb-4">Nenhuma pergunta ainda.</p>
                <div className="flex flex-col sm:flex-row gap-2 justify-center">
                  <Button onClick={() => setGenerateOpen(true)} variant="outline">
                    <Sparkles className="mr-2 h-4 w-4" />
                    Gerar com IA
                  </Button>
                  <Button onClick={() => setAddQOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Adicionar pergunta
                  </Button>
                </div>
              </Card>
            ) : (
              <>
                <div className="space-y-2">
                  {form.questions.map((q, idx) => (
                    <Card key={q.id}>
                      <CardContent className="flex items-start gap-3 p-4">
                        <span className="text-sm font-bold text-muted-foreground mt-0.5">
                          {idx + 1}.
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{q.label}</p>
                          <div className="flex gap-2 mt-1">
                            <Badge variant="outline" className="text-[10px]">
                              {QUESTION_TYPES[q.type] || q.type}
                            </Badge>
                            {q.required && (
                              <Badge variant="secondary" className="text-[10px]">
                                Obrigatória
                              </Badge>
                            )}
                          </div>
                          {(q.type === "SINGLE_CHOICE" || q.type === "MULTIPLE_CHOICE") &&
                            Array.isArray(q.options) && (
                              <p className="text-xs text-muted-foreground mt-1">
                                Opções: {(q.options as string[]).join(", ")}
                              </p>
                            )}
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => openEditQuestion(q)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 text-destructive hover:text-destructive"
                            onClick={() => handleDeleteQuestion(q.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Button onClick={() => setGenerateOpen(true)} variant="outline" size="sm">
                    <Sparkles className="mr-2 h-4 w-4" />
                    Gerar com IA
                  </Button>
                  <Button onClick={() => setAddQOpen(true)} size="sm">
                    <Plus className="mr-2 h-4 w-4" />
                    Adicionar pergunta
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* Responses summary */}
          <div className="space-y-4">
            <h2 className="font-semibold">Respostas ({form._count.responses})</h2>
            {form._count.responses === 0 ? (
              <Card className="py-8 text-center">
                <p className="text-muted-foreground">Nenhuma resposta recebida ainda.</p>
                {form.status === "PUBLISHED" && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Compartilhe o link para receber respostas.
                  </p>
                )}
              </Card>
            ) : (
              <Card>
                <CardContent className="p-4">
                  <p className="text-sm">
                    {form._count.responses} resposta{form._count.responses !== 1 ? "s" : ""} recebida{form._count.responses !== 1 ? "s" : ""}.
                  </p>
                </CardContent>
              </Card>
            )}
          </div>
        </div>

        {/* Add question dialog */}
        <Dialog open={addQOpen} onOpenChange={setAddQOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Adicionar Pergunta</DialogTitle>
              <DialogDescription>Configure a nova pergunta do formulário.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={newQType} onValueChange={setNewQType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(QUESTION_TYPES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Pergunta</Label>
                <Input
                  value={newQLabel}
                  onChange={(e) => setNewQLabel(e.target.value)}
                  placeholder="Ex: Qual sua idade?"
                />
              </div>
              {(newQType === "SINGLE_CHOICE" || newQType === "MULTIPLE_CHOICE") && (
                <div className="space-y-2">
                  <Label>Opções (uma por linha)</Label>
                  <Textarea
                    value={newQOptions}
                    onChange={(e) => setNewQOptions(e.target.value)}
                    rows={4}
                    placeholder={"Opção 1\nOpção 2\nOpção 3"}
                  />
                </div>
              )}
              <div className="flex items-center gap-2">
                <Switch checked={newQRequired} onCheckedChange={setNewQRequired} />
                <Label>Obrigatória</Label>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddQOpen(false)}>Cancelar</Button>
              <Button onClick={handleAddQuestion} disabled={addingQ || !newQLabel.trim()}>
                {addingQ ? "Adicionando..." : "Adicionar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit question dialog */}
        <Dialog open={editQOpen} onOpenChange={(open) => { setEditQOpen(open); if (!open) setEditingQuestion(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Pergunta</DialogTitle>
              <DialogDescription>Altere os detalhes da pergunta.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Tipo</Label>
                <Select value={editQType} onValueChange={setEditQType}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(QUESTION_TYPES).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Pergunta</Label>
                <Input
                  value={editQLabel}
                  onChange={(e) => setEditQLabel(e.target.value)}
                  placeholder="Ex: Qual sua idade?"
                />
              </div>
              {(editQType === "SINGLE_CHOICE" || editQType === "MULTIPLE_CHOICE") && (
                <div className="space-y-2">
                  <Label>Opções (uma por linha)</Label>
                  <Textarea
                    value={editQOptions}
                    onChange={(e) => setEditQOptions(e.target.value)}
                    rows={4}
                    placeholder={"Opção 1\nOpção 2\nOpção 3"}
                  />
                </div>
              )}
              <div className="flex items-center gap-2">
                <Switch checked={editQRequired} onCheckedChange={setEditQRequired} />
                <Label>Obrigatória</Label>
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditQOpen(false)}>Cancelar</Button>
              <Button onClick={handleUpdateQuestion} disabled={savingQ || !editQLabel.trim()}>
                {savingQ ? "Salvando..." : "Salvar"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit form dialog */}
        <Dialog open={editFormOpen} onOpenChange={setEditFormOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Formulário</DialogTitle>
              <DialogDescription>Altere o título e descrição.</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-2">
                <Label>Título</Label>
                <Input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Descrição</Label>
                <Textarea value={editDesc} onChange={(e) => setEditDesc(e.target.value)} rows={3} />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setEditFormOpen(false)}>Cancelar</Button>
              <Button onClick={handleEditForm} disabled={!editTitle.trim()}>Salvar</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* AI generate dialog */}
        <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Gerar Perguntas com IA</DialogTitle>
              <DialogDescription>
                Descreva o que você quer perguntar e a IA vai gerar as perguntas automaticamente.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <Textarea
                value={generateDescription}
                onChange={(e) => setGenerateDescription(e.target.value)}
                rows={5}
                placeholder="Ex: Quero entender o perfil demográfico dos participantes, suas experiências com o produto X, e nível de satisfação..."
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setGenerateOpen(false)}>Cancelar</Button>
              <Button onClick={handleGenerateQuestions} disabled={generating || !generateDescription.trim()}>
                {generating ? "Gerando..." : "Gerar perguntas"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
