"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Sparkles,
  GripVertical,
  Save,
  ChevronDown,
  ChevronUp,
  Loader2,
} from "lucide-react";
import type { DiscussionGuideSection, DiscussionGuideQuestion } from "@kit-pulse/shared";

interface Study {
  id: string;
  title: string;
  brief?: string;
  objective?: string;
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  open: "Aberta",
  probing: "Aprofundamento",
  closing: "Fechamento",
};

const QUESTION_TYPE_COLORS: Record<string, string> = {
  open: "default",
  probing: "secondary",
  closing: "outline",
};

function generateId() {
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function GuidePage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [study, setStudy] = useState<Study | null>(null);
  const [sections, setSections] = useState<DiscussionGuideSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadData = useCallback(async () => {
    if (!studyId) return;
    try {
      const studyRes = await api.get<{ data: Study }>(`/studies/${studyId}`);
      setStudy(studyRes.data);

      try {
        const guideRes = await api.get<{ data: { sections: DiscussionGuideSection[] } }>(
          `/guides/${studyId}`
        );
        setSections(guideRes.data.sections as DiscussionGuideSection[]);
        setExpandedSections(
          new Set((guideRes.data.sections as DiscussionGuideSection[]).map((s) => s.id))
        );
      } catch {
        // Guide not found yet
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [studyId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleSection = (sectionId: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  const addSection = () => {
    const newSection: DiscussionGuideSection = {
      id: generateId(),
      title: "",
      description: "",
      order: sections.length + 1,
      questions: [],
    };
    setSections([...sections, newSection]);
    setExpandedSections((prev) => new Set([...prev, newSection.id]));
  };

  const updateSection = (index: number, updates: Partial<DiscussionGuideSection>) => {
    const updated = [...sections];
    updated[index] = { ...updated[index], ...updates };
    setSections(updated);
  };

  const removeSection = (index: number) => {
    setSections(sections.filter((_, i) => i !== index));
  };

  const addQuestion = (sectionIndex: number) => {
    const updated = [...sections];
    const newQuestion: DiscussionGuideQuestion = {
      id: generateId(),
      text: "",
      type: "open",
      followUps: [],
      notes: "",
      order: updated[sectionIndex].questions.length + 1,
    };
    updated[sectionIndex] = {
      ...updated[sectionIndex],
      questions: [...updated[sectionIndex].questions, newQuestion],
    };
    setSections(updated);
  };

  const updateQuestion = (
    sectionIndex: number,
    questionIndex: number,
    updates: Partial<DiscussionGuideQuestion>
  ) => {
    const updated = [...sections];
    const questions = [...updated[sectionIndex].questions];
    questions[questionIndex] = { ...questions[questionIndex], ...updates };
    updated[sectionIndex] = { ...updated[sectionIndex], questions };
    setSections(updated);
  };

  const removeQuestion = (sectionIndex: number, questionIndex: number) => {
    const updated = [...sections];
    updated[sectionIndex] = {
      ...updated[sectionIndex],
      questions: updated[sectionIndex].questions.filter((_, i) => i !== questionIndex),
    };
    setSections(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      await api.put("/guides", { studyId, sections });
      setFeedback({ type: "success", message: "Guia salvo com sucesso!" });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao salvar guia";
      console.error("Save guide error:", err);
      setFeedback({ type: "error", message: msg });
    } finally {
      setSaving(false);
    }
  };

  const handleGenerate = async () => {
    if (!study?.brief && !study?.objective) {
      setFeedback({ type: "error", message: "Preencha o brief ou objetivo da pesquisa antes de gerar o guia." });
      return;
    }

    setGenerating(true);
    setFeedback(null);
    try {
      const res = await api.post<{ data: { sections: DiscussionGuideSection[] } }>(
        "/ai/generate-guide",
        {
          studyId,
          brief: study?.brief || study?.objective || "",
          objective: study?.objective || undefined,
        }
      );
      setSections(res.data.sections as DiscussionGuideSection[]);
      setExpandedSections(
        new Set((res.data.sections as DiscussionGuideSection[]).map((s) => s.id))
      );
      setFeedback({ type: "success", message: "Guia gerado e salvo com sucesso!" });
      setTimeout(() => setFeedback(null), 3000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar guia";
      console.error("Generate guide error:", err);
      setFeedback({ type: "error", message: msg });
    } finally {
      setGenerating(false);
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
              <h1 className="text-2xl font-bold tracking-tight">Guia de Discussão</h1>
              <p className="text-sm text-muted-foreground">{study?.title}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleGenerate} disabled={generating}>
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="mr-2 h-4 w-4" />
              )}
              {generating ? "Gerando guia..." : "Gerar com IA"}
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              <Save className="mr-2 h-4 w-4" />
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-lg border p-3 text-sm ${
              feedback.type === "success"
                ? "border-green-200 bg-green-50 text-green-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {feedback.message}
          </div>
        )}

        {generating && sections.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-16">
            <Loader2 className="mb-4 h-10 w-10 animate-spin text-primary" />
            <h3 className="text-lg font-semibold">Gerando guia de discussão...</h3>
            <p className="mt-2 max-w-sm text-center text-sm text-muted-foreground">
              A IA está criando perguntas e seções baseadas no objetivo da sua pesquisa. Isso pode levar alguns segundos.
            </p>
          </Card>
        ) : sections.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-12">
            <Sparkles className="mb-4 h-10 w-10 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold">Nenhuma seção ainda</h3>
            <p className="mb-4 max-w-sm text-center text-sm text-muted-foreground">
              Adicione seções manualmente ou gere automaticamente com IA a partir
              do brief da pesquisa.
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={addSection}>
                <Plus className="mr-2 h-4 w-4" />
                Adicionar Seção
              </Button>
              <Button onClick={handleGenerate} disabled={generating}>
                <Sparkles className="mr-2 h-4 w-4" />
                Gerar com IA
              </Button>
            </div>
          </Card>
        ) : (
          <div className="space-y-4">
            {sections.map((section, sIndex) => (
              <Card key={section.id}>
                <CardHeader
                  className="cursor-pointer"
                  onClick={() => toggleSection(section.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <GripVertical className="h-4 w-4 text-muted-foreground" />
                      <div className="flex-1">
                        <Input
                          value={section.title}
                          onChange={(e) =>
                            updateSection(sIndex, { title: e.target.value })
                          }
                          onClick={(e) => e.stopPropagation()}
                          placeholder="Título da seção"
                          className="border-none p-0 text-base font-semibold shadow-none focus-visible:ring-0"
                        />
                      </div>
                      <Badge variant="outline">
                        {section.questions.length} perguntas
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeSection(sIndex);
                        }}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                      {expandedSections.has(section.id) ? (
                        <ChevronUp className="h-4 w-4 text-muted-foreground" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-muted-foreground" />
                      )}
                    </div>
                  </div>
                </CardHeader>

                {expandedSections.has(section.id) && (
                  <CardContent className="space-y-4">
                    <Textarea
                      value={section.description || ""}
                      onChange={(e) =>
                        updateSection(sIndex, { description: e.target.value })
                      }
                      placeholder="Descrição da seção (opcional)"
                      rows={2}
                    />

                    <Separator />

                    {section.questions.map((question, qIndex) => (
                      <div
                        key={question.id}
                        className="rounded-lg border bg-muted/30 p-4 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <span className="mt-2 text-sm font-medium text-muted-foreground">
                            {qIndex + 1}.
                          </span>
                          <div className="flex-1 space-y-3">
                            <Textarea
                              value={question.text}
                              onChange={(e) =>
                                updateQuestion(sIndex, qIndex, { text: e.target.value })
                              }
                              placeholder="Texto da pergunta"
                              rows={2}
                            />
                            <div className="flex items-center gap-2">
                              <Label className="text-xs">Tipo:</Label>
                              {(["open", "probing", "closing"] as const).map((type) => (
                                <Button
                                  key={type}
                                  size="sm"
                                  variant={question.type === type ? "default" : "outline"}
                                  onClick={() =>
                                    updateQuestion(sIndex, qIndex, { type })
                                  }
                                  className="h-7 text-xs"
                                >
                                  {QUESTION_TYPE_LABELS[type]}
                                </Button>
                              ))}
                            </div>
                            {question.followUps && question.followUps.length > 0 && (
                              <div className="space-y-1">
                                <Label className="text-xs text-muted-foreground">
                                  Follow-ups:
                                </Label>
                                {question.followUps.map((fu, fuIndex) => (
                                  <div key={fuIndex} className="flex items-center gap-2">
                                    <span className="text-xs text-muted-foreground">-</span>
                                    <Input
                                      value={fu}
                                      onChange={(e) => {
                                        const newFollowUps = [...(question.followUps || [])];
                                        newFollowUps[fuIndex] = e.target.value;
                                        updateQuestion(sIndex, qIndex, {
                                          followUps: newFollowUps,
                                        });
                                      }}
                                      className="h-7 text-xs"
                                    />
                                  </div>
                                ))}
                              </div>
                            )}
                            <Input
                              value={question.notes || ""}
                              onChange={(e) =>
                                updateQuestion(sIndex, qIndex, { notes: e.target.value })
                              }
                              placeholder="Notas para o moderador (opcional)"
                              className="text-xs"
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeQuestion(sIndex, qIndex)}
                            className="shrink-0"
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>
                    ))}

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => addQuestion(sIndex)}
                      className="w-full"
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      Adicionar Pergunta
                    </Button>
                  </CardContent>
                )}
              </Card>
            ))}

            <Button variant="outline" onClick={addSection} className="w-full">
              <Plus className="mr-2 h-4 w-4" />
              Adicionar Seção
            </Button>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
