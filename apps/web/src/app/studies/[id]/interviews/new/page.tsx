"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { ArrowLeft, Copy, Check, ExternalLink, MessageSquare, Video, Users } from "lucide-react";
import { Separator } from "@/components/ui/separator";

type InterviewModeValue = "CHAT" | "VIDEO_AI" | "VIDEO_ASSISTED";

const INTERVIEW_MODES: { value: InterviewModeValue; label: string; description: string; icon: typeof MessageSquare }[] = [
  { value: "CHAT", label: "Chat (Texto)", description: "IA modera a entrevista por texto", icon: MessageSquare },
  { value: "VIDEO_AI", label: "Vídeo IA (Avatar)", description: "Avatar IA conduz a entrevista por vídeo", icon: Video },
  { value: "VIDEO_ASSISTED", label: "Vídeo Assistida", description: "Você + IA + Participante em videochamada", icon: Users },
];

interface CreatedInterview {
  id: string;
  participantName: string;
  inviteToken: string;
  roomName: string;
}

export default function NewInterviewPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [created, setCreated] = useState<CreatedInterview | null>(null);
  const [copied, setCopied] = useState(false);
  const [form, setForm] = useState({
    participantName: "",
    participantEmail: "",
    interviewMode: "" as InterviewModeValue | "",
    scheduledAt: "",
  });

  const inviteUrl = created
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/participate/${created.inviteToken}`
    : "";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await api.post<{ data: CreatedInterview }>("/interviews", {
        studyId,
        participantName: form.participantName,
        participantEmail: form.participantEmail || undefined,
        interviewMode: form.interviewMode,
        scheduledAt: form.scheduledAt ? new Date(form.scheduledAt).toISOString() : undefined,
      });
      setCreated(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const copyLink = () => {
    navigator.clipboard.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (created) {
    return (
      <AppLayout>
        <div className="mx-auto max-w-lg space-y-6">
          <div className="flex items-center gap-4">
            <Link href={`/studies/${studyId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Entrevista Criada!</h1>
              <p className="text-muted-foreground">
                Entrevista para {created.participantName} está pronta.
              </p>
            </div>
          </div>

          <Card className="border-green-200 bg-green-50/50">
            <CardContent className="flex flex-col items-center gap-4 py-8">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                <Check className="h-8 w-8 text-green-600" />
              </div>
              <h2 className="text-lg font-semibold text-green-900">
                Tudo pronto!
              </h2>
              <p className="max-w-sm text-center text-sm text-green-700">
                Compartilhe o link abaixo com <strong>{created.participantName}</strong> para
                que ele(a) possa participar da entrevista.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Link de Convite</CardTitle>
              <CardDescription>
                O participante acessa este link para iniciar a entrevista com a IA.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-2">
                <Input
                  readOnly
                  value={inviteUrl}
                  className="font-mono text-sm"
                  onClick={(e) => (e.target as HTMLInputElement).select()}
                />
                <Button
                  size="icon"
                  variant={copied ? "default" : "outline"}
                  onClick={copyLink}
                  className={copied ? "bg-green-600 hover:bg-green-700" : ""}
                >
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button onClick={copyLink} className="flex-1">
                  <Copy className="mr-2 h-4 w-4" />
                  {copied ? "Link Copiado!" : "Copiar Link"}
                </Button>
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => window.open(inviteUrl, "_blank")}
                >
                  <ExternalLink className="mr-2 h-4 w-4" />
                  Testar Link
                </Button>
              </div>
            </CardContent>
          </Card>

          <div className="flex gap-3">
            <Link href={`/interviews/${created.id}`} className="flex-1">
              <Button variant="outline" className="w-full">
                <MessageSquare className="mr-2 h-4 w-4" />
                Ver Entrevista
              </Button>
            </Link>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                setCreated(null);
                setForm({ participantName: "", participantEmail: "", interviewMode: "", scheduledAt: "" });
              }}
            >
              Criar Outra
            </Button>
            <Link href={`/studies/${studyId}`} className="flex-1">
              <Button className="w-full">
                Voltar à Pesquisa
              </Button>
            </Link>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="mx-auto max-w-lg space-y-6">
        <div className="flex items-center gap-4">
          <Link href={`/studies/${studyId}`}>
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Nova Entrevista</h1>
            <p className="text-muted-foreground">Crie uma entrevista e compartilhe o link com o participante.</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Dados do Participante</CardTitle>
            <CardDescription>
              Informe os dados do participante. Após criar, você receberá um link de convite para compartilhar.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Nome do Participante *</Label>
                <Input
                  id="name"
                  placeholder="Nome completo"
                  value={form.participantName}
                  onChange={(e) => setForm({ ...form, participantName: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email (opcional)</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="email@exemplo.com"
                  value={form.participantEmail}
                  onChange={(e) => setForm({ ...form, participantEmail: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="date">Data/Hora (opcional)</Label>
                <Input
                  id="date"
                  type="datetime-local"
                  value={form.scheduledAt}
                  onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
                />
              </div>

              <Separator />

              <div className="space-y-3">
                <Label>Formato da Entrevista *</Label>
                <p className="text-xs text-muted-foreground">
                  Defina como esta entrevista será conduzida. O participante verá apenas o formato selecionado.
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {INTERVIEW_MODES.map((mode) => {
                    const Icon = mode.icon;
                    const selected = form.interviewMode === mode.value;
                    return (
                      <button
                        key={mode.value}
                        type="button"
                        onClick={() => setForm({ ...form, interviewMode: mode.value })}
                        className={`flex flex-col items-center gap-2 rounded-xl border-2 p-4 text-center transition-all ${
                          selected
                            ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                            : "border-muted hover:border-primary/40 hover:bg-muted/30"
                        }`}
                      >
                        <div className={`flex h-12 w-12 items-center justify-center rounded-full ${
                          selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                        }`}>
                          <Icon className="h-6 w-6" />
                        </div>
                        <span className={`text-sm font-semibold ${selected ? "text-primary" : ""}`}>
                          {mode.label}
                        </span>
                        <span className="text-xs text-muted-foreground leading-tight">
                          {mode.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {form.interviewMode === "" && (
                  <p className="text-xs text-amber-600">
                    Selecione um formato para continuar.
                  </p>
                )}
              </div>

              <div className="flex gap-3 pt-4">
                <Button type="submit" disabled={loading || !form.participantName || !form.interviewMode}>
                  {loading ? "Criando..." : "Criar e Gerar Link"}
                </Button>
                <Link href={`/studies/${studyId}`}>
                  <Button type="button" variant="outline">Cancelar</Button>
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
