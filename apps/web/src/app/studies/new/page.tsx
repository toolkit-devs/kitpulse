"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Sparkles,
  Plus,
  Trash2,
} from "lucide-react";

type TargetSegment = { segment: string; criteria: string; quota: string };
type Hypothesis = { text: string; confidence: string };

const STEPS = [
  { id: 1, title: "Contexto de Decisão" },
  { id: 2, title: "Público-Alvo e Hipóteses" },
  { id: 3, title: "Geração com IA" },
  { id: 4, title: "Revisão e Criação" },
];

const CONFIDENCE_OPTIONS = ["baixa", "media", "alta"] as const;

export default function NewStudyPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [designLoading, setDesignLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: "",
    description: "",
    decisionContext: "",
    uncertainties: "",
    objective: "",
    targetAudience: [] as TargetSegment[],
    hypotheses: [] as Hypothesis[],
    region: "",
    methodology: "",
    brief: "",
    suggestedInterviews: 12,
  });

  const canProceedStep1 = form.title.trim().length > 0;

  const addSegment = () => {
    setForm((f) => ({
      ...f,
      targetAudience: [...f.targetAudience, { segment: "", criteria: "", quota: "" }],
    }));
  };

  const updateSegment = (idx: number, field: keyof TargetSegment, value: string) => {
    setForm((f) => ({
      ...f,
      targetAudience: f.targetAudience.map((s, i) =>
        i === idx ? { ...s, [field]: value } : s
      ),
    }));
  };

  const removeSegment = (idx: number) => {
    setForm((f) => ({
      ...f,
      targetAudience: f.targetAudience.filter((_, i) => i !== idx),
    }));
  };

  const addHypothesis = () => {
    setForm((f) => ({
      ...f,
      hypotheses: [...f.hypotheses, { text: "", confidence: "media" }],
    }));
  };

  const updateHypothesis = (idx: number, field: keyof Hypothesis, value: string) => {
    setForm((f) => ({
      ...f,
      hypotheses: f.hypotheses.map((h, i) =>
        i === idx ? { ...h, [field]: value } : h
      ),
    }));
  };

  const removeHypothesis = (idx: number) => {
    setForm((f) => ({
      ...f,
      hypotheses: f.hypotheses.filter((_, i) => i !== idx),
    }));
  };

  const handleGenerateDesign = async () => {
    setError(null);
    setDesignLoading(true);
    try {
      const res = await api.post<{ data: { methodology: string; brief: string; suggestedInterviews: number } }>(
        "/ai/design-study",
        {
          title: form.title,
          description: form.description || undefined,
          objective: form.objective || undefined,
          decisionContext: form.decisionContext || undefined,
          uncertainties: form.uncertainties || undefined,
          targetAudience: form.targetAudience.length ? form.targetAudience : undefined,
          hypotheses: form.hypotheses.length ? form.hypotheses : undefined,
          region: form.region || undefined,
        }
      );
      const data = (res as { data?: { methodology?: string; brief?: string; suggestedInterviews?: number } }).data;
      if (data) {
        setForm((f) => ({
          ...f,
          methodology: data.methodology ?? "",
          brief: data.brief ?? "",
          suggestedInterviews: data.suggestedInterviews ?? 12,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao gerar design");
    } finally {
      setDesignLoading(false);
    }
  };

  const handleCreateStudy = async () => {
    setError(null);
    setLoading(true);
    try {
      const payload = {
        title: form.title,
        description: form.description || undefined,
        objective: form.objective || undefined,
        brief: form.brief || undefined,
        decisionContext: form.decisionContext || undefined,
        uncertainties: form.uncertainties || undefined,
        hypotheses: form.hypotheses.length ? form.hypotheses : undefined,
        targetAudience: form.targetAudience.length ? form.targetAudience : undefined,
        methodology: form.methodology || undefined,
        region: form.region || undefined,
        designStatus: "ready" as const,
      };
      const res = await api.post<{ data: { id: string } }>("/studies", payload);
      const data = (res as { data?: { id?: string } }).data;
      if (data?.id) {
        router.push(`/studies/${data.id}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao criar pesquisa");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppLayout>
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-6">
        <div className="flex items-center gap-4">
          <Link href="/studies">
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Nova Pesquisa
            </h1>
            <p className="text-muted-foreground">
              Crie sua pesquisa qualitativa em 4 passos.
            </p>
          </div>
        </div>

        {/* Step indicators */}
        <div className="flex items-center justify-between gap-2">
          {STEPS.map((s, i) => (
            <div key={s.id} className="flex flex-1 items-center">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors ${
                    step > s.id
                      ? "border-emerald-500 bg-emerald-500 text-white"
                      : step === s.id
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted bg-muted/50 text-muted-foreground"
                  }`}
                >
                  {step > s.id ? <Check className="h-5 w-5" /> : s.id}
                </div>
                <span
                  className={`mt-1 hidden text-xs font-medium sm:block ${
                    step >= s.id ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {s.title}
                </span>
              </div>
              {i < STEPS.length - 1 && (
                <div
                  className={`mx-1 h-0.5 flex-1 sm:mx-2 ${
                    step > s.id ? "bg-emerald-500" : "bg-muted"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        {error && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>{STEPS[step - 1].title}</CardTitle>
            <CardDescription>
              {step === 1 && "Defina o contexto e as incertezas que motivam esta pesquisa."}
              {step === 2 && "Descreva o público-alvo e as hipóteses a serem validadas."}
              {step === 3 && "Use a IA para gerar metodologia e brief sugeridos."}
              {step === 4 && "Revise todos os dados antes de criar a pesquisa."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Step 1 */}
            {step === 1 && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="title">Título *</Label>
                  <Input
                    id="title"
                    placeholder="Ex: Percepção de marca entre jovens adultos"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="description">Descrição</Label>
                  <Textarea
                    id="description"
                    placeholder="Uma breve descrição da pesquisa..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="decisionContext">
                    Quais decisões de negócio dependem desta pesquisa?
                  </Label>
                  <Textarea
                    id="decisionContext"
                    placeholder="Descreva o contexto de decisão..."
                    value={form.decisionContext}
                    onChange={(e) =>
                      setForm({ ...form, decisionContext: e.target.value })
                    }
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="uncertainties">
                    O que permanece incerto ou desconhecido?
                  </Label>
                  <Textarea
                    id="uncertainties"
                    placeholder="Liste as principais incertezas..."
                    value={form.uncertainties}
                    onChange={(e) =>
                      setForm({ ...form, uncertainties: e.target.value })
                    }
                    rows={3}
                  />
                </div>

              </div>
            )}

            {/* Step 2 */}
            {step === 2 && (
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="objective">
                    Qual o objetivo principal desta pesquisa?
                  </Label>
                  <Textarea
                    id="objective"
                    placeholder="Descreva o objetivo..."
                    value={form.objective}
                    onChange={(e) => setForm({ ...form, objective: e.target.value })}
                    rows={3}
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Público-alvo (segmentos)</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addSegment}>
                      <Plus className="mr-1 h-4 w-4" />
                      Adicionar
                    </Button>
                  </div>
                  {form.targetAudience.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhum segmento adicionado. Clique em Adicionar para incluir.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {form.targetAudience.map((seg, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border p-4 space-y-3"
                        >
                          <div className="flex justify-between">
                            <Badge variant="secondary">Segmento {idx + 1}</Badge>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeSegment(idx)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                          <Input
                            placeholder="Nome do segmento"
                            value={seg.segment}
                            onChange={(e) =>
                              updateSegment(idx, "segment", e.target.value)
                            }
                          />
                          <Input
                            placeholder="Critérios de inclusão"
                            value={seg.criteria}
                            onChange={(e) =>
                              updateSegment(idx, "criteria", e.target.value)
                            }
                          />
                          <Input
                            placeholder="Cota (ex: 10 entrevistas)"
                            value={seg.quota}
                            onChange={(e) =>
                              updateSegment(idx, "quota", e.target.value)
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <Separator />

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Hipóteses</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addHypothesis}>
                      <Plus className="mr-1 h-4 w-4" />
                      Adicionar
                    </Button>
                  </div>
                  {form.hypotheses.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      Nenhuma hipótese adicionada. Clique em Adicionar para incluir.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {form.hypotheses.map((hyp, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border p-4 space-y-3"
                        >
                          <div className="flex justify-between">
                            <Badge variant="secondary">Hipótese {idx + 1}</Badge>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeHypothesis(idx)}
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          </div>
                          <Textarea
                            placeholder="Texto da hipótese"
                            value={hyp.text}
                            onChange={(e) =>
                              updateHypothesis(idx, "text", e.target.value)
                            }
                            rows={2}
                          />
                          <div className="flex flex-wrap gap-2">
                            {CONFIDENCE_OPTIONS.map((c) => (
                              <Button
                                key={c}
                                type="button"
                                variant={hyp.confidence === c ? "default" : "outline"}
                                size="sm"
                                onClick={() =>
                                  updateHypothesis(idx, "confidence", c)
                                }
                              >
                                {c}
                              </Button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="region">Região / cultura (opcional)</Label>
                  <Input
                    id="region"
                    placeholder="Ex: Brasil, América Latina"
                    value={form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                  />
                </div>
              </div>
            )}

            {/* Step 3 */}
            {step === 3 && (
              <div className="space-y-6">
                <div className="rounded-lg bg-muted/50 p-4 space-y-2 text-sm">
                  <p>
                    <span className="font-medium">Título:</span> {form.title}
                  </p>
                  {form.description && (
                    <p>
                      <span className="font-medium">Descrição:</span>{" "}
                      {form.description}
                    </p>
                  )}
                  {form.objective && (
                    <p>
                      <span className="font-medium">Objetivo:</span>{" "}
                      {form.objective}
                    </p>
                  )}
                  {form.decisionContext && (
                    <p>
                      <span className="font-medium">Contexto:</span>{" "}
                      {form.decisionContext}
                    </p>
                  )}
                  {form.targetAudience.length > 0 && (
                    <p>
                      <span className="font-medium">Segmentos:</span>{" "}
                      {form.targetAudience.length}
                    </p>
                  )}
                  {form.hypotheses.length > 0 && (
                    <p>
                      <span className="font-medium">Hipóteses:</span>{" "}
                      {form.hypotheses.length}
                    </p>
                  )}
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  onClick={handleGenerateDesign}
                  disabled={designLoading}
                >
                  {designLoading ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      Gerando...
                    </>
                  ) : (
                    <>
                      <Sparkles className="mr-2 h-5 w-5" />
                      Gerar Design com IA
                    </>
                  )}
                </Button>

                {(form.methodology || form.brief) && (
                  <div className="space-y-4 pt-4">
                    <Separator />
                    <div className="space-y-2">
                      <Label>Metodologia sugerida</Label>
                      <p className="rounded-md border bg-muted/30 p-3 text-sm">
                        {form.methodology || "—"}
                      </p>
                    </div>
                    <div className="space-y-2">
                      <Label>Brief sugerido</Label>
                      <p className="rounded-md border bg-muted/30 p-3 text-sm whitespace-pre-wrap">
                        {form.brief || "—"}
                      </p>
                    </div>
                    <div>
                      <Badge variant="secondary">
                        Entrevistas recomendadas: {form.suggestedInterviews}
                      </Badge>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Step 4 */}
            {step === 4 && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label>Título</Label>
                    <Input
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Região</Label>
                    <Input
                      value={form.region}
                      onChange={(e) => setForm({ ...form, region: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Descrição</Label>
                  <Textarea
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Objetivo</Label>
                  <Textarea
                    value={form.objective}
                    onChange={(e) => setForm({ ...form, objective: e.target.value })}
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Contexto de decisão</Label>
                  <Textarea
                    value={form.decisionContext}
                    onChange={(e) =>
                      setForm({ ...form, decisionContext: e.target.value })
                    }
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Incertezas</Label>
                  <Textarea
                    value={form.uncertainties}
                    onChange={(e) =>
                      setForm({ ...form, uncertainties: e.target.value })
                    }
                    rows={2}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Metodologia</Label>
                  <Textarea
                    value={form.methodology}
                    onChange={(e) =>
                      setForm({ ...form, methodology: e.target.value })
                    }
                    rows={3}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Brief</Label>
                  <Textarea
                    value={form.brief}
                    onChange={(e) => setForm({ ...form, brief: e.target.value })}
                    rows={5}
                  />
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Público-alvo</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addSegment}>
                      <Plus className="mr-1 h-4 w-4" />
                      Adicionar
                    </Button>
                  </div>
                  {form.targetAudience.map((s, i) => (
                    <div key={i} className="rounded-lg border p-4 space-y-3">
                      <div className="flex justify-between">
                        <Badge variant="secondary">Segmento {i + 1}</Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeSegment(i)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                      <Input
                        placeholder="Nome do segmento"
                        value={s.segment}
                        onChange={(e) => updateSegment(i, "segment", e.target.value)}
                      />
                      <Input
                        placeholder="Critérios"
                        value={s.criteria}
                        onChange={(e) => updateSegment(i, "criteria", e.target.value)}
                      />
                      <Input
                        placeholder="Cota"
                        value={s.quota}
                        onChange={(e) => updateSegment(i, "quota", e.target.value)}
                      />
                    </div>
                  ))}
                </div>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label>Hipóteses</Label>
                    <Button type="button" variant="outline" size="sm" onClick={addHypothesis}>
                      <Plus className="mr-1 h-4 w-4" />
                      Adicionar
                    </Button>
                  </div>
                  {form.hypotheses.map((h, i) => (
                    <div key={i} className="rounded-lg border p-4 space-y-3">
                      <div className="flex justify-between">
                        <Badge variant="secondary">Hipótese {i + 1}</Badge>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => removeHypothesis(i)}
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </div>
                      <Textarea
                        placeholder="Texto da hipótese"
                        value={h.text}
                        onChange={(e) => updateHypothesis(i, "text", e.target.value)}
                        rows={2}
                      />
                      <div className="flex flex-wrap gap-2">
                        {CONFIDENCE_OPTIONS.map((c) => (
                          <Button
                            key={c}
                            type="button"
                            variant={h.confidence === c ? "default" : "outline"}
                            size="sm"
                            onClick={() => updateHypothesis(i, "confidence", c)}
                          >
                            {c}
                          </Button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col-reverse gap-4 sm:flex-row sm:justify-between">
                  <Button variant="outline" onClick={() => setStep(3)}>
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Anterior
                  </Button>
                  <Button
                    size="lg"
                    className="w-full sm:w-auto sm:min-w-[200px]"
                    onClick={handleCreateStudy}
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Criando...
                      </>
                    ) : (
                      "Criar Pesquisa"
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* Navigation */}
            {step !== 4 && (
              <div className="flex justify-between pt-4">
                <Button
                  variant="outline"
                  onClick={() => setStep((s) => Math.max(1, s - 1))}
                  disabled={step === 1}
                >
                  <ArrowLeft className="mr-2 h-4 w-4" />
                  Anterior
                </Button>
                <Button
                  onClick={() => setStep((s) => Math.min(4, s + 1))}
                  disabled={step === 1 && !canProceedStep1}
                >
                  Próxima
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
