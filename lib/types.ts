// Client-facing mirrors of the Drizzle row types (dates arrive as ISO strings).

export interface WorkspaceOutline {
  overview: string;
  researchQuestions: string[];
  methodology: string[];
  milestones: Array<{
    id: string;
    title: string;
    detail: string;
    done: boolean;
  }>;
  keywords: string[];
}

export interface Workspace {
  id: string;
  title: string;
  category: string;
  topic: string;
  description: string;
  outline: WorkspaceOutline | null;
  activeDataset: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CitationRef {
  index: number;
  sourceId?: string;
  title: string;
  url?: string;
  provider?: string;
  excerpt?: string;
  evidenceKind?:
    "page" | "snippet" | "document" | "attachment" | "dataset" | "note";
}

export interface AttachmentRef {
  sourceId: string;
  title: string;
  sourceType: string;
  mime?: string;
}

export interface ActivityStep {
  id: string;
  stage: "search" | "read" | "parse" | "generate" | "save";
  label: string;
  status: "running" | "completed" | "partial" | "error";
  startedAt: string;
  finishedAt?: string;
  detail?: string;
  provider?: string;
  url?: string;
}

export type RunStatus = "running" | "complete" | "failed";

export interface ToolTrace {
  tool: string;
  query: string;
  provider: string;
  status: "completed" | "error";
  count?: number;
  ms?: number;
  model?: string;
  inputTokens?: number;
  outputTokens?: number;
  fellBack?: boolean;
}

export interface ChatMessage {
  id: string;
  workspaceId: string;
  role: "user" | "assistant" | "system";
  content: string;
  modelUsed: string | null;
  provider: string | null;
  citations: CitationRef[];
  toolTraces: ToolTrace[];
  activity: ActivityStep[];
  attachments: AttachmentRef[];
  replyTo: string | null;
  runStatus: RunStatus | null;
  createdAt: string;
}

export interface WorkspaceSource {
  id: string;
  workspaceId: string;
  title: string;
  url: string | null;
  sourceType: string;
  provider: string;
  content: string;
  excerpt: string;
  storageKey: string | null;
  metadata: Record<string, unknown>;
  pinned: boolean;
  createdAt: string;
}

export interface WorkspaceNote {
  id: string;
  workspaceId: string;
  title: string;
  content: string;
  tags: string[];
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FlashcardItem {
  id: string;
  front: string;
  back: string;
  sourceRef?: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceRef?: string;
}

export interface StudyGuidePayload {
  summary: string;
  keyConcepts: Array<{ term: string; definition: string }>;
  sections: Array<{ heading: string; bullets: string[] }>;
  practicePrompts: string[];
}

export type StudyPayload =
  | { kind: "flashcards"; cards: FlashcardItem[] }
  | { kind: "quiz"; questions: QuizQuestion[] }
  | { kind: "guide"; guide: StudyGuidePayload };

export interface StudyArtifact {
  id: string;
  workspaceId: string;
  kind: "flashcards" | "quiz" | "guide";
  title: string;
  payload: StudyPayload;
  createdAt: string;
}

export interface DatasetSummary {
  file: string;
  columns: string[];
  rows: number;
}

export interface DatasetDetail extends DatasetSummary {
  sample: Record<string, string>[];
  stats?: Record<string, { min: number; max: number; mean: number }>;
}
