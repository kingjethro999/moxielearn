import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  ActivityStep,
  AttachmentRef,
  CitationRef,
  RunStatus,
  ToolTrace,
} from "../types";
export type {
  ActivityStep,
  AttachmentRef,
  CitationRef,
  RunStatus,
  ToolTrace,
} from "../types";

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

export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: text("owner_id").notNull(),
    title: text("title").notNull(),
    category: text("category").notNull().default("Research Project"),
    topic: text("topic").notNull().default(""),
    description: text("description").notNull().default(""),
    outline: jsonb("outline").$type<WorkspaceOutline | null>().default(null),
    activeDataset: text("active_dataset"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("workspaces_owner_idx").on(t.ownerId)],
);

export const workspaceMessages = pgTable(
  "workspace_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // "user" | "assistant" | "system"
    content: text("content").notNull(),
    modelUsed: text("model_used"),
    provider: text("provider"),
    citations: jsonb("citations").$type<CitationRef[]>().default([]).notNull(),
    toolTraces: jsonb("tool_traces").$type<ToolTrace[]>().default([]).notNull(),
    activity: jsonb("activity").$type<ActivityStep[]>().default([]).notNull(),
    attachments: jsonb("attachments")
      .$type<AttachmentRef[]>()
      .default([])
      .notNull(),
    replyTo: uuid("reply_to"),
    runStatus: text("run_status").$type<RunStatus>(),
    runExpiresAt: timestamp("run_expires_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index("messages_workspace_idx").on(t.workspaceId),
    uniqueIndex("messages_reply_to_idx").on(t.replyTo),
  ],
);

export const workspaceSources = pgTable(
  "workspace_sources",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    url: text("url"),
    sourceType: text("source_type").notNull(), // "web" | "docs" | "pdf" | "csv" | "image" | "audio" | "dataset"
    provider: text("provider").notNull().default("manual"),
    content: text("content").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    storageKey: text("storage_key"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .default({})
      .notNull(),
    pinned: boolean("pinned").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("sources_workspace_idx").on(t.workspaceId)],
);

export const workspaceNotes = pgTable(
  "workspace_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    content: text("content").notNull(),
    tags: jsonb("tags").$type<string[]>().default([]).notNull(),
    pinned: boolean("pinned").default(true).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("notes_workspace_idx").on(t.workspaceId)],
);

export const studyArtifacts = pgTable(
  "study_artifacts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // "flashcards" | "quiz" | "guide"
    title: text("title").notNull(),
    payload: jsonb("payload").$type<StudyPayload>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index("study_workspace_idx").on(t.workspaceId)],
);

export { publicDatasetSnapshots } from "./public-datasets";
