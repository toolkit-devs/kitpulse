"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  Send,
  Bot,
  User,
  Loader2,
  MessageSquare,
  Plus,
  Sparkles,
} from "lucide-react";

interface Message {
  id: string;
  role: string;
  content: string;
  createdAt: string;
}

interface Conversation {
  id: string;
  title?: string;
  updatedAt: string;
  messages: Message[];
}

const SUGGESTED_PROMPTS = [
  "Quais são os principais padrões que emergiram das entrevistas?",
  "Quais foram as maiores frustrações mencionadas pelos participantes?",
  "O que os participantes mais valorizam?",
  "Existem contradições entre os participantes? Quais?",
  "Resuma os insights mais importantes em 3 bullet points executivos",
  "Quais recomendações práticas podemos extrair dos dados?",
];

export default function ResearchAgentPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [thinking, setThinking] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!studyId) return;
    api
      .get<{ data: Conversation[] }>(`/agent/conversations/${studyId}`)
      .then((res) => setConversations(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [studyId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const loadConversation = async (convId: string) => {
    try {
      const res = await api.get<{ data: Conversation }>(`/agent/conversation/${convId}`);
      setActiveConversation(convId);
      setMessages(res.data.messages);
    } catch (err) {
      console.error(err);
    }
  };

  const startNewConversation = () => {
    setActiveConversation(null);
    setMessages([]);
  };

  const sendMessage = async (text?: string) => {
    const messageText = text || input.trim();
    if (!messageText || !studyId) return;

    setInput("");
    setThinking(true);

    const userMsg: Message = {
      id: `temp-${Date.now()}`,
      role: "user",
      content: messageText,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await api.post<{
        data: { conversationId: string; message: Message };
      }>("/agent/chat", {
        studyId,
        ...(activeConversation ? { conversationId: activeConversation } : {}),
        message: messageText,
      });

      setActiveConversation(res.data.conversationId);
      setMessages((prev) => [...prev, res.data.message]);

      api
        .get<{ data: Conversation[] }>(`/agent/conversations/${studyId}`)
        .then((r) => setConversations(r.data))
        .catch(() => {});
    } catch (err) {
      console.error(err);
      setMessages((prev) => [
        ...prev,
        {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: "Erro ao processar sua pergunta. Verifique se as chaves de API estão configuradas.",
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setThinking(false);
    }
  };

  return (
    <AppLayout>
      <div className="flex h-[calc(100vh-6rem)] gap-4">
        {/* Sidebar de conversas */}
        <div className="w-64 shrink-0 space-y-2">
          <div className="flex items-center gap-2">
            <Link href={`/studies/${studyId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <h2 className="text-sm font-semibold">Research Agent</h2>
          </div>

          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={startNewConversation}
          >
            <Plus className="mr-2 h-3 w-3" />
            Nova Conversa
          </Button>

          <div className="space-y-1 overflow-y-auto">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                onClick={() => loadConversation(conv.id)}
                className={`w-full rounded-lg p-2 text-left text-xs transition-colors ${
                  activeConversation === conv.id
                    ? "bg-primary/10 text-primary"
                    : "hover:bg-muted text-muted-foreground"
                }`}
              >
                <div className="flex items-center gap-2">
                  <MessageSquare className="h-3 w-3 shrink-0" />
                  <span className="truncate">{conv.title || "Sem título"}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Area principal de chat */}
        <Card className="flex flex-1 flex-col">
          <CardHeader className="flex flex-row items-center gap-3 pb-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <Bot className="h-4 w-4 text-primary-foreground" />
            </div>
            <div>
              <CardTitle className="text-base">Research Agent</CardTitle>
              <p className="text-xs text-muted-foreground">
                Pergunte qualquer coisa sobre os dados coletados nesta pesquisa
              </p>
            </div>
          </CardHeader>

          <Separator />

          <CardContent className="flex flex-1 flex-col overflow-hidden p-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full space-y-6">
                  <div className="text-center">
                    <Sparkles className="mx-auto mb-3 h-10 w-10 text-primary/40" />
                    <h3 className="text-lg font-semibold">
                      Pergunte sobre seus dados
                    </h3>
                    <p className="mt-1 max-w-md text-sm text-muted-foreground">
                      O Research Agent tem acesso a todas as transcrições, insights
                      e temas da pesquisa. Faça perguntas em linguagem natural.
                    </p>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2 max-w-2xl">
                    {SUGGESTED_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        onClick={() => sendMessage(prompt)}
                        className="rounded-lg border p-3 text-left text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${
                      msg.role === "user" ? "justify-end" : ""
                    }`}
                  >
                    {msg.role === "assistant" && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary">
                        <Bot className="h-3.5 w-3.5 text-primary-foreground" />
                      </div>
                    )}
                    <div
                      className={`max-w-[75%] rounded-xl px-4 py-3 text-sm ${
                        msg.role === "user"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted"
                      }`}
                    >
                      <div className="whitespace-pre-wrap">{msg.content}</div>
                    </div>
                    {msg.role === "user" && (
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary">
                        <User className="h-3.5 w-3.5" />
                      </div>
                    )}
                  </div>
                ))
              )}
              {thinking && (
                <div className="flex gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary">
                    <Bot className="h-3.5 w-3.5 text-primary-foreground" />
                  </div>
                  <div className="flex items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    Analisando os dados...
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
                  placeholder="Pergunte sobre os dados da pesquisa..."
                  rows={2}
                  className="resize-none"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                />
                <Button
                  onClick={() => sendMessage()}
                  disabled={!input.trim() || thinking}
                  size="icon"
                  className="shrink-0 self-end"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </AppLayout>
  );
}
