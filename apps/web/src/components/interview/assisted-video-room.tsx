"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import {
  LiveKitRoom,
  VideoConference,
  RoomAudioRenderer,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { io, Socket } from "socket.io-client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Lightbulb,
  Send,
  Loader2,
  Sparkles,
  MessageSquare,
  Square,
  Eye,
  RefreshCw,
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Target,
  Info,
  Mic,
  MicOff,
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

interface AssistedVideoRoomProps {
  token: string;
  livekitUrl: string;
  roomName: string;
  interviewId: string;
  studyTitle: string;
  studyObjective: string;
  guideQuestions: string[];
  participantName: string;
  onEnd: () => void;
}

const alertConfig: Record<string, { icon: React.ReactNode; color: string; bg: string; border: string }> = {
  reminder: { icon: <Bell className="h-3.5 w-3.5" />, color: "text-blue-700", bg: "bg-blue-50", border: "border-blue-200" },
  opportunity: { icon: <Lightbulb className="h-3.5 w-3.5" />, color: "text-emerald-700", bg: "bg-emerald-50", border: "border-emerald-200" },
  warning: { icon: <AlertTriangle className="h-3.5 w-3.5" />, color: "text-amber-700", bg: "bg-amber-50", border: "border-amber-200" },
  insight: { icon: <Eye className="h-3.5 w-3.5" />, color: "text-violet-700", bg: "bg-violet-50", border: "border-violet-200" },
};

type SpeechRecognitionType = typeof window extends { SpeechRecognition: infer T } ? T : any;

function getSpeechRecognition(): SpeechRecognitionType | null {
  if (typeof window === "undefined") return null;
  const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  return SR || null;
}

