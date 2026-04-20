"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useRemoteParticipants,
  useRemoteParticipant,
  VideoTrack,
  useTracks,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { Track } from "livekit-client";
import { io, Socket } from "socket.io-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Sparkles,
  MessageSquare,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Target,
  Info,
  Lightbulb,
  Users,
  Volume2,
  Maximize,
  Minimize,
} from "lucide-react";

const SOCKET_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api").replace(/\/api\/?$/, "");

interface Alert {
  type: "reminder" | "opportunity" | "warning" | "insight";
  message: string;
}

interface Coverage {
  covered: string[];
  missing: string[];
  suggestNext: string;
}

interface AICopilotSuggestion {
  alerts: Alert[];
  suggestedQuestions: string[];
  coverage: Coverage;
  observations: string[];
  tip: string;
}

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
}

interface ObserverVideoRoomProps {
  token: string;
  livekitUrl: string;
  roomName: string;
  interviewId: string;
  studyTitle: string;
  studyObjective: string;
  guideQuestions: string[];
  participantName: string;
  onLeave: () => void;
}

const alertConfig: Record<string, { icon: React.ReactNode; color: string; bg: string; border: string }> = {
  reminder: { icon: <Bell className="h-3.5 w-3.5" />, color: "text-blue-700", bg: "bg-blue-50", border: "border-blue-200" },
  opportunity: { icon: <Lightbulb className="h-3.5 w-3.5" />, color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200" },
  warning: { icon: <AlertTriangle className="h-3.5 w-3.5" />, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
  insight: { icon: <Eye className="h-3.5 w-3.5" />, color: "text-violet-700", bg: "bg-violet-50", border: "border-violet-200" },
};

function VideoGrid() {
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: true });

  if (tracks.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-black/90 text-white/60">
        <div className="text-center">
          <Users className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p className="text-sm">Aguardando participantes...</p>
          <p className="text-xs opacity-50 mt-1">O vídeo aparecerá quando alguém ligar a câmera</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`grid h-full gap-1 bg-black p-1 ${tracks.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
      {tracks.map((track) => (
        <div key={track.participant.sid} className="relative overflow-hidden rounded">
          <VideoTrack trackRef={track} className="h-full w-full object-cover" />
          <div className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
            {track.participant.name || track.participant.identity}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ObserverVideoRoom({
  token,
  livekitUrl,
  roomName,
  interviewId,
  studyTitle,
  studyObjective,
  guideQuestions,
  participantName,
  onLeave,
}: ObserverVideoRoomProps) {
  const [suggestions, setSuggestions] = useState<AICopilotSuggestion | null>(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [hasNewAlerts, setHasNewAlerts] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const lastAutoTriggerRef = useRef(0);
  const autoTriggerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptRef = useRef<TranscriptEntry[]>([]);

  useEffect(() => { transcriptRef.current = transcript; }, [transcript]);
  useEffect(() => { transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" }); }, [transcript]);

  const toggleFullscreen = useCallback(() => {
    if (!videoContainerRef.current) return;
    if (!document.fullscreenElement) {
      videoContainerRef.current.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  }, []);

  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  // Socket.io — join to receive real-time transcript and AI events
  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
      reconnection: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      socket.emit("join-interview", roomName);
    });

    socket.on("ai-copilot-response", (data: any) => {
      setLoadingSuggestions(false);
      if (data.type === "suggestions") {
        setSuggestions(data.data);
        if (data.data.alerts?.length > 0) {
          setHasNewAlerts(true);
          setTimeout(() => setHasNewAlerts(false), 5000);
        }
      }
    });

    socket.on("assisted-transcript", (data: TranscriptEntry) => {
      setTranscript((prev) => [...prev, data]);
    });

    socket.on("interview-ended", () => {
      onLeave();
    });

    return () => {
      socket.disconnect();
      if (autoTriggerTimerRef.current) clearTimeout(autoTriggerTimerRef.current);
    };
  }, [roomName, onLeave]);

  const requestSuggestions = useCallback(() => {
    if (!socketRef.current || loadingSuggestions) return;
    setLoadingSuggestions(true);
    lastAutoTriggerRef.current = transcriptRef.current.length;

    socketRef.current.emit("ai-copilot-request", {
      interviewId,
      roomName,
      conversationHistory: transcriptRef.current.map((t) => ({ speaker: t.speaker, text: t.text })),
      guideQuestions,
      studyTitle,
      studyObjective,
      requestType: "suggest-questions",
    });
  }, [interviewId, roomName, guideQuestions, studyTitle, studyObjective, loadingSuggestions]);

  // Auto-trigger AI copilot on new transcript entries
  useEffect(() => {
    const newEntries = transcript.length - lastAutoTriggerRef.current;
    if (newEntries >= 3 && !loadingSuggestions && transcript.length > 0) {
      if (autoTriggerTimerRef.current) clearTimeout(autoTriggerTimerRef.current);
      autoTriggerTimerRef.current = setTimeout(() => requestSuggestions(), 2000);
    }
  }, [transcript.length, loadingSuggestions, requestSuggestions]);

  useEffect(() => {
    if (transcript.length === 1 && lastAutoTriggerRef.current === 0) {
      const timer = setTimeout(() => requestSuggestions(), 3000);
      return () => clearTimeout(timer);
    }
  }, [transcript.length, requestSuggestions]);

  const coverage = suggestions?.coverage;
  const alerts = suggestions?.alerts || [];

  return (
    <div className="space-y-4">
      {/* Observer banner */}
      <div className="flex items-center justify-between rounded-lg border border-violet-200 bg-violet-50 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="relative">
            <EyeOff className="h-5 w-5 text-violet-600" />
            <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-violet-500" />
            </span>
          </div>
          <div>
            <p className="text-sm font-semibold text-violet-900">Modo Observador</p>
            <p className="text-xs text-violet-600">
              Você está assistindo invisívelmente. Os participantes não sabem que você está aqui.
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={onLeave}
          className="border-violet-300 text-violet-700 hover:bg-violet-100"
        >
          Sair da Observação
        </Button>
      </div>

      <div className="grid h-[calc(100vh-280px)] gap-4 lg:grid-cols-3">
        {/* Video + Transcript */}
        <div className="lg:col-span-2 flex flex-col gap-4">
          <Card className="flex-1 overflow-hidden">
            <CardContent className="p-0 h-full relative" ref={videoContainerRef}>
              <LiveKitRoom
                token={token}
                serverUrl={livekitUrl}
                data-lk-theme="default"
                style={{ height: "100%" }}
                audio={true}
                video={false}
                connect={true}
              >
                <VideoGrid />
                <RoomAudioRenderer />
              </LiveKitRoom>
              <Button
                variant="ghost"
                size="icon"
                onClick={toggleFullscreen}
                className="absolute top-2 right-2 bg-black/50 text-white hover:bg-black/70 z-10"
              >
                {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              </Button>
            </CardContent>
          </Card>

          {/* Read-only transcript */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <MessageSquare className="h-4 w-4" />
                Transcrição em Tempo Real
                <Badge variant="secondary" className="text-[10px] ml-1">{transcript.length}</Badge>
                <Volume2 className="h-3.5 w-3.5 text-muted-foreground ml-auto" />
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="max-h-[200px] overflow-y-auto space-y-1 rounded border bg-muted/20 p-3">
                {transcript.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">
                    Aguardando transcrição da entrevista...
                  </p>
                )}
                {transcript.map((entry, i) => (
                  <p key={i} className="text-xs">
                    <span className={`font-semibold ${
                      entry.speaker === "Pesquisador" ? "text-blue-600" :
                      entry.speaker === participantName ? "text-green-600" :
                      entry.speaker === "Conversa" ? "text-purple-600" :
                      "text-muted-foreground"
                    }`}>
                      {entry.speaker === "Conversa" ? "🎙" : ""} {entry.speaker}:
                    </span>{" "}
                    {entry.text}
                  </p>
                ))}
                <div ref={transcriptEndRef} />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* AI Copilot Panel (read-only) */}
        <div className="space-y-3 overflow-y-auto max-h-[calc(100vh-280px)]">

          {/* Alerts */}
          {alerts.length > 0 && (
            <Card className={`border-primary/40 ${hasNewAlerts ? "ring-2 ring-primary/30" : ""}`}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Bell className={`h-4 w-4 ${hasNewAlerts ? "text-primary animate-bounce" : "text-primary"}`} />
                  Alertas da IA
                  {hasNewAlerts && <Badge className="bg-primary text-[10px] animate-pulse">Novo</Badge>}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {alerts.map((alert, i) => {
                  const cfg = alertConfig[alert.type] || alertConfig.insight;
                  return (
                    <div key={i} className={`flex items-start gap-2 rounded-lg border ${cfg.border} ${cfg.bg} p-2.5`}>
                      <span className={`${cfg.color} mt-0.5 shrink-0`}>{cfg.icon}</span>
                      <p className={`text-xs ${cfg.color} leading-relaxed`}>{alert.message}</p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          )}

          {/* Coverage */}
          {coverage && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <Target className="h-4 w-4 text-blue-500" />
                  Cobertura do Roteiro
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {coverage.covered?.length > 0 && (
                  <div className="space-y-1">
                    {coverage.covered.map((c, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-xs text-emerald-600">
                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                        <span className="line-through opacity-70">{c}</span>
                      </div>
                    ))}
                  </div>
                )}
                {coverage.missing?.length > 0 && (
                  <div className="space-y-1">
                    {coverage.missing.map((m, i) => (
                      <div key={i} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3 shrink-0 text-amber-500" />
                        <span>{m}</span>
                      </div>
                    ))}
                  </div>
                )}
                {coverage.suggestNext && (
                  <div className="rounded-lg bg-blue-50 border border-blue-200 p-2 text-xs text-blue-700">
                    <span className="font-semibold">Prioridade:</span> {coverage.suggestNext}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* AI Copilot */}
          <Card className="border-primary/30">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-primary" />
                  IA Copiloto
                  {loadingSuggestions && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
                </span>
                <Button size="sm" onClick={requestSuggestions} disabled={loadingSuggestions} variant="outline">
                  <RefreshCw className={`mr-1.5 h-3 w-3 ${loadingSuggestions ? "animate-spin" : ""}`} />
                  Atualizar
                </Button>
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {!suggestions && !loadingSuggestions && (
                <p className="text-xs text-muted-foreground text-center py-3">
                  A IA irá analisar a conversa automaticamente...
                </p>
              )}

              {suggestions && (
                <>
                  {suggestions.suggestedQuestions?.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-primary mb-1.5 flex items-center gap-1">
                        <Lightbulb className="h-3 w-3" />
                        Sugestões de Perguntas
                      </p>
                      <div className="space-y-1.5">
                        {suggestions.suggestedQuestions.map((q, i) => (
                          <div
                            key={i}
                            className="w-full text-left rounded-lg border border-primary/20 bg-primary/5 p-2 text-xs"
                          >
                            {q}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {suggestions.observations?.length > 0 && (
                    <div>
                      <p className="text-xs font-semibold text-amber-600 mb-1.5 flex items-center gap-1">
                        <Eye className="h-3 w-3" />
                        Observações
                      </p>
                      <div className="space-y-1">
                        {suggestions.observations.map((obs, i) => (
                          <div key={i} className="rounded-lg bg-amber-50 border border-amber-200 p-2 text-xs text-amber-800">
                            {obs}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {suggestions.tip && (
                    <div className="rounded-lg bg-blue-50 border border-blue-200 p-2 text-xs text-blue-800">
                      <span className="font-semibold flex items-center gap-1 mb-0.5">
                        <Info className="h-3 w-3" /> Dica
                      </span>
                      {suggestions.tip}
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {/* Guide overview */}
          {guideQuestions.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <MessageSquare className="h-4 w-4 text-muted-foreground" />
                  Roteiro ({guideQuestions.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1">
                  {guideQuestions.map((q, i) => (
                    <div key={i} className="rounded border p-2 text-xs text-muted-foreground">
                      {q}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
