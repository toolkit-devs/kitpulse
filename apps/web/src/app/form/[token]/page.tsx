"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";

interface FormQuestion {
  id: string;
  order: number;
  type: string;
  label: string;
  required: boolean;
  options?: unknown;
  placeholder?: string | null;
}

interface FormData {
  id: string;
  title: string;
  description?: string | null;
  status: string;
  studyTitle: string;
  questions: FormQuestion[];
}

export default function FormFillPage() {
  const { token } = useParams<{ token: string }>();
  const [form, setForm] = useState<FormData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | string[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/form-fill/${token}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setForm(json.data);
        } else {
          setError(json.error || "Formulário não encontrado");
        }
      })
      .catch(() => setError("Erro ao carregar"))
      .finally(() => setLoading(false));
  }, [token]);

  function setAnswer(questionId: string, value: string | string[]) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form || !token) return;

    const requiredMissing = form.questions
      .filter((q) => q.required)
      .some((q) => {
        const v = answers[q.id];
        if (Array.isArray(v)) return v.length === 0;
        return v == null || String(v).trim() === "";
      });

    if (requiredMissing) {
      setValidationError("Preencha todas as perguntas obrigatórias.");
      return;
    }

    setSubmitting(true);
    setValidationError(null);
    fetch(`${API_URL}/form-fill/${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ data: answers }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setSubmitted(true);
        } else {
          setValidationError(json.error || "Erro ao enviar");
        }
      })
      .catch(() => setValidationError("Erro de conexão"))
      .finally(() => setSubmitting(false));
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
        <Card className="max-w-md w-full">
          <CardContent className="flex flex-col items-center py-12 text-center">
            <AlertCircle className="h-12 w-12 text-red-500 mb-4" />
            <h2 className="text-lg font-semibold mb-2">Não foi possível acessar</h2>
            <p className="text-sm text-muted-foreground">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!form) return null;

  if (form.status !== "PUBLISHED") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
        <Card className="max-w-md w-full">
          <CardContent className="flex flex-col items-center py-12 text-center">
            <AlertCircle className="h-12 w-12 text-amber-500 mb-4" />
            <h2 className="text-lg font-semibold mb-2">Formulário indisponível</h2>
            <p className="text-sm text-muted-foreground">
              {form.status === "CLOSED"
                ? "Este formulário foi encerrado e não aceita mais respostas."
                : "Este formulário ainda não foi publicado pelo pesquisador."}
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-50 p-4">
        <Card className="max-w-md w-full">
          <CardContent className="flex flex-col items-center py-16 text-center">
            <CheckCircle2 className="h-16 w-16 text-emerald-500 mb-4" />
            <h2 className="text-xl font-semibold mb-2">Resposta enviada!</h2>
            <p className="text-sm text-muted-foreground">Obrigado por participar.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-50 py-8 px-4">
      <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl">{form.title}</CardTitle>
            {form.description && (
              <CardDescription>{form.description}</CardDescription>
            )}
            <p className="text-xs text-muted-foreground">Pesquisa: {form.studyTitle}</p>
          </CardHeader>
        </Card>

        {form.questions.map((q) => (
          <Card key={q.id}>
            <CardContent className="p-6 space-y-3">
              <Label className="text-sm font-medium">
                {q.label}
                {q.required && <span className="text-red-500 ml-1">*</span>}
              </Label>

              {q.type === "TEXT" && (
                <Input
                  value={(answers[q.id] as string) || ""}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  placeholder={q.placeholder || ""}
                />
              )}

              {q.type === "TEXTAREA" && (
                <Textarea
                  value={(answers[q.id] as string) || ""}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  rows={4}
                  placeholder={q.placeholder || ""}
                />
              )}

              {q.type === "EMAIL" && (
                <Input
                  type="email"
                  value={(answers[q.id] as string) || ""}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  placeholder={q.placeholder || "seu@email.com"}
                />
              )}

              {q.type === "NUMBER" && (
                <Input
                  type="number"
                  value={(answers[q.id] as string) || ""}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                  placeholder={q.placeholder || ""}
                />
              )}

              {q.type === "DATE" && (
                <Input
                  type="date"
                  value={(answers[q.id] as string) || ""}
                  onChange={(e) => setAnswer(q.id, e.target.value)}
                />
              )}

              {q.type === "SINGLE_CHOICE" && Array.isArray(q.options) && (
                <RadioGroup
                  value={(answers[q.id] as string) || ""}
                  onValueChange={(val) => setAnswer(q.id, val)}
                >
                  {(q.options as string[]).map((opt) => (
                    <div key={opt} className="flex items-center space-x-2">
                      <RadioGroupItem value={opt} id={`${q.id}-${opt}`} />
                      <Label htmlFor={`${q.id}-${opt}`} className="font-normal">{opt}</Label>
                    </div>
                  ))}
                </RadioGroup>
              )}

              {q.type === "MULTIPLE_CHOICE" && Array.isArray(q.options) && (
                <div className="space-y-2">
                  {(q.options as string[]).map((opt) => {
                    const selected = (answers[q.id] as string[]) || [];
                    return (
                      <div key={opt} className="flex items-center space-x-2">
                        <Checkbox
                          id={`${q.id}-${opt}`}
                          checked={selected.includes(opt)}
                          onCheckedChange={(checked) => {
                            if (checked) {
                              setAnswer(q.id, [...selected, opt]);
                            } else {
                              setAnswer(q.id, selected.filter((s) => s !== opt));
                            }
                          }}
                        />
                        <Label htmlFor={`${q.id}-${opt}`} className="font-normal">{opt}</Label>
                      </div>
                    );
                  })}
                </div>
              )}

              {q.type === "SCALE" && (
                <div className="flex gap-2 flex-wrap">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setAnswer(q.id, String(n))}
                      className={`h-10 w-10 rounded-lg border text-sm font-medium transition-colors ${
                        answers[q.id] === String(n)
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-white hover:bg-zinc-100 border-zinc-200"
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        ))}

        {validationError && (
          <p className="text-sm text-red-500 text-center">{validationError}</p>
        )}

        <div className="flex justify-center">
          <Button type="submit" size="lg" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Enviando...
              </>
            ) : (
              "Enviar resposta"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