export function AssistedVideoRoom({
  token,
  livekitUrl,
  roomName,
  interviewId,
  studyTitle,
  studyObjective,
  guideQuestions,
  participantName,
  onEnd,
}: AssistedVideoRoomProps) {
  const [suggestions, setSuggestions] = useState<AICopilotSuggestion | null>(null);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [noteInput, setNoteInput] = useState("");
  const [remainingQuestions, setRemainingQuestions] = useState<string[]>(guideQuestions);
  const [ending, setEnding] = useState(false);
  const [hasNewAlerts, setHasNewAlerts] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoContainerRef = useRef<HTMLDivElement>(null);

  // Speech recognition state
  const [sttActive, setSttActive] = useState(false);
  const [sttSupported, setSttSupported] = useState(false);
  const [interimText, setInterimText] = useState("");
  const recognitionRef = useRef<any>(null);
  const sttBufferRef = useRef<string[]>([]);
  const sttFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const lastAutoTriggerRef = useRef(0);
  const autoTriggerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const transcriptRef = useRef<TranscriptEntry[]>([]);

  // Keep ref in sync with state for use in callbacks
  useEffect(() => {
    transcriptRef.current = transcript;
  }, [transcript]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript, interimText]);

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

  // Check STT support
  useEffect(() => {
    setSttSupported(!!getSpeechRecognition());
  }, []);

  // Socket.io setup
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
      onEnd();
    });

    return () => {
      socket.disconnect();
      if (autoTriggerTimerRef.current) clearTimeout(autoTriggerTimerRef.current);
    };
  }, [roomName, onEnd]);

  // Speech-to-text engine
  const startSTT = useCallback(() => {
    const SRClass = getSpeechRecognition();
    if (!SRClass) return;

    const recognition = new SRClass();
    recognition.lang = "pt-BR";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          const text = result[0].transcript.trim();
          if (text.length > 2) {
            sttBufferRef.current.push(text);

            // Flush buffer after 3 seconds of silence to group sentences
            if (sttFlushTimerRef.current) clearTimeout(sttFlushTimerRef.current);
            sttFlushTimerRef.current = setTimeout(() => {
              const buffered = sttBufferRef.current.join(" ").trim();
              if (buffered) {
                const entry: TranscriptEntry = {
                  speaker: "Conversa",
                  text: buffered,
                  timestamp: Date.now(),
                };
                setTranscript((prev) => [...prev, entry]);

                if (socketRef.current) {
                  socketRef.current.emit("assisted-note", {
                    roomName,
                    speaker: "Conversa",
                    text: buffered,
                  });
                }
              }
              sttBufferRef.current = [];
            }, 3000);
          }
          setInterimText("");
        } else {
          interim += result[0].transcript;
        }
      }
      if (interim) setInterimText(interim);
    };

    recognition.onerror = (event: any) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (event.error === "network") {
        console.warn("[STT] Erro de rede - tentando reconectar...");
        setTimeout(() => {
          if (recognitionRef.current === recognition) {
            try { recognition.start(); } catch {}
          }
        }, 2000);
        return;
      }
      console.error("[STT] Error:", event.error);
    };

    recognition.onend = () => {
      // Auto-restart if still active
      if (recognitionRef.current === recognition) {
        try {
          recognition.start();
        } catch {
          setSttActive(false);
        }
      }
    };

    try {
      recognition.start();
      recognitionRef.current = recognition;
      setSttActive(true);
    } catch {
      setSttActive(false);
    }
  }, [roomName]);

  const stopSTT = useCallback(() => {
    if (recognitionRef.current) {
      const rec = recognitionRef.current;
      recognitionRef.current = null;
      try { rec.stop(); } catch { /* ignore */ }
    }
    setSttActive(false);
    setInterimText("");

    // Flush any remaining buffer
    if (sttBufferRef.current.length > 0) {
      const buffered = sttBufferRef.current.join(" ").trim();
      if (buffered) {
        setTranscript((prev) => [...prev, {
          speaker: "Conversa",
          text: buffered,
          timestamp: Date.now(),
        }]);
      }
      sttBufferRef.current = [];
    }
    if (sttFlushTimerRef.current) {
      clearTimeout(sttFlushTimerRef.current);
      sttFlushTimerRef.current = null;
    }
  }, []);

  // Cleanup STT on unmount
  useEffect(() => {
    return () => { stopSTT(); };
  }, [stopSTT]);

  const requestSuggestions = useCallback(() => {
    if (!socketRef.current || loadingSuggestions) return;
    setLoadingSuggestions(true);
    lastAutoTriggerRef.current = transcriptRef.current.length;

    socketRef.current.emit("ai-copilot-request", {
      interviewId,
      roomName,
      conversationHistory: transcriptRef.current.map((t) => ({ speaker: t.speaker, text: t.text })),
      guideQuestions: remainingQuestions,
      studyTitle,
      studyObjective,
      requestType: "suggest-questions",
    });
  }, [interviewId, roomName, remainingQuestions, studyTitle, studyObjective, loadingSuggestions]);

  // Auto-trigger AI after every 3 new transcript entries
  useEffect(() => {
    const newEntries = transcript.length - lastAutoTriggerRef.current;
    if (newEntries >= 3 && !loadingSuggestions && transcript.length > 0) {
      if (autoTriggerTimerRef.current) clearTimeout(autoTriggerTimerRef.current);
      autoTriggerTimerRef.current = setTimeout(() => {
        requestSuggestions();
      }, 2000);
    }
  }, [transcript.length, loadingSuggestions, requestSuggestions]);

  // Auto-trigger first suggestions after first entry
  useEffect(() => {
    if (transcript.length === 1 && lastAutoTriggerRef.current === 0) {
      const timer = setTimeout(() => requestSuggestions(), 3000);
      return () => clearTimeout(timer);
    }
  }, [transcript.length, requestSuggestions]);

  const addNote = () => {
    if (!noteInput.trim()) return;
    const entry: TranscriptEntry = {
      speaker: "Nota",
      text: noteInput.trim(),
      timestamp: Date.now(),
    };
    setTranscript((prev) => [...prev, entry]);

    if (socketRef.current) {
      socketRef.current.emit("assisted-note", {
        roomName,
        speaker: "Nota",
        text: noteInput.trim(),
      });
    }
    setNoteInput("");
  };

  const addTranscriptEntry = (speaker: string, text: string) => {
    const entry: TranscriptEntry = { speaker, text, timestamp: Date.now() };
    setTranscript((prev) => [...prev, entry]);
  };

  const useQuestion = (question: string) => {
    addTranscriptEntry("Pesquisador", question);
    setRemainingQuestions((prev) => prev.filter((q) => q !== question));
  };

  const endAssisted = () => {
    if (!socketRef.current) return;
    setEnding(true);
    stopSTT();
    socketRef.current.emit("end-assisted-interview", {
      interviewId,
      roomName,
      conversationHistory: transcript.map((t) => ({ speaker: t.speaker, text: t.text })),
    });
  };

  const coverage = suggestions?.coverage;
  const alerts = suggestions?.alerts || [];

  return (
    <div className="grid h-[calc(100vh-200px)] gap-4 lg:grid-cols-3">
      {/* Video area */}
      <div className="lg:col-span-2 flex flex-col gap-4">
        <Card className="flex-1 overflow-hidden">
          <CardContent className="p-0 h-full relative" ref={videoContainerRef}>
            <LiveKitRoom
              token={token}
              serverUrl={livekitUrl}
              data-lk-theme="default"
              style={{ height: "100%" }}
              onDisconnected={() => console.log("[LiveKit] Disconnected")}
            >
              <VideoConference />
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

        {/* Transcript / Notes */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <MessageSquare className="h-4 w-4" />
              Transcrição
              <Badge variant="secondary" className="text-[10px] ml-1">{transcript.length}</Badge>

              {/* STT Toggle */}
              {sttSupported && (
                <Button
                  variant={sttActive ? "default" : "outline"}
                  size="sm"
                  className={`ml-2 h-7 text-xs gap-1.5 ${sttActive ? "bg-red-500 hover:bg-red-600 text-white" : ""}`}
                  onClick={sttActive ? stopSTT : startSTT}
                >
                  {sttActive ? (
                    <>
                      <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75" />
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-white" />
                      </span>
                      Escutando...
                    </>
                  ) : (
                    <>
                      <Mic className="h-3 w-3" />
                      Transcrever
                    </>
                  )}
                </Button>
              )}
            </CardTitle>

            <Button variant="destructive" size="sm" onClick={endAssisted} disabled={ending}>
              {ending ? <Loader2 className="mr-2 h-3 w-3 animate-spin" /> : <Square className="mr-2 h-3 w-3" />}
              {ending ? "Encerrando..." : "Encerrar"}
            </Button>
          </CardHeader>
          <CardContent>
            <div className="max-h-[180px] overflow-y-auto space-y-1 mb-3 rounded border bg-muted/20 p-3">
              {transcript.length === 0 && !interimText && (
                <p className="text-xs text-muted-foreground text-center py-2">
                  {sttSupported
                    ? 'Clique em "Transcrever" para a IA escutar a conversa automaticamente, ou anote manualmente.'
                    : "Anote o que está sendo falado. A IA vai acompanhar e sugerir automaticamente."}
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
              {interimText && (
                <p className="text-xs text-purple-400 italic animate-pulse">
                  🎙 ... {interimText}
                </p>
              )}
              <div ref={transcriptEndRef} />
            </div>
            <div className="flex gap-2">
              <div className="flex flex-col gap-1 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  className="text-xs h-7"
                  onClick={() => {
                    const text = noteInput.trim();
                    if (text) { addTranscriptEntry("Pesquisador", text); setNoteInput(""); }
                  }}
                  title="Anotar como Pesquisador"
                >P</Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="text-xs h-7"
                  onClick={() => {
                    const text = noteInput.trim();
                    if (text) { addTranscriptEntry(participantName, text); setNoteInput(""); }
                  }}
                  title="Anotar como Entrevistado"
                >E</Button>
              </div>
              <Textarea
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={sttActive ? "A transcrição é automática — use aqui só para correções ou notas" : "O que foi dito? (P = pesquisador, E = entrevistado)"}
                rows={1}
                className="text-sm resize-none"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); addNote(); }
                }}
              />
              <Button size="icon" onClick={addNote} className="shrink-0 self-end">
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* AI Copilot Panel */}
      <div className="space-y-3 overflow-y-auto max-h-[calc(100vh-200px)]">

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
                {sttActive
                  ? "A IA está escutando a conversa e vai sugerir automaticamente..."
                  : "Anote o que está sendo falado ou ative a transcrição automática."}
              </p>
            )}

            {suggestions && (
              <>
                {suggestions.suggestedQuestions?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold text-primary mb-1.5 flex items-center gap-1">
                      <Lightbulb className="h-3 w-3" />
                      Perguntar Agora
                    </p>
                    <div className="space-y-1.5">
                      {suggestions.suggestedQuestions.map((q, i) => (
                        <button
                          key={i}
                          onClick={() => useQuestion(q)}
                          className="w-full text-left rounded-lg border border-primary/20 bg-primary/5 p-2 text-xs hover:bg-primary/10 transition-colors"
                        >
                          {q}
                        </button>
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

        {/* Guide */}
        {remainingQuestions.length > 0 && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-muted-foreground" />
                Roteiro ({remainingQuestions.length})
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {remainingQuestions.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => useQuestion(q)}
                    className="w-full text-left rounded border p-2 text-xs hover:bg-muted/50 transition-colors"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
