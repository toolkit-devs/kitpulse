"use client";

import { useEffect, useState } from "react";
import { AppLayout } from "@/components/layout/app-layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/utils";
import { STUDY_STATUS_LABELS } from "@kit-pulse/shared";
import {
  FlaskConical,
  Video,
  Lightbulb,
  Plus,
  ArrowRight,
} from "lucide-react";
import Link from "next/link";

interface Study {
  id: string;
  title: string;
  status: string;
  description?: string;
  updatedAt: string;
  _count: { interviews: number; insights: number };
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [studies, setStudies] = useState<Study[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get<{ data: Study[] }>("/studies")
      .then((res) => setStudies(res.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const totalInterviews = studies.reduce((sum, s) => sum + s._count.interviews, 0);
  const totalInsights = studies.reduce((sum, s) => sum + s._count.insights, 0);
  const activeStudies = studies.filter((s) => s.status === "ACTIVE").length;

  return (
    <AppLayout>
      <div className="space-y-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Olá, {user?.name?.split(" ")[0]}
          </h1>
          <p className="mt-1 text-muted-foreground">
            Aqui está um resumo da sua pesquisa.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Total de Pesquisas</CardTitle>
              <FlaskConical className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{studies.length}</div>
              <p className="text-xs text-muted-foreground">
                {activeStudies} ativo{activeStudies !== 1 ? "s" : ""}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Entrevistas</CardTitle>
              <Video className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalInterviews}</div>
              <p className="text-xs text-muted-foreground">em todas as pesquisas</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Insights</CardTitle>
              <Lightbulb className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{totalInsights}</div>
              <p className="text-xs text-muted-foreground">gerados pela IA</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Ação Rápida</CardTitle>
              <Plus className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <Link href="/studies/new">
                <Button size="sm" className="w-full">
                  <Plus className="mr-1 h-3 w-3" />
                  Nova Pesquisa
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>

        <div>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-semibold">Pesquisas Recentes</h2>
            <Link href="/studies">
              <Button variant="ghost" size="sm">
                Ver todos <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </div>

          {loading ? (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="animate-pulse">
                  <CardHeader>
                    <div className="h-5 w-3/4 rounded bg-muted" />
                    <div className="h-4 w-1/2 rounded bg-muted" />
                  </CardHeader>
                  <CardContent>
                    <div className="h-4 w-full rounded bg-muted" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : studies.length === 0 ? (
            <Card className="flex flex-col items-center justify-center py-12">
              <FlaskConical className="mb-4 h-12 w-12 text-muted-foreground/50" />
              <h3 className="text-lg font-semibold">Nenhuma pesquisa ainda</h3>
              <p className="mb-4 text-sm text-muted-foreground">
                Crie sua primeira pesquisa para começar a pesquisar.
              </p>
              <Link href="/studies/new">
                <Button>
                  <Plus className="mr-2 h-4 w-4" />
                  Criar Primeira Pesquisa
                </Button>
              </Link>
            </Card>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {studies.slice(0, 6).map((study) => (
                <Link key={study.id} href={`/studies/${study.id}`}>
                  <Card className="cursor-pointer transition-shadow hover:shadow-md">
                    <CardHeader>
                      <div className="flex items-start justify-between">
                        <CardTitle className="text-base">{study.title}</CardTitle>
                        <Badge variant="secondary">
                          {STUDY_STATUS_LABELS[study.status] || study.status}
                        </Badge>
                      </div>
                      {study.description && (
                        <p className="line-clamp-2 text-sm text-muted-foreground">
                          {study.description}
                        </p>
                      )}
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-4 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Video className="h-3 w-3" /> {study._count.interviews} entrevistas
                        </span>
                        <span className="flex items-center gap-1">
                          <Lightbulb className="h-3 w-3" /> {study._count.insights} insights
                        </span>
                        <span className="ml-auto">{formatDate(study.updatedAt)}</span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppLayout>
  );
}
