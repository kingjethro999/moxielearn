import { createRealtime, rawSql } from "@neon/realtime/server";
import { identity } from "@/lib/session";
export async function POST() {
  const viewer = await identity();
  if (!viewer)
    return Response.json({ error: "Open a notebook first." }, { status: 401 });
  const url = process.env.NEON_REALTIME_URL,
    secret = process.env.NEON_REALTIME_SECRET;
  if (!url || !secret) return Response.json({ live: null });
  const db = decodeURIComponent(
    new URL((process.env.DATABASE_URL ?? process.env.DB)!).pathname.slice(1),
  );
  const realtime = createRealtime({ secret, db });
  const live = await realtime.seal({
    query: rawSql<{ id: string; updated_at: Date }>(
      "SELECT id, updated_at FROM public.workspaces WHERE owner_id = $1 ORDER BY updated_at DESC, id",
      [viewer.owner],
    ),
  });
  return Response.json(
    { url, live },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
