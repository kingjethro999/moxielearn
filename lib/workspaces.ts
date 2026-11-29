import "server-only";
import { and, eq } from "drizzle-orm";
import { db, workspaces } from "@/lib/db";
import { collectionFor } from "./collections";
import { projectSourceId } from "./project-dataset-ref";
import { identity, type Identity } from "@/lib/session";

export async function ownedWorkspace(id: string, resolved?: Identity | null) {
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id)) return null;
  const viewer = resolved === undefined ? await identity() : resolved;
  if (!viewer) return null;
  const [row] = await db
    .select()
    .from(workspaces)
    .where(and(eq(workspaces.id, id), eq(workspaces.ownerId, viewer.owner)));
  if (
    row &&
    !collectionFor(row.activeDataset) &&
    !projectSourceId(row.activeDataset)
  )
    row.activeDataset = null;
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
    activeDataset:
      collectionFor(activeDataset) || projectSourceId(activeDataset)
        ? activeDataset
        : null,
    createdAt,
    updatedAt,
  };
}
