"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import { io, Socket } from "socket.io-client";

import dynamic from "next/dynamic";

const ParticipantVideoRoom = dynamic(
  () => import("@/components/interview/participant-video-room").then((m) => m.ParticipantVideoRoom),
  { ssr: false }
);

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";
const SOCKET_URL = API_URL.replace(/\/api$/, "");

interface Message {
  speaker: "participant" | "ai";
  text: string;
  timestamp: number;
}

interface InterviewInfo {
  interviewId: string;
  participantName: string;
  roomName: string;
  status: string;
  studyTitle: string;
  interviewMode?: "CHAT" | "VIDEO_AI" | "VIDEO_ASSISTED";
  videoMode?: boolean;
  tavusConversationId?: string;
}

export default function ParticipatePage() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<InterviewInfo | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [ended, setEnded] = useState(false);
  const [started, setStarted] = useState(false);
  const [videoCallUrl, setVideoCallUrl] = useState<string | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [assistedVideo, setAssistedVideo] = useState<{ token: string; livekitUrl: string } | null>(null);
  const [loadingAssisted, setLoadingAssisted] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!aiThinking && started && !ended) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [aiThinking, started, ended]);

  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/participate/${token}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.success) {
          setInfo(json.data);
          if (json.data.status === "COMPLETED" || json.data.status === "CANCELLED") {
            setEnded(true);
          }
        } else {
          setError(json.error || "Link inválido.");
        }
      })
      .catch(() => setError("Não foi possível conectar ao servidor."))
      .finally(() => setLoading(false));
  }, [token]);

  const connectAndStart = useCallback(() => {
    if (!info) return;

    if (socketRef.current) {
      socketRef.current.disconnect();
    }

    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });
    socketRef.current = socket;

    socket.on("ai-message", (data: { text: string; timestamp: number }) => {
      setAiThinking(false);
      setMessages((prev) => [
        ...prev,
        { speaker: "ai", text: data.text, timestamp: data.timestamp },
      ]);
    });

    socket.on("interview-history", (data: { entries: { speaker: string; text: string; timestamp: number }[] }) => {
      const mapped: Message[] = data.entries.map((e) => ({
        speaker: e.speaker === "Pulse" || e.speaker === "AI" || e.speaker === "AI Moderador" ? "ai" : "participant",
        text: e.text,
        timestamp: e.timestamp,
      }));
      setMessages(mapped);
    });

    socket.on("interview-ended", () => {
      setEnded(true);
    });


    socket.on("interview-error", (data: { error: string }) => {
      setError(data.error);
      setAiThinking(false);
    });

    socket.on("connect", () => {
      console.log("[participate] Socket connected, emitting participant-join", info.interviewId);
      socket.emit("participant-join", {
        interviewId: info.interviewId,
        roomName: info.roomName,
      });
    });

    socket.on("disconnect", (reason) => {
      console.log("[participate] Socket disconnected:", reason);
    });

    setStarted(true);
  }, [info]);

  const sendMessage = () => {
    if (!input.trim() || !socketRef.current || !info || aiThinking || ended) return;

    const text = input.trim();
    setInput("");
    setAiThinking(true);

    setMessages((prev) => [
      ...prev,
      { speaker: "participant", text, timestamp: Date.now() },
    ]);

    socketRef.current.emit("participant-speech", {
      interviewId: info.interviewId,
      roomName: info.roomName,
      text,
    });
  };

  const startVideoCall = async () => {
    if (!info) return;
    setLoadingVideo(true);
    try {
      const res = await fetch(`${API_URL}/tavus/start-participant-video`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interviewId: info.interviewId }),
      });
      const json = await res.json();
      if (json.success && json.data?.conversationUrl) {
        setVideoCallUrl(json.data.conversationUrl);
        setStarted(true);
      } else {
        setError(json.error || "Não foi possível conectar à videochamada.");
      }
    } catch {
      setError("Erro ao conectar à videochamada.");
    } finally {
      setLoadingVideo(false);
    }
  };

  const joinAssistedCall = async () => {
    if (!info) return;
    setLoadingAssisted(true);
    try {
      const res = await fetch(`${API_URL}/livekit/join-assisted`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interviewId: info.interviewId }),
      });
      const json = await res.json();
      if (json.success && json.data?.token) {
        setAssistedVideo({
          token: json.data.token,
          livekitUrl: json.data.livekitUrl,
        });
        setStarted(true);
      } else {
        setError(json.error || "Sala de vídeo ainda não foi criada. Aguarde o pesquisador iniciar.");
      }
    } catch {
      setError("Erro ao entrar na videochamada.");
    } finally {
      setLoadingAssisted(false);
    }
  };

  const endInterview = () => {
    if (!socketRef.current || !info) return;
    socketRef.current.emit("participant-end", {
      interviewId: info.interviewId,
      roomName: info.roomName,
    });
  };

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
          <p className="text-gray-500">Carregando...</p>
        </div>
      </div>
    );
  }

  if (error && !info) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50 p-4">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
            <svg className="h-8 w-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
          <h1 className="mb-2 text-xl font-semibold text-gray-900">Link inválido</h1>
          <p className="text-gray-500">{error}</p>
        </div>
      </div>
    );
  }

  if (ended) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-green-50 p-4">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow-lg">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
            <svg className="h-8 w-8 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h1 className="mb-2 text-xl font-semibold text-gray-900">Entrevista concluída!</h1>
          <p className="mb-4 text-gray-500">
            Muito obrigado pela sua participação, {info?.participantName}. Suas respostas são muito valiosas para nós.
          </p>
          
        </div>
      </div>
    );
  }

  const interviewMode = info?.interviewMode || "CHAT";

  const modeConfig = {
    CHAT: {
      icon: (
        <svg className="h-10 w-10 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
        </svg>
      ),
      bgColor: "bg-blue-100",
      title: "Entrevista por Chat",
      description: "Esta entrevista será conduzida por texto com uma IA especializada em pesquisa qualitativa.",
      instructions: [
        "Você irá conversar por texto com a IA.",
        "Não existem respostas certas ou erradas — queremos ouvir sua experiência real.",
        "A conversa dura aproximadamente 15-30 minutos.",
        "Quando quiser finalizar, clique no botão \"Encerrar Entrevista\" no topo da tela.",
      ],
      buttonText: "Iniciar Chat",
      buttonClass: "bg-blue-600 hover:bg-blue-700 active:bg-blue-800",
      loadingText: "Conectando...",
      action: connectAndStart,
      isLoading: false,
    },
    VIDEO_AI: {
      icon: (
        <svg className="h-10 w-10 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
        </svg>
      ),
      bgColor: "bg-green-100",
      title: "Entrevista por Vídeo com IA",
      description: "Esta entrevista será conduzida por uma IA via videochamada. Você conversará com um avatar inteligente.",
      instructions: [
        "Certifique-se de que sua câmera e microfone estejam funcionando.",
        "A IA vai conduzir a conversa de forma natural — responda como se estivesse conversando com uma pessoa.",
        "A sessão dura aproximadamente 15-30 minutos.",
        "Quando quiser finalizar, clique em \"Encerrar Entrevista\".",
      ],
      buttonText: "Iniciar Videochamada",
      buttonClass: "bg-green-600 hover:bg-green-700 active:bg-green-800",
      loadingText: "Preparando videochamada...",
      action: startVideoCall,
      isLoading: loadingVideo,
    },
    VIDEO_ASSISTED: {
      icon: (
        <svg className="h-10 w-10 text-violet-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
      bgColor: "bg-violet-100",
      title: "Entrevista por Vídeo com Pesquisador",
      description: "Esta entrevista será por videochamada com um pesquisador.",
      instructions: [
        "Certifique-se de que sua câmera e microfone estejam funcionando.",
        "Um pesquisador irá conduzir a conversa.",
        "A sessão dura aproximadamente 20-40 minutos.",
        "Aguarde o pesquisador iniciar a sala antes de entrar.",
      ],
      buttonText: "Entrar na Videochamada",
      buttonClass: "bg-violet-600 hover:bg-violet-700 active:bg-violet-800",
      loadingText: "Entrando na sala...",
      action: joinAssistedCall,
      isLoading: loadingAssisted,
    },
  };

  const mode = modeConfig[interviewMode];

  if (!started) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50 p-4">
        <div className="max-w-lg rounded-2xl bg-white p-8 text-center shadow-lg">
          <div className={`mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full ${mode.bgColor}`}>
            {mode.icon}
          </div>
          <h1 className="mb-2 text-2xl font-bold text-gray-900">
            Olá, {info?.participantName}!
          </h1>
          <p className="mb-1 text-gray-500">
            Você foi convidado(a) para participar da pesquisa:
          </p>
          <p className="mb-4 text-lg font-medium text-blue-700">
            {info?.studyTitle}
          </p>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-1.5 text-sm font-medium text-gray-700">
            {mode.icon && <span className="scale-50">{mode.icon}</span>}
            {mode.title}
          </div>
          <p className="mb-4 text-sm text-gray-500">{mode.description}</p>
          <div className="mb-6 space-y-2 rounded-xl bg-slate-50 p-4 text-left text-sm text-gray-600">
            {mode.instructions.map((instruction, i) => (
              <p key={i} className={i === mode.instructions.length - 1 ? "font-medium text-gray-700" : ""}>
                {instruction}
              </p>
            ))}
          </div>
          {error && (
            <div className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</div>
          )}
          <button
            onClick={mode.action}
            disabled={mode.isLoading}
            className={`w-full rounded-xl px-6 py-3.5 text-lg font-medium text-white transition-colors disabled:opacity-50 flex items-center justify-center gap-2 ${mode.buttonClass}`}
          >
            {mode.isLoading ? (
              <>
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                {mode.loadingText}
              </>
            ) : (
              mode.buttonText
            )}
          </button>
        </div>
      </div>
    );
  }

  if (assistedVideo) {
    return (
      <ParticipantVideoRoom
        token={assistedVideo.token}
        livekitUrl={assistedVideo.livekitUrl}
        studyTitle={info?.studyTitle || ""}
        onEnd={() => setEnded(true)}
      />
    );
  }

  if (videoCallUrl) {
    return (
      <div className="flex min-h-screen flex-col bg-gray-900">
        <header className="border-b border-gray-700 bg-gray-800 px-4 py-3">
          <div className="mx-auto flex max-w-4xl items-center justify-between">
            <div>
              <h1 className="text-sm font-semibold text-white">Kit-Pulse</h1>
              <p className="text-xs text-gray-400">{info?.studyTitle}</p>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-xs text-gray-400 hidden sm:block">Clique em "Encerrar" quando quiser finalizar</p>
              <button
                onClick={() => setEnded(true)}
                className="rounded-lg border border-red-500/50 bg-red-500/20 px-4 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/30"
              >
                Encerrar Entrevista
              </button>
            </div>
          </div>
        </header>
        <div className="flex-1 p-2 sm:p-4">
          <div className="mx-auto h-full max-w-4xl overflow-hidden rounded-xl">
            <iframe
              src={videoCallUrl}
              allow="camera;microphone;display-capture"
              style={{ width: "100%", height: "100%", border: "none", minHeight: "calc(100vh - 80px)" }}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Header */}
      <header className="border-b bg-white/80 px-4 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <div>
            <h1 className="text-sm font-semibold text-gray-900">Kit-Pulse</h1>
            <p className="text-xs text-gray-500">{info?.studyTitle}</p>
          </div>
          <button
            onClick={endInterview}
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 transition-colors hover:bg-red-100"
          >
            Encerrar
          </button>
        </div>
      </header>

      {/* Chat */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="mx-auto max-w-2xl space-y-4">
          {error && (
            <div className="rounded-lg bg-red-50 p-3 text-center text-sm text-red-600">
              {error}
            </div>
          )}

          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.speaker === "participant" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                  msg.speaker === "participant"
                    ? "bg-blue-600 text-white"
                    : "bg-white text-gray-800 shadow-sm"
                }`}
              >
                {msg.speaker === "ai" && (
                  <p className="mb-1 text-xs font-medium text-blue-600">Pulse</p>
                )}
                <p className="whitespace-pre-wrap text-sm leading-relaxed">{msg.text}</p>
              </div>
            </div>
          ))}

          {aiThinking && (
            <div className="flex justify-start">
              <div className="rounded-2xl bg-white px-4 py-3 shadow-sm">
                <p className="mb-1 text-xs font-medium text-blue-600">Pulse</p>
                <div className="flex items-center gap-1">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: "0ms" }} />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: "150ms" }} />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-gray-400" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input */}
      <div className="border-t bg-white/80 px-4 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-2xl gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                sendMessage();
              }
            }}
            placeholder={aiThinking ? "Aguardando resposta..." : "Digite sua resposta..."}
            className="flex-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm outline-none transition-colors placeholder:text-gray-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
            autoFocus
          />
          <button
            onClick={sendMessage}
            disabled={!input.trim() || aiThinking}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white transition-colors hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400"
          >
            <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
