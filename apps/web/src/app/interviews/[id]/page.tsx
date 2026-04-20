"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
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
  ArrowLeft,
  Play,
  Square,
  Send,
  Video,
  VideoOff,
  Mic,
  MicOff,
  MessageSquare,
  FileText,
  Lightbulb,
  Loader2,
  CheckCircle2,
  BookOpen,
  Upload,
  X,
  Plus,
  EyeOff,
  Eye,
} from "lucide-react";
import Link from "next/link";
import { AssistedVideoRoom } from "@/components/interview/assisted-video-room";
import { ObserverVideoRoom } from "@/components/interview/observer-video-room";
import { useAuth } from "@/lib/auth-context";

interface AssistedData {
  token: string;
  livekitUrl: string;
  roomName: string;
  study: {
    title: string;
    objective: string;
    guideQuestions: string[];
  };
}

interface ObserverData {
  token: string;
  livekitUrl: string;
  roomName: string;
  study: {
    title: string;
    objective: string;
    guideQuestions: string[];
  };
  participantName: string;
}

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
}

interface InterviewDetail {
  id: string;
  studyId: string;
  participantName: string;
  status: string;
  roomName: string;
  inviteToken?: string;
  observerToken?: string;
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  duration?: number;
  notes?: string;
  videoMode?: boolean;
  tavusConversationId?: string;
  interviewMode?: string;
  study: { id: string; title: string; objective?: string };
  transcript?: {
    id: string;
    fullText?: string;
    segments: {
      id: string;
      speaker: string;
      text: string;
      startTime: number;
      endTime: number;
    }[];
  };
  insights: { id: string; title: string; content: string; sentiment?: string }[];
}

