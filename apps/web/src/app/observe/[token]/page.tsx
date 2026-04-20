"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "next/navigation";
import {
  LiveKitRoom,
  RoomAudioRenderer,
  useTracks,
  VideoTrack,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { Track } from "livekit-client";
import { io, Socket } from "socket.io-client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  Users,
  Maximize,
  Minimize,
  MessageSquare,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api";
const SOCKET_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001/api").replace(/\/api\/?$/, "");

interface ObserveData {
  token: string;
  livekitUrl: string;
  roomName: string;
  study: { title: string; objective?: string; guideQuestions: string[] };
  participantName: string;
  interviewStatus: string;
}

interface TranscriptEntry {
  speaker: string;
  text: string;
  timestamp: number;
}

function VideoGrid() {
  const tracks = useTracks([Track.Source.Camera], { onlySubscribed: true });

  if (tracks.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-black/90 text-white/60">
        <div className="text-center">
          <Users className="h-12 w-12 mx-auto mb-3 opacity-50" />
          <p className="text-sm">Aguardando participantes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`grid h-full gap-1 ${tracks.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
      {tracks.map((track) => (
        <VideoTrack
          key={track.participant.sid}
          trackRef={track}
          className="h-full w-full object-cover rounded"
        />
      ))}
    </div>
  );
}

function ObserverRoom({
  data,
  onLeave,
}: {
  data: ObserveData;
  onLeave: () => void;
}) {
  const [transcript, setTranscript] = useState<TranscriptEntry[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoContainerRef = useRef<HTMLDivElement>(null);
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = io(SOCKET_URL);
    socketRef.current = socket;

    socket.emit("join-interview", data.roomName);

    socket.on("ai-message", (msg: { text: string; timestamp: number }) => {
      setTranscript((prev) => [...prev, { speaker: "AI Moderador", text: msg.text, timestamp: msg.timestamp }]);
    });

    socket.on("transcript-update", (msg: { speaker: string; text: string }) => {
      setTranscript((prev) => [...prev, { speaker: msg.speaker, text: msg.text, timestamp: Date.now() }]);
    });

    socket.on("assisted-transcript", (msg: { speaker: string; text: string; timestamp: number }) => {
      setTranscript((prev) => [...prev, { speaker: msg.speaker, text: msg.text, timestamp: msg.timestamp }]);
    });

    socket.on("interview-ended", () => {
      setTranscript((prev) => [
        ...prev,
        { speaker: "Sistema", text: "A entrevista foi encerrada.", timestamp: Date.now() },
      ]);
    });

    return () => {
      socket.disconnect();
    };
  }, [data.roomName]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcript]);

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

  return (
    <LiveKitRoom serverUrl={data.livekitUrl} token={data.token} connect={true}>
      <RoomAudioRenderer />
      <div className="min-h-screen bg-zinc-950 text-white">
        <div className="flex items-center justify-between px-4 py-3 bg-zinc-900 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <Badge className="bg-violet-600 text-white">
              <EyeOff className="mr-1.5 h-3 w-3" />
              Modo Observador
            </Badge>
            <span className="text-sm text-zinc-400">
              {data.study.title} — {data.participantName}
            </span>
          </div>
          <Button variant="outline" size="sm" onClick={onLeave} className="text-zinc-300 border-zinc-700 hover:bg-zinc-800">
            Sair
          </Button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 h-[calc(100vh-56px)]">
          <div className="lg:col-span-2 relative bg-black" ref={videoContainerRef}>
            <VideoGrid />
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleFullscreen}
              className="absolute top-3 right-3 bg-black/50 text-white hover:bg-black/70 z-10"
            >
              {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
            </Button>
          </div>

          <div className="flex flex-col bg-zinc-900 border-l border-zinc-800 h-full overflow-hidden">
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-zinc-400" />
              <span className="text-sm font-medium text-zinc-300">Transcrição ao vivo</span>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {transcript.length === 0 && (
                <p className="text-sm text-zinc-500 text-center mt-8">
                  A transcrição aparecerá aqui quando a entrevista começar...
                </p>
              )}
              {transcript.map((entry, i) => (
                <div key={i} className="text-sm">
                  <span className={`font-medium ${
                    entry.speaker === "AI Moderador" ? "text-blue-400" :
                    entry.speaker === "Sistema" ? "text-amber-400" :
                    "text-emerald-400"
                  }`}>
                    {entry.speaker}
                  </span>
                  <p className="text-zinc-300 mt-0.5">{entry.text}</p>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          </div>
        </div>
      </div>
    </LiveKitRoom>
  );
}

export default function ExternalObservePage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<ObserveData | null>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`${API_URL}/livekit/observe-external`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ observerToken: token }),
    })
      .then((r) => r.json())
      .then((json) => {
        if (json.success) {
          setData(json.data);
        } else {
          setError(json.error || "Não foi possível acessar");
        }
      })
      .catch(() => setError("Erro de conexão"))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950">
        <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-zinc-950 p-4">
        <Card className="max-w-md w-full bg-zinc-900 border-zinc-800">
          <CardContent className="flex flex-col items-center py-12 text-center">
            <AlertCircle className="h-12 w-12 text-amber-500 mb-4" />
            <h2 className="text-lg font-semibold text-white mb-2">Não foi possível acessar</h2>
            <p className="text-sm text-zinc-400">{error || "Link inválido."}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <ObserverRoom
      data={data}
      onLeave={() => {
        setData(null);
        setError("Você saiu da observação.");
      }}
    />
  );
}
