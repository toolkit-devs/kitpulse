"use client";

import { useEffect, useState, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/utils";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  ArrowLeft,
  BookOpen,
  Loader2,
  ImageIcon,
  Sparkles,
  MessageSquareQuote,
  ChevronRight,
  Film,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Presentation,
  Video,
  Trash2,
  Pencil,
} from "lucide-react";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001").replace(/\/api$/, "");

interface Scene {
  id: string;
  order: number;
  title: string;
  narration: string;
  imageUrl?: string;
  imagePrompt?: string;
  videoUrl?: string;
  audioUrl?: string;
  quotes?: string[];
  insightRef?: string;
}

interface Story {
  id: string;
  title: string;
  summary?: string;
  narrative?: string;
  status: string;
  presentationVideoUrl?: string;
  presentationStatus?: string;
  avatarDescription?: string;
  createdAt: string;
  scenes: Scene[];
  _count?: { scenes: number };
  study?: { title: string };
}

type GenerateMode = "text" | "images" | "videos" | "full";

function AudioPlayer({ src }: { src: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const disposed = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const fullUrl = src.startsWith("http") ? src : `${API_BASE}${src}`;

  useEffect(() => {
    disposed.current = false;
    const a = new Audio();

    const onTimeUpdate = () => {
      if (a.duration) setProgress((a.currentTime / a.duration) * 100);
    };
    const onEnded = () => {
      setPlaying(false);
      setProgress(0);
    };
    const onError = () => {
      if (disposed.current) return;
      const msg = a.error?.message || "Não foi possível carregar o áudio";
      console.error("Audio error:", a.error?.code, msg, "URL:", fullUrl);
      setError(msg);
      setPlaying(false);
    };

    a.addEventListener("timeupdate", onTimeUpdate);
    a.addEventListener("ended", onEnded);
    a.addEventListener("error", onError);
    a.preload = "auto";
    a.src = fullUrl;
    audioRef.current = a;

    return () => {
      disposed.current = true;
      a.removeEventListener("timeupdate", onTimeUpdate);
      a.removeEventListener("ended", onEnded);
      a.removeEventListener("error", onError);
      a.pause();
      audioRef.current = null;
    };
  }, [fullUrl]);

  const toggle = async () => {
    const a = audioRef.current;
    if (!a) return;
    try {
      if (playing) {
        a.pause();
        setPlaying(false);
      } else {
        setError(null);
        await a.play();
        setPlaying(true);
      }
    } catch (err: any) {
      console.error("Audio play failed:", err, "URL:", fullUrl);
      setError("Erro ao reproduzir áudio");
      setPlaying(false);
    }
  };

  return (
    <div className="flex items-center gap-3 rounded-lg bg-muted/50 p-3">
      <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" onClick={toggle}>
        {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
      </Button>
      <div className="flex-1">
        {error ? (
          <p className="text-xs text-destructive">{error}</p>
        ) : (
          <div className="h-1.5 w-full rounded-full bg-muted">
            <div
              className="h-1.5 rounded-full bg-primary transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
        )}
      </div>
      <Volume2 className="h-4 w-4 shrink-0 text-muted-foreground" />
    </div>
  );
}

export default function StoriesPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [stories, setStories] = useState<Story[]>([]);
  const [activeStory, setActiveStory] = useState<Story | null>(null);
  const [activeScene, setActiveScene] = useState(0);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [generatingScene, setGeneratingScene] = useState<string | null>(null);
  const [generatingPresentation, setGeneratingPresentation] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deletingStory, setDeletingStory] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [avatarDescription, setAvatarDescription] = useState("");
  const [presentationSegment, setPresentationSegment] = useState(0);

  useEffect(() => {
    if (!studyId) return;
    api
      .get<{ data: Story[] }>(`/stories/study/${studyId}`)
      .then((res) => setStories(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [studyId]);

  const loadStory = async (storyId: string) => {
    try {
      const res = await api.get<{ data: Story }>(`/stories/${storyId}`);
      setActiveStory(res.data);
      setActiveScene(0);
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerate = async (mode: GenerateMode) => {
    if (!studyId) return;
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await api.post<{ data: Story }>("/stories/generate", {
        studyId,
        generateImages: mode !== "text",
        generateVideos: mode === "videos" || mode === "full",
        generateAudio: mode === "full",
      });
      setStories((prev) => [res.data, ...prev]);
      setActiveStory(res.data);
      setActiveScene(0);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao gerar story";
      setErrorMsg(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleGenerateSceneVideo = async (sceneId: string) => {
    setGeneratingScene(sceneId);
    try {
      const res = await api.post<{ data: Scene }>(`/stories/scenes/${sceneId}/generate-video`, {});
      if (activeStory) {
        setActiveStory({
          ...activeStory,
          scenes: activeStory.scenes.map((s) => (s.id === sceneId ? { ...s, videoUrl: res.data.videoUrl } : s)),
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro";
      setErrorMsg(msg);
    } finally {
      setGeneratingScene(null);
    }
  };

  const handleGenerateSceneAudio = async (sceneId: string) => {
    setGeneratingScene(sceneId);
    try {
      const res = await api.post<{ data: Scene }>(`/stories/scenes/${sceneId}/generate-audio`, {});
      if (activeStory) {
        setActiveStory({
          ...activeStory,
          scenes: activeStory.scenes.map((s) => (s.id === sceneId ? { ...s, audioUrl: res.data.audioUrl } : s)),
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro";
      setErrorMsg(msg);
    } finally {
      setGeneratingScene(null);
    }
  };

  const handleGeneratePresentation = async () => {
    if (!activeStory) return;
    setAvatarDialogOpen(false);
    setGeneratingPresentation(true);
    setErrorMsg(null);
    setPresentationSegment(0);
    try {
      const res = await api.post<{ data: { presentationVideoUrl: string; segmentCount?: number } }>(
        `/stories/${activeStory.id}/generate-presentation`,
        { avatarDescription: avatarDescription.trim() || undefined }
      );
      setActiveStory({
        ...activeStory,
        presentationVideoUrl: res.data.presentationVideoUrl,
        presentationStatus: "completed",
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro";
      setErrorMsg(msg);
    } finally {
      setGeneratingPresentation(false);
    }
  };

  function getPresentationUrls(): string[] {
    if (!activeStory?.presentationVideoUrl) return [];
    try {
      const parsed = JSON.parse(activeStory.presentationVideoUrl);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // single URL string
    }
    return [activeStory.presentationVideoUrl];
  }

  const handleDeleteStory = async (storyId: string) => {
    try {
      await api.delete(`/stories/${storyId}`);
      setStories((prev) => prev.filter((s) => s.id !== storyId));
      if (activeStory?.id === storyId) {
        setActiveStory(null);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao excluir story";
      setErrorMsg(msg);
    } finally {
      setDeletingStory(null);
    }
  };

  const handleSaveTitle = async () => {
    if (!activeStory || !newTitle.trim() || newTitle === activeStory.title) {
      setEditingTitle(false);
      return;
    }
    try {
      await api.put(`/stories/${activeStory.id}`, { title: newTitle });
      setActiveStory({ ...activeStory, title: newTitle });
      setStories((prev) =>
        prev.map((s) => (s.id === activeStory.id ? { ...s, title: newTitle } : s))
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Erro ao atualizar título";
      setErrorMsg(msg);
    } finally {
      setEditingTitle(false);
    }
  };

  const currentScene = activeStory?.scenes?.[activeScene];

  if (activeStory) {
    return (
      <AppLayout>
        <div className="space-y-6">
          {errorMsg && (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
              {errorMsg}
              <button className="ml-2 underline" onClick={() => setErrorMsg(null)}>
                fechar
              </button>
            </div>
          )}

          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => setActiveStory(null)}>
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div className="flex-1">
              {editingTitle ? (
                <Input
                  autoFocus
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  onBlur={handleSaveTitle}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveTitle();
                    if (e.key === "Escape") setEditingTitle(false);
                  }}
                  className="text-2xl font-bold tracking-tight h-auto py-1 px-2"
                />
              ) : (
                <h1
                  className="text-2xl font-bold tracking-tight cursor-pointer hover:text-primary/80 inline-flex items-center gap-2 group"
                  onClick={() => {
                    setEditingTitle(true);
                    setNewTitle(activeStory.title);
                  }}
                >
                  {activeStory.title}
                  <Pencil className="h-4 w-4 text-muted-foreground/50 hover:text-foreground transition-colors" />
                </h1>
              )}
              <p className="text-sm text-muted-foreground">{activeStory.summary}</p>
            </div>
          </div>

          {/* Navegação de cenas */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            {activeStory.scenes.map((scene, i) => (
              <button
                key={scene.id}
                onClick={() => setActiveScene(i)}
                className={`shrink-0 rounded-lg border px-3 py-2 text-xs transition-colors ${
                  activeScene === i
                    ? "border-primary bg-primary/10 text-primary"
                    : "hover:bg-muted text-muted-foreground"
                }`}
              >
                <span className="flex items-center gap-1.5">
                  {scene.videoUrl && <Film className="h-3 w-3" />}
                  {scene.audioUrl && <Volume2 className="h-3 w-3" />}
                  Cena {scene.order}: {scene.title}
                </span>
              </button>
            ))}
          </div>

          {/* Cena ativa */}
          {currentScene && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <Badge variant="outline" className="w-fit">
                        Cena {currentScene.order} de {activeStory.scenes.length}
                      </Badge>
                      <div className="flex gap-1">
                        {!currentScene.audioUrl && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={generatingScene === currentScene.id}
                            onClick={() => handleGenerateSceneAudio(currentScene.id)}
                          >
                            {generatingScene === currentScene.id ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <Volume2 className="mr-1 h-3 w-3" />
                            )}
                            Narrar
                          </Button>
                        )}
                        {currentScene.imageUrl && !currentScene.videoUrl && (
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={generatingScene === currentScene.id}
                            onClick={() => handleGenerateSceneVideo(currentScene.id)}
                          >
                            {generatingScene === currentScene.id ? (
                              <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                            ) : (
                              <Film className="mr-1 h-3 w-3" />
                            )}
                            Animar
                          </Button>
                        )}
                      </div>
                    </div>
                    <CardTitle className="mt-2">{currentScene.title}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {currentScene.audioUrl && (
                      <div className="mb-4">
                        <AudioPlayer src={currentScene.audioUrl} />
                      </div>
                    )}

                    <div className="prose prose-sm max-w-none">
                      <p className="whitespace-pre-wrap leading-relaxed">
                        {currentScene.narration}
                      </p>
                    </div>

                    {currentScene.quotes && (currentScene.quotes as string[]).length > 0 && (
                      <>
                        <Separator className="my-4" />
                        <div className="space-y-2">
                          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Vozes dos participantes
                          </p>
                          {(currentScene.quotes as string[]).map((quote, i) => (
                            <div key={i} className="flex items-start gap-2 rounded-lg bg-muted/50 p-3">
                              <MessageSquareQuote className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                              <p className="text-sm italic">&ldquo;{quote}&rdquo;</p>
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {currentScene.insightRef && (
                      <div className="mt-4 rounded-lg border-l-4 border-primary bg-primary/5 p-3">
                        <p className="text-xs font-medium text-muted-foreground">Insight relacionado</p>
                        <p className="text-sm font-medium">{currentScene.insightRef}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <div className="flex justify-between">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={activeScene === 0}
                    onClick={() => setActiveScene((p) => p - 1)}
                  >
                    Anterior
                  </Button>
                  <Button
                    size="sm"
                    disabled={activeScene === activeStory.scenes.length - 1}
                    onClick={() => setActiveScene((p) => p + 1)}
                  >
                    Próxima <ChevronRight className="ml-1 h-3 w-3" />
                  </Button>
                </div>
              </div>

              {/* Lado direito: mídia da cena */}
              <div className="space-y-4">
                {currentScene.videoUrl ? (
                  <div className="overflow-hidden rounded-xl border shadow-lg">
                    <video
                      key={currentScene.videoUrl}
                      src={`${API_BASE}${currentScene.videoUrl}`}
                      controls
                      loop
                      autoPlay
                      muted
                      className="w-full"
                    />
                  </div>
                ) : currentScene.imageUrl ? (
                  <div className="overflow-hidden rounded-xl border shadow-lg">
                    <img
                      src={currentScene.imageUrl?.startsWith("http") ? currentScene.imageUrl : `${API_BASE}${currentScene.imageUrl}`}
                      alt={currentScene.title}
                      className="w-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-64 items-center justify-center rounded-xl border-2 border-dashed bg-muted/20">
                    <div className="text-center">
                      <ImageIcon className="mx-auto h-10 w-10 text-muted-foreground/40" />
                      <p className="mt-2 text-sm text-muted-foreground">
                        Imagem não gerada
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Gere uma nova story com imagens habilitadas
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Video Apresentação */}
          <Separator />
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Presentation className="h-4 w-4" />
                    Vídeo Apresentação
                  </CardTitle>
                  <CardDescription>
                    Vídeo com apresentador IA narrando a pesquisa completa
                  </CardDescription>
                </div>
                {!generatingPresentation && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setAvatarDescription(activeStory.avatarDescription || "");
                      setAvatarDialogOpen(true);
                    }}
                  >
                    <Video className="mr-2 h-4 w-4" />
                    {activeStory.presentationVideoUrl ? "Regerar Vídeo" : "Gerar Vídeo Apresentação"}
                  </Button>
                )}
                {generatingPresentation && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Gerando... (pode levar vários minutos)
                  </div>
                )}
              </div>
            </CardHeader>
            <CardContent>
              {(() => {
                const urls = getPresentationUrls();
                if (urls.length > 0) {
                  return (
                    <div className="space-y-3">
                      <div className="overflow-hidden rounded-xl border shadow-lg">
                        <video
                          key={urls[presentationSegment] || urls[0]}
                          src={`${API_BASE}${urls[presentationSegment] || urls[0]}`}
                          controls
                          autoPlay
                          className="w-full"
                          onEnded={() => {
                            if (presentationSegment < urls.length - 1) {
                              setPresentationSegment((p) => p + 1);
                            }
                          }}
                        />
                      </div>
                      {urls.length > 1 && (
                        <div className="flex items-center justify-between">
                          <p className="text-xs text-muted-foreground">
                            Segmento {presentationSegment + 1} de {urls.length}
                          </p>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={presentationSegment === 0}
                              onClick={() => setPresentationSegment((p) => p - 1)}
                            >
                              Anterior
                            </Button>
                            <Button
                              size="sm"
                              disabled={presentationSegment === urls.length - 1}
                              onClick={() => setPresentationSegment((p) => p + 1)}
                            >
                              Próximo
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                }
                if (generatingPresentation) {
                  return (
                    <div className="flex h-40 items-center justify-center rounded-xl border-2 border-dashed bg-muted/20">
                      <div className="text-center">
                        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
                        <p className="mt-2 text-sm text-muted-foreground">
                          Gerando segmentos de vídeo...
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Cada segmento leva cerca de 1-2 minutos
                        </p>
                      </div>
                    </div>
                  );
                }
                return (
                  <div className="flex h-40 items-center justify-center rounded-xl border-2 border-dashed bg-muted/20">
                    <div className="text-center">
                      <Presentation className="mx-auto h-8 w-8 text-muted-foreground/40" />
                      <p className="mt-2 text-sm text-muted-foreground">
                        Nenhum vídeo de apresentação gerado
                      </p>
                    </div>
                  </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* Narrativa completa */}
          {activeStory.narrative && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Narrativa Executiva Completa</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="prose prose-sm max-w-none">
                  <p className="whitespace-pre-wrap leading-relaxed">
                    {activeStory.narrative}
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Dialog Avatar - Configurar Apresentador */}
          <Dialog open={avatarDialogOpen} onOpenChange={setAvatarDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Configurar Apresentador</DialogTitle>
                <DialogDescription>
                  Descreva como deve ser o apresentador do vídeo. Deixe em branco para usar o padrão.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 py-2">
                <div className="space-y-2">
                  <Label htmlFor="avatar-desc">Descrição do apresentador</Label>
                  <Textarea
                    id="avatar-desc"
                    rows={3}
                    value={avatarDescription}
                    onChange={(e) => setAvatarDescription(e.target.value)}
                    placeholder="Ex: Homem de 40 anos, cabelo grisalho, terno azul marinho, em um escritório moderno com iluminação quente"
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  A narrativa será dividida em segmentos de vídeo. Cada segmento leva 1-2 minutos para gerar.
                </p>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setAvatarDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button onClick={handleGeneratePresentation} disabled={generatingPresentation}>
                  {generatingPresentation ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Gerando...
                    </>
                  ) : (
                    <>
                      <Video className="mr-2 h-4 w-4" />
                      Gerar Vídeo
                    </>
                  )}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        {errorMsg && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {errorMsg}
            <button className="ml-2 underline" onClick={() => setErrorMsg(null)}>
              fechar
            </button>
          </div>
        )}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/studies/${studyId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Stories</h1>
              <p className="text-sm text-muted-foreground">
                Narrativas executivas com cenas ilustradas por IA
              </p>
            </div>
          </div>
        </div>

        {/* Opções de geração */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Gerar Nova Story</CardTitle>
            <CardDescription>
              Escolha o nível de geração de mídia para sua narrativa
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <button
                onClick={() => handleGenerate("text")}
                disabled={generating}
                className="flex flex-col items-center gap-2 rounded-lg border p-4 text-center transition-colors hover:bg-muted disabled:opacity-50"
              >
                <Sparkles className="h-6 w-6 text-muted-foreground" />
                <span className="text-sm font-medium">Apenas Texto</span>
                <span className="text-xs text-muted-foreground">Narrativa + cenas em texto</span>
              </button>
              <button
                onClick={() => handleGenerate("images")}
                disabled={generating}
                className="flex flex-col items-center gap-2 rounded-lg border p-4 text-center transition-colors hover:bg-muted disabled:opacity-50"
              >
                <ImageIcon className="h-6 w-6 text-blue-500" />
                <span className="text-sm font-medium">Com Imagens</span>
                <span className="text-xs text-muted-foreground">+ ilustrações geradas por IA</span>
              </button>
              <button
                onClick={() => handleGenerate("videos")}
                disabled={generating}
                className="flex flex-col items-center gap-2 rounded-lg border p-4 text-center transition-colors hover:bg-muted disabled:opacity-50"
              >
                <Film className="h-6 w-6 text-purple-500" />
                <span className="text-sm font-medium">Com Vídeos</span>
                <span className="text-xs text-muted-foreground">+ animação das cenas</span>
              </button>
              <button
                onClick={() => handleGenerate("full")}
                disabled={generating}
                className="flex flex-col items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 p-4 text-center transition-colors hover:bg-primary/10 disabled:opacity-50"
              >
                <Video className="h-6 w-6 text-primary" />
                <span className="text-sm font-medium">Completo</span>
                <span className="text-xs text-muted-foreground">Vídeos + narração em voz</span>
              </button>
            </div>
            {generating && (
              <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                Gerando story... isso pode levar alguns minutos
              </div>
            )}
          </CardContent>
        </Card>

        {loading ? (
          <div className="flex h-32 items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : stories.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-16">
            <BookOpen className="mb-4 h-12 w-12 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold">Nenhuma Story ainda</h3>
            <p className="mt-1 max-w-md text-center text-sm text-muted-foreground">
              Stories transformam seus insights em narrativas visuais e executivas.
              Gere insights a partir das entrevistas primeiro, depois crie uma Story.
            </p>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {stories.map((story) => (
              <Card
                key={story.id}
                className="cursor-pointer transition-shadow hover:shadow-md"
                onClick={() => loadStory(story.id)}
              >
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <CardTitle className="text-base">{story.title}</CardTitle>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">
                        {story._count?.scenes || 0} cenas
                      </Badge>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeletingStory(story.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                  <CardDescription className="line-clamp-2">
                    {story.summary}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">
                    {formatDate(story.createdAt)}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        <Dialog open={avatarDialogOpen} onOpenChange={setAvatarDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Configurar Apresentador</DialogTitle>
              <DialogDescription>
                Descreva como deve ser o apresentador do vídeo. Deixe em branco para usar o padrão.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3 py-2">
              <div className="space-y-2">
                <Label htmlFor="avatar-desc">Descrição do apresentador</Label>
                <Textarea
                  id="avatar-desc"
                  rows={3}
                  value={avatarDescription}
                  onChange={(e) => setAvatarDescription(e.target.value)}
                  placeholder="Ex: Homem de 40 anos, cabelo grisalho, terno azul marinho, em um escritório moderno com iluminação quente"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                A narrativa será dividida em segmentos de vídeo. Cada segmento leva 1-2 minutos para gerar.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAvatarDialogOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={handleGeneratePresentation} disabled={generatingPresentation}>
                {generatingPresentation ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Gerando...
                  </>
                ) : (
                  <>
                    <Video className="mr-2 h-4 w-4" />
                    Gerar Vídeo
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!deletingStory} onOpenChange={(open) => { if (!open) setDeletingStory(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Excluir Story</DialogTitle>
              <DialogDescription>
                Tem certeza que deseja excluir esta story? Esta ação não pode ser desfeita.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeletingStory(null)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  if (deletingStory) handleDeleteStory(deletingStory);
                }}
              >
                Excluir
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppLayout>
  );
}
