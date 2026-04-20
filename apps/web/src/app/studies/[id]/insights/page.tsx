"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { api } from "@/lib/api";
import {
  ArrowLeft,
  Lightbulb,
  Download,
  Tag,
  MessageSquareQuote,
  TrendingUp,
  TrendingDown,
  Minus,
  AlertTriangle,
  BarChart3,
  Plus,
  Pencil,
  Trash2,
} from "lucide-react";

interface Theme {
  id: string;
  name: string;
  description?: string;
  color?: string;
  _count: { insights: number };
}

interface Insight {
  id: string;
  title: string;
  content: string;
  evidence?: string;
  quotes?: string[];
  sentiment?: string;
  importance: number;
  theme?: { id: string; name: string; color?: string } | null;
  interview?: { id: string; participantName: string } | null;
}

const sentimentConfig: Record<string, { icon: React.ReactNode; label: string; color: string }> = {
  positive: { icon: <TrendingUp className="h-3 w-3" />, label: "Positivo", color: "text-emerald-600" },
  negative: { icon: <TrendingDown className="h-3 w-3" />, label: "Negativo", color: "text-red-600" },
  neutral: { icon: <Minus className="h-3 w-3" />, label: "Neutro", color: "text-gray-500" },
  mixed: { icon: <AlertTriangle className="h-3 w-3" />, label: "Misto", color: "text-amber-600" },
};

interface InsightFormData {
  title: string;
  content: string;
  sentiment: string;
  importance: number;
}

const defaultFormData: InsightFormData = {
  title: "",
  content: "",
  sentiment: "NEUTRAL",
  importance: 3,
};