export default function InterviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const isAdmin = user?.role === "ADMIN";
  const [interview, setInterview] = useState<InterviewDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [isLive, setIsLive] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [inputText, setInputText] = useState("");
  const [aiThinking, setAiThinking] = useState(false);
  const [synthesizing, setSynthesizing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [postStatus, setPostStatus] = useState<{ status: string; message: string } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [videoCallUrl, setVideoCallUrl] = useState<string | null>(null);
  const [startingVideo, setStartingVideo] = useState(false);
  const [endingVideo, setEndingVideo] = useState(false);
  const [assistedData, setAssistedData] = useState<AssistedData | null>(null);
  const [startingAssisted, setStartingAssisted] = useState(false);
  const [observerData, setObserverData] = useState<ObserverData | null>(null);
  const [startingObserver, setStartingObserver] = useState(false);
  const [showGuideDialog, setShowGuideDialog] = useState(false);
  const [customGuide, setCustomGuide] = useState<string[]>([]);
  const [guideInput, setGuideInput] = useState("");
  const [uploadingGuide, setUploadingGuide] = useState(false);
  const guideFileRef = useRef<HTMLInputElement>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<any>(null);

  const inviteUrl = interview?.inviteToken
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/participate/${interview.inviteToken}`
    : null;

  const observerUrl = interview?.observerToken
    ? `${typeof window !== "undefined" ? window.location.origin : ""}/observe/${interview.observerToken}`
    : null;

  const [observerLinkCopied, setObserverLinkCopied] = useState(false);

  useEffect(() => {
    if (!id) return;
    api
      .get<{ data: InterviewDetail }>(`/interviews/${id}`)
      .then((res) => setInterview(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

  const connectSocket = useCallback(async () => {
    const { io } = await import("socket.io-client");
    const socketUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api").replace(/\/api\/?$/, "");
    const socket = io(socketUrl);
    socketRef.current = socket;

    socket.on("ai-message", (data: { text: string; timestamp: number }) => {
      setTranscript((prev) => [
        ...prev,
        { speaker: "AI Moderador", text: data.text, timestamp: data.timestamp },
      ]);
      setAiThinking(false);
      setErrorMsg(null);
    });

    socket.on("interview-history", (data: { entries: TranscriptEntry[] }) => {
      setTranscript(
        data.entries.map((e) => ({
          speaker: e.speaker === "Participant" ? interview?.participantName || "Participante" : e.speaker,
          text: e.text,
          timestamp: e.timestamp,
        }))
      );
    });

    socket.on("interview-ended", () => {
      setIsLive(false);
      setPostStatus({ status: "saving", message: "Salvando transcrição..." });
    });

    socket.on("interview-status", (data: { status: string; message: string }) => {
      setPostStatus(data);
      if (data.status === "insights-ready") {
        setTimeout(() => {
          if (interview) {
            api
              .get<{ data: InterviewDetail }>(`/interviews/${interview.id}`)
              .then((res) => setInterview(res.data))
              .catch(console.error);
          }
        }, 1000);
      }
    });

    socket.on("interview-error", (data: { error: string }) => {
      console.error("Interview error:", data.error);
      setAiThinking(false);
      setErrorMsg(data.error);
    });

    socket.on("transcript-update", (data: { speaker: string; text: string }) => {
      setTranscript((prev) => [
        ...prev,
        { speaker: data.speaker, text: data.text, timestamp: Date.now() },
      ]);
    });

    return socket;
  }, [interview]);

  const startInterview = async () => {
    if (!interview) return;

    const socket = await connectSocket();
    socket.emit("start-interview", {
      interviewId: interview.id,
      roomName: interview.roomName,
    });
    socket.emit("join-interview", interview.roomName);
    setIsLive(true);
  };

  const resumeInterview = async () => {
    if (!interview) return;

    const socket = await connectSocket();
    socket.emit("resume-interview", {
      interviewId: interview.id,
      roomName: interview.roomName,
    });
    socket.emit("join-interview", interview.roomName);
    setIsLive(true);
  };

  const observeInterview = async () => {
    if (!interview) return;

    const socket = await connectSocket();
    socket.emit("join-interview", interview.roomName);
    setIsLive(true);
  };

  const sendMessage = () => {
    if (!inputText.trim() || !socketRef.current || !interview) return;

    const text = inputText.trim();
    setInputText("");
    setAiThinking(true);

    setTranscript((prev) => [
      ...prev,
      { speaker: interview.participantName, text, timestamp: Date.now() },
    ]);

    socketRef.current.emit("participant-speech", {
      interviewId: interview.id,
      roomName: interview.roomName,
      text,
    });
  };

  const endInterview = () => {
    if (!socketRef.current || !interview) return;

    socketRef.current.emit("end-interview", {
      interviewId: interview.id,
      roomName: interview.roomName,
    });
  };

  const [finishing, setFinishing] = useState(false);

  const finishInterview = async () => {
    if (!interview) return;
    setFinishing(true);
    try {
      await api.patch(`/interviews/${interview.id}/status`, { status: "COMPLETED" });
      const res = await api.get<{ data: InterviewDetail }>(`/interviews/${interview.id}`);
      setInterview(res.data);

      try {
        setPostStatus({ status: "extracting-insights", message: "Extraindo insights automaticamente..." });
        await api.post("/ai/synthesize", { interviewId: interview.id });
        const updated = await api.get<{ data: InterviewDetail }>(`/interviews/${interview.id}`);
        setInterview(updated.data);
        setPostStatus({ status: "insights-ready", message: "Insights extraídos com sucesso!" });
      } catch {
        setPostStatus({ status: "insights-failed", message: "Entrevista finalizada. Insights podem ser gerados manualmente." });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Erro ao finalizar entrevista";
      setErrorMsg(msg);
    } finally {
      setFinishing(false);
    }
  };

  const handleSynthesize = async () => {
    if (!interview) return;
    setSynthesizing(true);
    try {
      await api.post("/ai/synthesize", { interviewId: interview.id });
      const res = await api.get<{ data: InterviewDetail }>(`/interviews/${interview.id}`);
      setInterview(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setSynthesizing(false);
    }
  };

  const handleGuideFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGuide(true);

    try {
      const text = await file.text();
      const lines = text
        .split(/\n/)
        .map((l) => l.trim())
        .filter((l) => l.length > 5)
        .filter((l) => /[?:]/.test(l) || /^\d+[.)\-]/.test(l) || l.length > 15);

      const cleaned = lines.map((l) => l.replace(/^\d+[.)\-\s]+/, "").trim());
      if (cleaned.length > 0) {
        setCustomGuide((prev) => [...prev, ...cleaned]);
      } else {
        const paragraphs = text.split(/\n\n+/).map((p) => p.trim()).filter((p) => p.length > 10);
        setCustomGuide((prev) => [...prev, ...paragraphs]);
      }
    } catch {
      setCustomGuide((prev) => [...prev]);
    } finally {
      setUploadingGuide(false);
      if (guideFileRef.current) guideFileRef.current.value = "";
    }
  };

  const addGuideQuestion = () => {
    const text = guideInput.trim();
    if (!text) return;
    setCustomGuide((prev) => [...prev, text]);
    setGuideInput("");
  };

  const removeGuideQuestion = (index: number) => {
    setCustomGuide((prev) => prev.filter((_, i) => i !== index));
  };

  const startAssistedInterview = async () => {
    if (!interview) return;
    setStartingAssisted(true);
    setShowGuideDialog(false);
    setErrorMsg(null);
    try {
      const payload: Record<string, unknown> = { interviewId: interview.id };
      if (customGuide.length > 0) {
        payload.customGuideQuestions = customGuide;
      }

      const res = await api.post<{
        success: boolean;
        data: AssistedData;
        error?: string;
      }>("/livekit/start-assisted", payload);

      if (res.success && res.data) {
        setAssistedData(res.data);
        setInterview((prev) =>
          prev ? { ...prev, videoMode: true, status: "IN_PROGRESS" } : prev
        );
      } else {
        setErrorMsg(res.error || "Falha ao iniciar entrevista assistida");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao iniciar entrevista assistida");
    } finally {
      setStartingAssisted(false);
    }
  };

  const startObserving = async () => {
    if (!interview) return;
    setStartingObserver(true);
    setErrorMsg(null);
    try {
      const res = await api.post<{
        success: boolean;
        data: ObserverData;
        error?: string;
      }>("/livekit/observe", { interviewId: interview.id });

      if (res.success && res.data) {
        setObserverData(res.data);
      } else {
        setErrorMsg(res.error || "Falha ao iniciar observação");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao iniciar observação");
    } finally {
      setStartingObserver(false);
    }
  };

  const startVideoInterview = async () => {
    if (!interview) return;
    setStartingVideo(true);
    setErrorMsg(null);
    try {
      const res = await api.post<{
        success: boolean;
        data: { conversationId: string; conversationUrl: string };
        error?: string;
      }>("/tavus/start-video-interview", { interviewId: interview.id });

      if (res.success && res.data) {
        setVideoCallUrl(res.data.conversationUrl);
        setInterview((prev) =>
          prev ? { ...prev, videoMode: true, tavusConversationId: res.data.conversationId, status: "IN_PROGRESS" } : prev
        );
      } else {
        setErrorMsg(res.error || "Falha ao iniciar entrevista por vídeo");
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao iniciar entrevista por vídeo");
    } finally {
      setStartingVideo(false);
    }
  };

  const endVideoInterview = async () => {
    if (!interview) return;
    setEndingVideo(true);
    try {
      await api.post("/tavus/end-video-interview", { interviewId: interview.id });
      setVideoCallUrl(null);

      const res = await api.get<{ data: InterviewDetail }>(`/interviews/${interview.id}`);
      setInterview(res.data);

      setPostStatus({ status: "saving", message: "Salvando transcrição da videochamada..." });

      try {
        setPostStatus({ status: "extracting-insights", message: "Extraindo insights automaticamente..." });
        await api.post("/ai/synthesize", { interviewId: interview.id });
        const updated = await api.get<{ data: InterviewDetail }>(`/interviews/${interview.id}`);
        setInterview(updated.data);
        setPostStatus({ status: "insights-ready", message: "Insights extraídos com sucesso!" });
      } catch {
        setPostStatus({ status: "insights-failed", message: "Entrevista finalizada. Insights podem ser gerados manualmente." });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Erro ao encerrar videochamada");
    } finally {
      setEndingVideo(false);
    }
  };

  const resumeVideoCall = async () => {
    if (!interview?.tavusConversationId) return;
    setStartingVideo(true);
    setErrorMsg(null);
    try {
      const res = await api.get<{
        success: boolean;
        data: { conversationUrl: string; status: string };
      }>(`/tavus/conversation-status/${interview.id}`);

      if (res.success && res.data?.conversationUrl) {
        setVideoCallUrl(res.data.conversationUrl);
      } else {
        setErrorMsg("Videochamada não disponível. Inicie uma nova.");
      }
    } catch {
      setErrorMsg("Não foi possível reconectar à videochamada.");
    } finally {
      setStartingVideo(false);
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

  if (!interview) {
    return (
      <AppLayout>
        <div className="text-center py-12">
          <p className="text-muted-foreground">Entrevista não encontrada.</p>
        </div>
      </AppLayout>
    );
  }

  const isCompleted = interview.status === "COMPLETED";
  const hasTranscript = interview.transcript?.segments && interview.transcript.segments.length > 0;

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/studies/${interview.studyId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">
                Entrevista com {interview.participantName}
              </h1>
              <p className="text-sm text-muted-foreground">{interview.study.title}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {interview.interviewMode && (
              <Badge variant="outline" className="text-xs">
                {interview.interviewMode === "CHAT" && "Chat"}
                {interview.interviewMode === "VIDEO_AI" && "Vídeo IA"}
                {interview.interviewMode === "VIDEO_ASSISTED" && "Vídeo Assistida"}
              </Badge>
            )}
            <Badge
              variant={
                interview.status === "IN_PROGRESS" || isLive
                  ? "success"
                  : interview.status === "COMPLETED"
                    ? "default"
                    : "secondary"
              }
            >
              {isLive ? "Ao vivo" : INTERVIEW_STATUS_LABELS[interview.status]}
            </Badge>
          </div>
        </div>

        {errorMsg && !isLive && (
          <Card className="border-destructive bg-destructive/5">
            <CardContent className="flex items-start gap-3 p-4">
              <span className="text-destructive font-medium text-sm">{errorMsg}</span>
              <button className="ml-auto text-xs underline text-muted-foreground" onClick={() => setErrorMsg(null)}>
                fechar
              </button>
            </CardContent>
          </Card>
        )}

        {!isLive && !isCompleted && inviteUrl && (
          <Card className="border-blue-200 bg-blue-50/50">
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-100">
                <Send className="h-5 w-5 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-blue-900">Link de Convite para o Participante</p>
                <p className="truncate text-xs text-blue-600">{inviteUrl}</p>
              </div>
              <Button
                size="sm"
                variant={linkCopied ? "default" : "outline"}
                onClick={() => {
                  navigator.clipboard.writeText(inviteUrl);
                  setLinkCopied(true);
                  setTimeout(() => setLinkCopied(false), 2000);
                }}
                className={linkCopied ? "bg-green-600 hover:bg-green-700" : ""}
              >
                {linkCopied ? "Copiado!" : "Copiar Link"}
              </Button>
            </CardContent>
          </Card>
        )}

        {!isCompleted && observerUrl && isAdmin && (
          <Card className="border-violet-200 bg-violet-50/50">
            <CardContent className="flex items-center gap-4 p-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100">
                <Eye className="h-5 w-5 text-violet-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-violet-900">Link de Observação (invisível)</p>
                <p className="text-xs text-violet-600">Quem acessar esse link assiste a entrevista sem ser visto.</p>
                <p className="truncate text-xs text-violet-400 mt-0.5">{observerUrl}</p>
              </div>
              <Button
                size="sm"
                variant={observerLinkCopied ? "default" : "outline"}
                onClick={() => {
                  navigator.clipboard.writeText(observerUrl);
                  setObserverLinkCopied(true);
                  setTimeout(() => setObserverLinkCopied(false), 2000);
                }}
                className={observerLinkCopied ? "bg-green-600 hover:bg-green-700" : ""}
              >
                {observerLinkCopied ? "Copiado!" : "Copiar Link"}
              </Button>
            </CardContent>
          </Card>
        )}

        {assistedData && (
          <AssistedVideoRoom
            token={assistedData.token}
            livekitUrl={assistedData.livekitUrl}
            roomName={assistedData.roomName}
            interviewId={interview.id}
            studyTitle={assistedData.study.title}
            studyObjective={assistedData.study.objective || ""}
            guideQuestions={assistedData.study.guideQuestions}
            participantName={interview.participantName}
            onEnd={async () => {
              setAssistedData(null);
              const res = await api.get<{ data: InterviewDetail }>(`/interviews/${interview.id}`);
              setInterview(res.data);
            }}
          />
        )}

        {observerData && !assistedData && (
          <ObserverVideoRoom
            token={observerData.token}
            livekitUrl={observerData.livekitUrl}
            roomName={observerData.roomName}
            interviewId={interview.id}
            studyTitle={observerData.study.title}
            studyObjective={observerData.study.objective || ""}
            guideQuestions={observerData.study.guideQuestions}
            participantName={observerData.participantName}
            onLeave={() => setObserverData(null)}
          />
        )}

        {videoCallUrl && !assistedData && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Video className="h-4 w-4 text-green-600" />
                Entrevista por Vídeo — Ao Vivo
              </CardTitle>
              <Button
                variant="destructive"
                size="sm"
                onClick={endVideoInterview}
                disabled={endingVideo}
              >
                {endingVideo ? (
                  <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                ) : (
                  <Square className="mr-2 h-3 w-3" />
                )}
                {endingVideo ? "Encerrando..." : "Encerrar Videochamada"}
              </Button>
            </CardHeader>
            <CardContent>
              <div className="overflow-hidden rounded-lg border bg-black" style={{ aspectRatio: "16/9" }}>
                <iframe
                  src={videoCallUrl}
                  allow="camera;microphone;display-capture"
                  style={{ width: "100%", height: "100%", border: "none" }}
                />
              </div>
              <p className="mt-2 text-xs text-muted-foreground text-center">
                A IA está conduzindo a entrevista por vídeo. A transcrição será salva automaticamente ao encerrar.
              </p>
            </CardContent>
          </Card>
        )}

        {!isLive && !isCompleted && !videoCallUrl && !assistedData && !observerData && (() => {
          const studyMode = interview.interviewMode || "CHAT";
          const modeLabel = studyMode === "CHAT" ? "Chat (Texto)" : studyMode === "VIDEO_AI" ? "Vídeo IA (Avatar)" : "Vídeo Assistida (Você + IA)";
          const ModeIcon = studyMode === "CHAT" ? MessageSquare : Video;

          return (
            <Card className="flex flex-col items-center justify-center py-12">
              <ModeIcon className="mb-4 h-16 w-16 text-primary/50" />
              <h3 className="text-xl font-semibold">
                {interview.status === "IN_PROGRESS" && interview.tavusConversationId
                  ? "Videochamada em Andamento"
                  : interview.status === "IN_PROGRESS"
                    ? "Retomar Entrevista"
                    : "Iniciar Entrevista"}
              </h3>
              <p className="mb-2 text-sm font-medium text-primary">
                Formato definido: {modeLabel}
              </p>
              <p className="mb-6 max-w-md text-center text-sm text-muted-foreground">
                {interview.status === "IN_PROGRESS" && interview.tavusConversationId
                  ? "Uma videochamada foi iniciada para esta entrevista. Você pode reconectar ou encerrar."
                  : interview.status === "IN_PROGRESS"
                    ? "Esta entrevista foi interrompida. Você pode retomá-la de onde parou."
                    : studyMode === "CHAT"
                      ? "A IA vai moderar a entrevista por texto com o participante."
                      : studyMode === "VIDEO_AI"
                        ? "O avatar IA vai conduzir a entrevista por vídeo com o participante."
                        : "Você + IA + Participante em videochamada ao vivo."}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {interview.status === "IN_PROGRESS" && interview.tavusConversationId ? (
                  <>
                    <Button size="lg" onClick={resumeVideoCall} disabled={startingVideo}>
                      {startingVideo ? (
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      ) : (
                        <Video className="mr-2 h-5 w-5" />
                      )}
                      Reconectar Videochamada
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      onClick={endVideoInterview}
                      disabled={endingVideo}
                    >
                      {endingVideo ? (
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="mr-2 h-5 w-5" />
                      )}
                      {endingVideo ? "Encerrando..." : "Finalizar Entrevista"}
                    </Button>
                  </>
                ) : (
                  <>
                    {studyMode === "VIDEO_AI" && (
                      <Button
                        size="lg"
                        onClick={startVideoInterview}
                        disabled={startingVideo}
                        className="bg-green-600 hover:bg-green-700"
                      >
                        {startingVideo ? (
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        ) : (
                          <Video className="mr-2 h-5 w-5" />
                        )}
                        {startingVideo ? "Preparando..." : "Iniciar Vídeo IA"}
                      </Button>
                    )}
                    {studyMode === "VIDEO_ASSISTED" && (
                      <Button
                        size="lg"
                        onClick={() => setShowGuideDialog(true)}
                        disabled={startingAssisted}
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        {startingAssisted ? (
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        ) : (
                          <Video className="mr-2 h-5 w-5" />
                        )}
                        {startingAssisted ? "Preparando..." : "Iniciar Vídeo Assistida"}
                      </Button>
                    )}
                    {studyMode === "CHAT" && (
                      <>
                        {interview.status === "IN_PROGRESS" ? (
                          <Button size="lg" onClick={resumeInterview}>
                            <Play className="mr-2 h-5 w-5" />
                            Retomar Chat
                          </Button>
                        ) : (
                          <Button size="lg" onClick={startInterview}>
                            <MessageSquare className="mr-2 h-5 w-5" />
                            Iniciar Chat
                          </Button>
                        )}
                      </>
                    )}
                    {(studyMode === "VIDEO_AI" || studyMode === "VIDEO_ASSISTED") && isAdmin && (
                      <Button
                        size="lg"
                        onClick={startObserving}
                        disabled={startingObserver}
                        variant="outline"
                        className="border-violet-300 text-violet-700 hover:bg-violet-50"
                      >
                        {startingObserver ? (
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        ) : (
                          <EyeOff className="mr-2 h-5 w-5" />
                        )}
                        {startingObserver ? "Conectando..." : "Monitorar (Oculto)"}
                      </Button>
                    )}
                    {interview.status === "IN_PROGRESS" && (
                      <Button
                        size="lg"
                        variant="ghost"
                        onClick={finishInterview}
                        disabled={finishing}
                      >
                        {finishing ? (
                          <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="mr-2 h-5 w-5" />
                        )}
                        {finishing ? "Finalizando..." : "Finalizar Entrevista"}
                      </Button>
                    )}
                  </>
                )}
              </div>
            </Card>
          );
        })()}

        {isLive && (
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MessageSquare className="h-4 w-4" />
                    Entrevista ao Vivo
                  </CardTitle>
                  <Button variant="destructive" size="sm" onClick={endInterview}>
                    <Square className="mr-2 h-3 w-3" />
                    Encerrar
                  </Button>
                </CardHeader>
                <CardContent>
                  {errorMsg && (
                    <div className="mb-3 rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                      {errorMsg}
                      <button className="ml-2 underline" onClick={() => setErrorMsg(null)}>
                        fechar
                      </button>
                    </div>
                  )}
                  <div className="h-[400px] overflow-y-auto space-y-3 rounded-lg border bg-muted/20 p-4">
                    {transcript.map((entry, i) => (
                      <div
                        key={i}
                        className={`flex flex-col ${
                          entry.speaker === "AI Moderador"
                            ? "items-start"
                            : "items-end"
                        }`}
                      >
                        <span className="mb-1 text-xs font-medium text-muted-foreground">
                          {entry.speaker}
                        </span>
                        <div
                          className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm ${
                            entry.speaker === "AI Moderador"
                              ? "bg-primary/10 text-foreground"
                              : "bg-primary text-primary-foreground"
                          }`}
                        >
                          {entry.text}
                        </div>
                      </div>
                    ))}
                    {aiThinking && (
                      <div className="flex items-start">
                        <div className="flex items-center gap-2 rounded-xl bg-primary/10 px-4 py-2.5 text-sm text-muted-foreground">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          AI está pensando...
                        </div>
                      </div>
                    )}
                    <div ref={transcriptEndRef} />
                  </div>

                  <div className="mt-3 flex gap-2">
                    <Textarea
                      value={inputText}
                      onChange={(e) => setInputText(e.target.value)}
                      placeholder="Simule a resposta do participante..."
                      rows={2}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          sendMessage();
                        }
                      }}
                    />
                    <Button
                      onClick={sendMessage}
                      disabled={!inputText.trim() || aiThinking}
                      size="icon"
                      className="shrink-0 self-end"
                    >
                      <Send className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="space-y-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Informações</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Participante</span>
                    <span className="font-medium">{interview.participantName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Mensagens</span>
                    <span className="font-medium">{transcript.length}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <FileText className="h-4 w-4" />
                    Transcrição
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="max-h-[300px] overflow-y-auto space-y-1 text-xs">
                    {transcript.map((entry, i) => (
                      <p key={i}>
                        <span className="font-semibold">[{entry.speaker}]:</span>{" "}
                        {entry.text}
                      </p>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {postStatus && !isLive && (
          <Card className="border-primary/30">
            <CardContent className="flex items-center gap-4 p-4">
              {postStatus.status === "extracting-insights" && (
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              )}
              {postStatus.status === "insights-ready" && (
                <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              )}
              {postStatus.status === "insights-failed" && (
                <Lightbulb className="h-5 w-5 text-yellow-500" />
              )}
              {postStatus.status === "saving" && (
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              )}
              <div className="flex-1">
                <p className="text-sm font-medium">{postStatus.message}</p>
                {postStatus.status === "insights-ready" && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Os insights foram salvos automaticamente na pesquisa.
                  </p>
                )}
              </div>
              {postStatus.status === "insights-ready" && interview && (
                <div className="flex gap-2">
                  <Link href={`/studies/${interview.studyId}`}>
                    <Button size="sm" variant="outline">
                      <Lightbulb className="mr-2 h-3 w-3" />
                      Ver Insights
                    </Button>
                  </Link>
                  <Link href={`/studies/${interview.studyId}/stories`}>
                    <Button size="sm">
                      <BookOpen className="mr-2 h-3 w-3" />
                      Criar Story
                    </Button>
                  </Link>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {isCompleted && !isLive && (
          <div className="space-y-4">
            <Card className="flex items-center justify-between p-4">
              <p className="text-sm text-muted-foreground">
                Deseja continuar a conversa com o participante?
              </p>
              <Button variant="outline" size="sm" onClick={resumeInterview}>
                <Play className="mr-2 h-4 w-4" />
                Retomar Entrevista
              </Button>
            </Card>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Detalhes</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {interview.startedAt && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Iniciada em</span>
                      <span>{formatDateTime(interview.startedAt)}</span>
                    </div>
                  )}
                  {interview.endedAt && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Finalizada em</span>
                      <span>{formatDateTime(interview.endedAt)}</span>
                    </div>
                  )}
                  {interview.duration && (
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Duração</span>
                      <span>{Math.round(interview.duration / 60)} min</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center justify-between text-base">
                    <span className="flex items-center gap-2">
                      <Lightbulb className="h-4 w-4" />
                      Insights
                    </span>
                    {hasTranscript && interview.insights.length === 0 && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={handleSynthesize}
                        disabled={synthesizing}
                      >
                        {synthesizing ? (
                          <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                        ) : (
                          <Lightbulb className="mr-2 h-3 w-3" />
                        )}
                        Gerar Insights
                      </Button>
                    )}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {interview.insights.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {hasTranscript
                        ? "Clique em 'Gerar Insights' para sintetizar a entrevista."
                        : "Sem transcrição disponível."}
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {interview.insights.map((insight) => (
                        <div key={insight.id} className="rounded-lg border p-3">
                          <p className="text-sm font-medium">{insight.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
                            {insight.content}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {hasTranscript && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4" />
                    Transcrição Completa
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="max-h-[500px] overflow-y-auto space-y-2">
                    {interview.transcript!.segments.map((segment) => (
                      <div key={segment.id} className="flex gap-3">
                        <Badge
                          variant={segment.speaker === "AI" ? "outline" : "secondary"}
                          className="shrink-0 self-start"
                        >
                          {segment.speaker}
                        </Badge>
                        <p className="text-sm">{segment.text}</p>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
      {/* Guide Upload Dialog */}
      <Dialog open={showGuideDialog} onOpenChange={setShowGuideDialog}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-blue-600" />
              Preparar Entrevista Assistida
            </DialogTitle>
            <DialogDescription>
              Você pode subir seu próprio roteiro de perguntas ou adicionar manualmente.
              Se não adicionar nada, o guia gerado pela IA da pesquisa será usado.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Upload file */}
            <div>
              <input
                ref={guideFileRef}
                type="file"
                accept=".txt,.pdf,.md,.csv,.docx"
                className="hidden"
                onChange={handleGuideFileUpload}
              />
              <Button
                variant="outline"
                className="w-full"
                onClick={() => guideFileRef.current?.click()}
                disabled={uploadingGuide}
              >
                {uploadingGuide ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Upload className="mr-2 h-4 w-4" />
                )}
                {uploadingGuide ? "Processando arquivo..." : "Importar roteiro (TXT, PDF, MD)"}
              </Button>
            </div>

            {/* Manual input */}
            <div className="flex gap-2">
              <Textarea
                value={guideInput}
                onChange={(e) => setGuideInput(e.target.value)}
                placeholder="Digite uma pergunta ou tópico do seu roteiro..."
                rows={2}
                className="text-sm resize-none"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    addGuideQuestion();
                  }
                }}
              />
              <Button
                variant="outline"
                size="icon"
                className="shrink-0 self-end"
                onClick={addGuideQuestion}
                disabled={!guideInput.trim()}
              >
                <Plus className="h-4 w-4" />
              </Button>
            </div>

            {/* Questions list */}
            {customGuide.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">
                  Seu roteiro ({customGuide.length} itens):
                </p>
                <div className="max-h-[200px] overflow-y-auto space-y-1 rounded-lg border p-2 bg-muted/20">
                  {customGuide.map((q, i) => (
                    <div key={i} className="flex items-start gap-2 rounded p-1.5 hover:bg-muted/50 group">
                      <span className="text-xs text-muted-foreground shrink-0 mt-0.5 w-5 text-right">{i + 1}.</span>
                      <p className="text-xs flex-1">{q}</p>
                      <button
                        onClick={() => removeGuideQuestion(i)}
                        className="shrink-0 text-muted-foreground/50 hover:text-destructive transition-colors"
                      >
                        <X className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                      </button>
                    </div>
                  ))}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-muted-foreground"
                  onClick={() => setCustomGuide([])}
                >
                  Limpar tudo
                </Button>
              </div>
            )}

            {customGuide.length === 0 && (
              <div className="rounded-lg border border-dashed bg-muted/20 p-4 text-center">
                <p className="text-xs text-muted-foreground">
                  Nenhum roteiro personalizado adicionado.
                  <br />
                  O guia de discussão da pesquisa será usado automaticamente.
                </p>
              </div>
            )}
          </div>

          <DialogFooter className="flex gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setShowGuideDialog(false)}>
              Cancelar
            </Button>
            <Button
              onClick={startAssistedInterview}
              disabled={startingAssisted}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {startingAssisted ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Video className="mr-2 h-4 w-4" />
              )}
              {customGuide.length > 0
                ? `Iniciar com Meu Roteiro (${customGuide.length})`
                : "Iniciar com Guia da Pesquisa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
