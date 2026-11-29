import "server-only";
import { and, eq } from "drizzle-orm";
import { db, workspaces } from "@/lib/db";
import { identity, type Identity } from "@/lib/session";

export async function ownedWorkspace(id: string, resolved?: Identity | null) {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) return null;
  const viewer = resolved === undefined ? await identity() : resolved;
  if (!viewer) return null;
  const [row] = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, id), eq(workspaces.ownerId, viewer.owner)));
  return row ?? null;
}

export function publicWorkspace(row: typeof workspaces.$inferSelect) {
  const {
    id,
    title,
    category,
    description,
    topic,
    outline,
    activeDataset,
    createdAt,
    updatedAt,
  } = row;
  return {
    id,
    title,
    category,
    description,
    topic,
    outline,
    activeDataset,
    createdAt,
    updatedAt,
  };
}
