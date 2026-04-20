export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CreateStudyInput {
  title: string;
  description?: string;
  objective?: string;
  brief?: string;
}

export interface UpdateStudyInput {
  title?: string;
  description?: string;
  objective?: string;
  brief?: string;
  status?: "DRAFT" | "ACTIVE" | "PAUSED" | "COMPLETED" | "ARCHIVED";
}

export interface DiscussionGuideSection {
  id: string;
  title: string;
  description?: string;
  questions: DiscussionGuideQuestion[];
  order: number;
}

export interface DiscussionGuideQuestion {
  id: string;
  text: string;
  type: "open" | "probing" | "closing";
  followUps?: string[];
  notes?: string;
  order: number;
}

export interface CreateInterviewInput {
  studyId: string;
  participantName: string;
  participantEmail?: string;
  scheduledAt?: string;
}

export interface TranscriptSegmentData {
  speaker: string;
  text: string;
  startTime: number;
  endTime: number;
  confidence?: number;
}

export interface InsightData {
  title: string;
  content: string;
  evidence?: string;
  quotes?: string[];
  sentiment?: "positive" | "negative" | "neutral" | "mixed";
  importance?: number;
  themeId?: string;
}

export interface AIProviderConfig {
  provider: "openai" | "anthropic";
  model: string;
  temperature?: number;
  maxTokens?: number;
}

export interface InterviewModerationContext {
  studyObjective: string;
  discussionGuide: DiscussionGuideSection[];
  transcriptSoFar: TranscriptSegmentData[];
  currentQuestion?: string;
}
