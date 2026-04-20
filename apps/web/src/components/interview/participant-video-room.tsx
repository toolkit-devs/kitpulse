"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  LiveKitRoom,
  VideoConference,
  RoomAudioRenderer,
} from "@livekit/components-react";
import "@livekit/components-styles";
import { Maximize, Minimize } from "lucide-react";

interface ParticipantVideoRoomProps {
  token: string;
  livekitUrl: string;
  studyTitle: string;
  onEnd: () => void;
}

export function ParticipantVideoRoom({
  token,
  livekitUrl,
  studyTitle,
  onEnd,
}: ParticipantVideoRoomProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const videoContainerRef = useRef<HTMLDivElement>(null);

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
    <div className="flex min-h-screen flex-col bg-gray-900">
      <header className="border-b border-gray-700 bg-gray-800 px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div>
            <h1 className="text-sm font-semibold text-white">Kit-Pulse</h1>
            <p className="text-xs text-gray-400">{studyTitle}</p>
          </div>
          <button
            onClick={onEnd}
            className="rounded-lg border border-red-500/50 bg-red-500/20 px-4 py-2 text-sm font-medium text-red-400 transition-colors hover:bg-red-500/30"
          >
            Encerrar Entrevista
          </button>
        </div>
      </header>
      <div className="flex-1 p-2 relative" ref={videoContainerRef}>
        <LiveKitRoom
          token={token}
          serverUrl={livekitUrl}
          data-lk-theme="default"
          style={{ height: "calc(100vh - 64px)" }}
          onDisconnected={onEnd}
        >
          <VideoConference />
          <RoomAudioRenderer />
        </LiveKitRoom>
        <button
          onClick={toggleFullscreen}
          className="absolute top-4 right-4 bg-black/50 text-white hover:bg-black/70 rounded-md p-2 z-10 transition-colors"
        >
          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
