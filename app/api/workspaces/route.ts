import { publicWorkspace } from "@/lib/workspaces";
import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db, workspaceNotes, workspaces } from "@/lib/db";
import { observationNote, observationSchema } from "@/lib/datasets";
import { identity } from "@/lib/session";
import { collectionFor } from "@/lib/collections";

const signedOut = () =>
  Response.json(
    { error: "Sign in or start a guest notebook." },
    { status: 401 },
  );
const schema = z.object({
  title: z.string().trim().min(1).max(200),
  topic: z.string().max(500).default(""),
  description: z.string().max(4000).default(""),
  category: z.string().trim().min(1).max(80).default("Research project"),
  activeDataset: z
    .string()
    .refine((v) => Boolean(collectionFor(v)))
    .nullable()
    .optional(),
  observation: observationSchema.optional(),
});
export async function GET() {
  const viewer = await identity();
  if (!viewer) return signedOut();
  const rows = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.ownerId, viewer.owner))
    .orderBy(desc(workspaces.updatedAt));
  return Response.json({ workspaces: rows.map(publicWorkspace) });
}
export async function POST(req: Request) {
  const viewer = await identity();
  if (!viewer) return signedOut();
  const data = schema.safeParse(await req.json().catch(() => null));
  if (!data.success)
    return Response.json(
      { error: "Check the title, project type and dataset." },
      { status: 400 },
    );
  const { observation, ...fields } = data.data;
  const id = randomUUID();
  const insert = db
    .insert(workspaces)
    .values({ ...fields, id, ownerId: viewer.owner })
    .returning();
  if (observation) {
    const note =
      observation.file === fields.activeDataset &&
      (await observationNote(observation));
    if (!note)
      return Response.json(
        { error: "The selected observation is missing from this dataset." },
        { status: 400 },
      );
    const [[row]] = await db.batch([
      insert,
      db.insert(workspaceNotes).values({ ...note, workspaceId: id }),
    ]);
    return Response.json({ workspace: publicWorkspace(row) }, { status: 201 });
  }
  const [row] = await insert;
  return Response.json({ workspace: publicWorkspace(row) }, { status: 201 });
}
