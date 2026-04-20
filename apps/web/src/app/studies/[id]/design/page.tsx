"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  Send,
  Bot,
  User,
  Loader2,
  Target,
  Users,
  Lightbulb,
  MapPin,
  FileText,
  AlertTriangle,
  CheckSquare,
} from "lucide-react";

interface Message {
  id?: string;
  role: string;
  content: string;
  createdAt?: string;
}

interface StudyDetail {
  id: string;
  title: string;
  description?: string;
  objective?: string;
  brief?: string;
  decisionContext?: string;
  uncertainties?: string;
  hypotheses?: string[] | string;
  targetAudience?: string[] | string;
  methodology?: string;
  region?: string;
  discussionGuide?: { sections?: unknown[] } | null;
}

interface Conversation {
  id: string;
  title?: string;
  messages?: Message[];
}

const WELCOME_MESSAGE =
  "Olá! Sou seu assistente de pesquisa. Posso ajudar a refinar o design da sua pesquisa. O que gostaria de discutir?";

export default function DesignPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [study, setStudy] = useState<StudyDetail | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!studyId) return;
    setLoading(true);
    setError(null);
    api
      .get<{ data: StudyDetail }>(`/studies/${studyId}`)
      .then((res) => setStudy(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : "Erro ao carregar pesquisa"))
      .finally(() => setLoading(false));
  }, [studyId]);

  useEffect(() => {
    if (!studyId) return;
    api
      .get<{ data: Conversation[] }>(`/agent/${studyId}/conversations`)
      .then((res) => {
        const convs = res.data || [];
        setConversations(convs);
        if (convs.length > 0 && !conversationId) {
          loadConversation(convs[0].id);
        }
      })
      .catch(() => setConversations([]));
  }, [studyId]);

  const loadConversation = async (convId: string) => {
    if (!studyId) return;
    try {
      const res = await api.get<{ data: { messages: Message[] } }>(
        `/agent/${studyId}/conversations/${convId}`
      );
      setConversationId(convId);
      setMessages(res.data?.messages || []);
    } catch {
      setMessages([]);
      setConversationId(convId);
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = async () => {
    const text = input.trim();
    if (!text || !studyId || sending) return;

    setInput("");
    setSending(true);
    setError(null);

    const userMsg: Message = {
      role: "user",
      content: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await api.post<{ data: { reply: string; conversationId: string } }>(
        `/agent/${studyId}/chat`,
        { message: text, conversationId: conversationId || undefined }
      );

      setConversationId(res.data.conversationId);
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.data.reply,
          createdAt: new Date().toISOString(),
        },
      ]);

      api
        .get<{ data: Conversation[] }>(`/agent/${studyId}/conversations`)
        .then((r) => setConversations(r.data || []))
        .catch(() => {});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao enviar mensagem");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Desculpe, ocorreu um erro ao processar sua mensagem. Verifique se as chaves de API estão configuradas.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const hasMessages = messages.length > 0;

  if (loading) {
    return (
      <AppLayout>
        <div className="flex h-64 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  if (!study) {
    return (
      <AppLayout>
        <div className="flex flex-col items-center justify-center gap-4 py-16">
          <AlertTriangle className="h-12 w-12 text-destructive" />
          <p className="text-muted-foreground">{error || "Pesquisa não encontrada."}</p>
          <Link href="/studies">
            <Button variant="outline">Voltar às pesquisas</Button>
          </Link>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <Link href={`/studies/${studyId}`}>
            <Button variant="ghost" size="icon">
              <ArrowLeft className="h-4 w-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Design da Pesquisa</h1>
            <p className="text-sm text-muted-foreground">{study.title}</p>
          </div>
        </div>

        {error && (
          <Card className="border-destructive/50 bg-destructive/5">
            <CardContent className="flex items-center gap-3 p-4">
              <AlertTriangle className="h-5 w-5 shrink-0 text-destructive" />
              <p className="text-sm text-destructive">{error}</p>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col gap-4 lg:flex-row lg:h-[calc(100vh-14rem)]">
          {/* Painel esquerdo - Chat (2/3) */}
          <Card className="flex flex-1 flex-col lg:w-2/3">
            <CardHeader className="flex flex-row items-center gap-3 pb-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary">
                <Bot className="h-5 w-5 text-primary-foreground" />
              </div>
              <div>
                <CardTitle className="text-base">Assistente de Design</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Refine objetivos, hipóteses e metodologia da sua pesquisa
                </p>
              </div>
            </CardHeader>
            <Separator />
            <CardContent className="flex flex-1 flex-col overflow-hidden p-0">
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {!hasMessages ? (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <div className="flex gap-3 justify-start w-full max-w-2xl">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary">
                        <Bot className="h-4 w-4 text-primary-foreground" />
                      </div>
                      <div className="rounded-xl bg-muted px-4 py-3 text-sm max-w-[85%]">
                        <p className="whitespace-pre-wrap">{WELCOME_MESSAGE}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  messages.map((msg, i) => (
                    <div
                      key={i}
                      className={`flex gap-3 ${msg.role === "user" ? "justify-end" : ""}`}
                    >
                      {msg.role === "assistant" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary">
                          <Bot className="h-4 w-4 text-primary-foreground" />
                        </div>
                      )}
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-3 text-sm ${
                          msg.role === "user"
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted"
                        }`}
                      >
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                      </div>
                      {msg.role === "user" && (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                          <User className="h-4 w-4" />
                        </div>
                      )}
                    </div>
                  ))
                )}
                {sending && (
                  <div className="flex gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary">
                      <Bot className="h-4 w-4 text-primary-foreground" />
                    </div>
                    <div className="flex items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      Pensando...
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="border-t p-4">
                <div className="flex gap-2">
                  <Textarea
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Descreva o que gostaria de refinar..."
                    rows={2}
                    className="resize-none min-h-[60px]"
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        sendMessage();
                      }
                    }}
                  />
                  <Button
                    onClick={sendMessage}
                    disabled={!input.trim() || sending}
                    size="icon"
                    className="shrink-0 self-end h-10 w-10"
                  >
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Painel direito - Contexto da pesquisa (1/3) */}
          <Card className="lg:w-1/3 flex flex-col overflow-hidden">
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Contexto da Pesquisa</CardTitle>
            </CardHeader>
            <Separator />
            <CardContent className="flex-1 overflow-y-auto space-y-4 py-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">Título</p>
                <p className="text-sm font-medium">{study.title}</p>
              </div>

              {study.objective && (
                <div className="flex gap-2">
                  <Target className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">Objetivo</p>
                    <p className="text-sm">{study.objective}</p>
                  </div>
                </div>
              )}

              {study.decisionContext && (
                <div className="flex gap-2">
                  <CheckSquare className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">
                      Contexto de decisão
                    </p>
                    <p className="text-sm">{study.decisionContext}</p>
                  </div>
                </div>
              )}

              {study.uncertainties && (
                <div className="flex gap-2">
                  <Lightbulb className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">
                      Incertezas
                    </p>
                    <p className="text-sm">{study.uncertainties}</p>
                  </div>
                </div>
              )}

              {study.hypotheses && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Hipóteses</p>
                  <div className="text-sm">
                    {Array.isArray(study.hypotheses) ? (
                      <ul className="list-disc pl-4 space-y-1">
                        {(study.hypotheses as string[]).map((h, i) => (
                          <li key={i}>{typeof h === "string" ? h : JSON.stringify(h)}</li>
                        ))}
                      </ul>
                    ) : (
                      <p>{String(study.hypotheses)}</p>
                    )}
                  </div>
                </div>
              )}

              {study.targetAudience && (
                <div className="flex gap-2">
                  <Users className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">
                      Público-alvo
                    </p>
                    <p className="text-sm">
                      {typeof study.targetAudience === "string"
                        ? study.targetAudience
                        : JSON.stringify(study.targetAudience)}
                    </p>
                  </div>
                </div>
              )}

              {study.methodology && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">Metodologia</p>
                  <p className="text-sm">{study.methodology}</p>
                </div>
              )}

              {study.region && (
                <div className="flex gap-2">
                  <MapPin className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">Região</p>
                    <p className="text-sm">{study.region}</p>
                  </div>
                </div>
              )}

              {study.brief && (
                <div className="flex gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-muted-foreground mt-0.5" />
                  <div>
                    <p className="text-xs font-medium text-muted-foreground mb-1">Brief</p>
                    <p className="text-sm line-clamp-4">{study.brief}</p>
                  </div>
                </div>
              )}

              {!study.objective &&
                !study.decisionContext &&
                !study.uncertainties &&
                !study.hypotheses &&
                !study.targetAudience &&
                !study.methodology &&
                !study.brief && (
                  <p className="text-sm text-muted-foreground italic">
                    Preencha os campos da pesquisa para obter sugestões mais relevantes.
                  </p>
                )}
            </CardContent>
            <Separator />
            <CardContent className="py-4">
              <Button className="w-full" variant="outline">
                Aplicar Sugestões
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppLayout>
  );
}
