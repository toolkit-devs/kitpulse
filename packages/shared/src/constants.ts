export const APP_NAME = "Kit-Pulse";

export const STUDY_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Rascunho",
  ACTIVE: "Ativo",
  PAUSED: "Pausado",
  COMPLETED: "Concluído",
  ARCHIVED: "Arquivado",
};

export const INTERVIEW_STATUS_LABELS: Record<string, string> = {
  SCHEDULED: "Agendada",
  IN_PROGRESS: "Em andamento",
  COMPLETED: "Concluída",
  CANCELLED: "Cancelada",
  FAILED: "Falhou",
};

export const STUDY_STATUS_COLORS: Record<string, string> = {
  DRAFT: "gray",
  ACTIVE: "green",
  PAUSED: "yellow",
  COMPLETED: "blue",
  ARCHIVED: "slate",
};

export const INTERVIEW_STATUS_COLORS: Record<string, string> = {
  SCHEDULED: "blue",
  IN_PROGRESS: "green",
  COMPLETED: "emerald",
  CANCELLED: "red",
  FAILED: "red",
};

export const DEFAULT_AI_CONFIG = {
  provider: "openai" as const,
  model: "gpt-4o",
  temperature: 0.7,
  maxTokens: 2048,
};