export default function StudyInsightsPage() {
  const { id: studyId } = useParams<{ id: string }>();
  const [insights, setInsights] = useState<Insight[]>([]);
  const [themes, setThemes] = useState<Theme[]>([]);
  const [selectedTheme, setSelectedTheme] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [activeInsight, setActiveInsight] = useState<Insight | null>(null);
  const [formData, setFormData] = useState<InsightFormData>(defaultFormData);
  const [saving, setSaving] = useState(false);

  const fetchData = useCallback(() => {
    if (!studyId) return;
    Promise.all([
      api.get<{ data: Insight[] }>(`/insights/study/${studyId}`),
      api.get<{ data: Theme[] }>(`/insights/study/${studyId}/themes`),
    ])
      .then(([insightsRes, themesRes]) => {
        setInsights(insightsRes.data);
        setThemes(themesRes.data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [studyId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleCreate = async () => {
    if (!formData.title.trim() || !formData.content.trim()) return;
    setSaving(true);
    try {
      await api.post("/insights", {
        studyId,
        title: formData.title,
        content: formData.content,
        sentiment: formData.sentiment,
        importance: formData.importance,
      });
      setCreateOpen(false);
      setFormData(defaultFormData);
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async () => {
    if (!activeInsight || !formData.title.trim() || !formData.content.trim()) return;
    setSaving(true);
    try {
      await api.put(`/insights/${activeInsight.id}`, {
        title: formData.title,
        content: formData.content,
        sentiment: formData.sentiment,
        importance: formData.importance,
      });
      setEditOpen(false);
      setActiveInsight(null);
      setFormData(defaultFormData);
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activeInsight) return;
    setSaving(true);
    try {
      await api.delete(`/insights/${activeInsight.id}`);
      setDeleteOpen(false);
      setActiveInsight(null);
      fetchData();
    } catch (err) {
      console.error(err);
    } finally {
      setSaving(false);
    }
  };

  const openEditDialog = (insight: Insight) => {
    setActiveInsight(insight);
    setFormData({
      title: insight.title,
      content: insight.content,
      sentiment: (insight.sentiment || "NEUTRAL").toUpperCase(),
      importance: insight.importance,
    });
    setEditOpen(true);
  };

  const openDeleteDialog = (insight: Insight) => {
    setActiveInsight(insight);
    setDeleteOpen(true);
  };

  const filteredInsights = selectedTheme
    ? insights.filter((i) => i.theme?.id === selectedTheme)
    : insights;

  const sentimentCounts = insights.reduce(
    (acc, i) => {
      const s = i.sentiment || "neutral";
      acc[s] = (acc[s] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );

  const handleExportJSON = () => {
    const data = { insights, themes, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `insights-${studyId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    const headers = ["Título", "Conteúdo", "Tema", "Sentimento", "Importância", "Participante", "Evidência"];
    const rows = insights.map((i) => [
      i.title,
      i.content,
      i.theme?.name || "",
      i.sentiment || "",
      String(i.importance),
      i.interview?.participantName || "",
      i.evidence || "",
    ]);

    const csvContent = [headers, ...rows]
      .map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob(["\uFEFF" + csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `insights-${studyId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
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

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href={`/studies/${studyId}`}>
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-4 w-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Insights da Pesquisa</h1>
              <p className="text-sm text-muted-foreground">
                {insights.length} insights em {themes.length} temas
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCSV}>
              <Download className="mr-2 h-4 w-4" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportJSON}>
              <Download className="mr-2 h-4 w-4" />
              JSON
            </Button>
            <Button size="sm" onClick={() => { setFormData(defaultFormData); setCreateOpen(true); }}>
              <Plus className="mr-2 h-4 w-4" />
              Novo Insight
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total</CardTitle>
              <Lightbulb className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{insights.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Temas</CardTitle>
              <Tag className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{themes.length}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Sentimento</CardTitle>
              <BarChart3 className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="flex gap-3 text-xs">
                {Object.entries(sentimentCounts).map(([key, count]) => {
                  const config = sentimentConfig[key];
                  return config ? (
                    <span key={key} className={`flex items-center gap-1 ${config.color}`}>
                      {config.icon} {count}
                    </span>
                  ) : null;
                })}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Alta Importância</CardTitle>
              <TrendingUp className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                {insights.filter((i) => i.importance >= 4).length}
              </div>
            </CardContent>
          </Card>
        </div>

        {themes.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant={selectedTheme === null ? "default" : "outline"}
              size="sm"
              onClick={() => setSelectedTheme(null)}
            >
              Todos ({insights.length})
            </Button>
            {themes.map((theme) => (
              <Button
                key={theme.id}
                variant={selectedTheme === theme.id ? "default" : "outline"}
                size="sm"
                onClick={() => setSelectedTheme(theme.id)}
              >
                {theme.name} ({theme._count.insights})
              </Button>
            ))}
          </div>
        )}

        <Separator />

        {filteredInsights.length === 0 ? (
          <Card className="flex flex-col items-center justify-center py-12">
            <Lightbulb className="mb-4 h-10 w-10 text-muted-foreground/50" />
            <h3 className="text-lg font-semibold">Nenhum insight ainda</h3>
            <p className="text-sm text-muted-foreground">
              Insights serão gerados após as entrevistas serem processadas pela IA.
            </p>
          </Card>
        ) : (
          <div className="space-y-4">
            {filteredInsights.map((insight) => {
              const sentimentInfo = sentimentConfig[insight.sentiment || "neutral"];
              return (
                <Card key={insight.id}>
                  <CardContent className="p-5">
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div className="flex items-center gap-2">
                        <h3 className="font-semibold">{insight.title}</h3>
                        <div className="flex items-center gap-1">
                          {Array.from({ length: 5 }, (_, i) => (
                            <div
                              key={i}
                              className={`h-1.5 w-1.5 rounded-full ${
                                i < insight.importance ? "bg-primary" : "bg-muted"
                              }`}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="flex shrink-0 gap-1">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEditDialog(insight)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => openDeleteDialog(insight)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <p className="text-sm text-muted-foreground">{insight.content}</p>

                    {insight.evidence && (
                      <div className="mt-3 rounded-md bg-muted/50 p-3">
                        <p className="text-xs font-medium text-muted-foreground mb-1">
                          Evidência:
                        </p>
                        <p className="text-xs">{insight.evidence}</p>
                      </div>
                    )}

                    {insight.quotes && (insight.quotes as string[]).length > 0 && (
                      <div className="mt-3 space-y-1">
                        {(insight.quotes as string[]).map((quote, i) => (
                          <div key={i} className="flex items-start gap-2">
                            <MessageSquareQuote className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground" />
                            <p className="text-xs italic text-muted-foreground">
                              &ldquo;{quote}&rdquo;
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 flex items-center gap-2 flex-wrap">
                      {insight.theme && (
                        <Badge variant="outline" className="text-xs">
                          <Tag className="mr-1 h-3 w-3" />
                          {insight.theme.name}
                        </Badge>
                      )}
                      {sentimentInfo && (
                        <Badge variant="secondary" className={`text-xs ${sentimentInfo.color}`}>
                          {sentimentInfo.icon}
                          <span className="ml-1">{sentimentInfo.label}</span>
                        </Badge>
                      )}
                      {insight.interview && (
                        <Badge variant="secondary" className="text-xs">
                          {insight.interview.participantName}
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Dialog de criação */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo Insight</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="create-title">Título *</Label>
              <Input
                id="create-title"
                value={formData.title}
                onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Título do insight"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-content">Conteúdo *</Label>
              <Textarea
                id="create-content"
                value={formData.content}
                onChange={(e) => setFormData((prev) => ({ ...prev, content: e.target.value }))}
                placeholder="Descreva o insight..."
                rows={4}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Sentimento</Label>
                <Select
                  value={formData.sentiment}
                  onValueChange={(value) => setFormData((prev) => ({ ...prev, sentiment: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="POSITIVE">Positivo</SelectItem>
                    <SelectItem value="NEGATIVE">Negativo</SelectItem>
                    <SelectItem value="NEUTRAL">Neutro</SelectItem>
                    <SelectItem value="MIXED">Misto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="create-importance">Importância (1-5)</Label>
                <Input
                  id="create-importance"
                  type="number"
                  min={1}
                  max={5}
                  value={formData.importance}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      importance: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                    }))
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreate} disabled={saving || !formData.title.trim() || !formData.content.trim()}>
              {saving ? "Salvando..." : "Criar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de edição */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Insight</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="edit-title">Título *</Label>
              <Input
                id="edit-title"
                value={formData.title}
                onChange={(e) => setFormData((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Título do insight"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-content">Conteúdo *</Label>
              <Textarea
                id="edit-content"
                value={formData.content}
                onChange={(e) => setFormData((prev) => ({ ...prev, content: e.target.value }))}
                placeholder="Descreva o insight..."
                rows={4}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Sentimento</Label>
                <Select
                  value={formData.sentiment}
                  onValueChange={(value) => setFormData((prev) => ({ ...prev, sentiment: value }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="POSITIVE">Positivo</SelectItem>
                    <SelectItem value="NEGATIVE">Negativo</SelectItem>
                    <SelectItem value="NEUTRAL">Neutro</SelectItem>
                    <SelectItem value="MIXED">Misto</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-importance">Importância (1-5)</Label>
                <Input
                  id="edit-importance"
                  type="number"
                  min={1}
                  max={5}
                  value={formData.importance}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      importance: Math.min(5, Math.max(1, Number(e.target.value) || 1)),
                    }))
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleEdit} disabled={saving || !formData.title.trim() || !formData.content.trim()}>
              {saving ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog de confirmação de exclusão */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Insight</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Tem certeza que deseja excluir o insight{" "}
            <strong>&ldquo;{activeInsight?.title}&rdquo;</strong>? Esta ação não pode ser desfeita.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={saving}>
              {saving ? "Excluindo..." : "Excluir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
