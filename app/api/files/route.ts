import { and, eq } from "drizzle-orm";
import { db, workspaceSources, workspaces } from "@/lib/db";
import { identity } from "@/lib/session";
import { presignGet, storageEnabled } from "@/lib/storage";

export async function GET(req: Request) {
  const viewer = await identity();
  if (!viewer)
    return Response.json(
      { error: "Sign in or open a guest notebook." },
      { status: 401 },
    );
  const key = new URL(req.url).searchParams.get("key");
  if (!key) return Response.json({ error: "Choose a file." }, { status: 400 });
  const [source] = await db
    .select({ id: workspaceSources.id })
    .from(workspaceSources)
    .innerJoin(workspaces, eq(workspaces.id, workspaceSources.workspaceId))
    .where(
      and(
        eq(workspaceSources.storageKey, key),
        eq(workspaces.ownerId, viewer.owner),
      ),
    )
    .limit(1);
  if (!source)
    return Response.json({ error: "File not found." }, { status: 404 });
  if (!storageEnabled())
    return Response.json(
      { error: "File storage is unavailable." },
      { status: 503 },
    );
  return Response.redirect(await presignGet(key, 120), 302);
}
