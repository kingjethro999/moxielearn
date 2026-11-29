import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, workspaces } from "@/lib/db";
import { authServer } from "@/lib/auth";
import { clearGuest, guestOwner, identity, startGuest } from "@/lib/session";

export async function GET() {
  const viewer = await identity();
  return Response.json(
    {
      viewer: viewer ? { kind: viewer.kind, name: viewer.name } : null,
      accounts: Boolean(authServer()),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

export async function POST(request: Request) {
  const { action } = await request.json();
  const viewer = await identity();
  if (action === "guest") {
    if (!viewer) await startGuest(new URL(request.url).protocol === "https:");
  } else if (action === "claim") {
    if (viewer?.kind !== "account")
      return Response.json(
        { error: "Sign in to keep this notebook." },
        { status: 401 },
      );
    const guest = await guestOwner();
    if (guest) {
      await db
        .update(workspaces)
        .set({ ownerId: viewer.owner })
        .where(eq(workspaces.ownerId, guest));
      await clearGuest();
    }
  } else if (action === "leave") {
    if (viewer?.kind === "account") {
      const result = await authServer()?.signOut();
      if (result?.error)
        return Response.json(
          { error: "Sign-out failed. Please retry." },
          { status: 502 },
        );
    }
    const jar = await cookies();
    for (const item of jar.getAll()) {
      if (item.name.startsWith("__Secure-neon-auth.")) {
        jar.set(item.name, "", {
          path: "/",
          httpOnly: true,
          secure: true,
          sameSite: "lax",
          maxAge: 0,
        });
      }
    }
    await clearGuest();
  } else return Response.json({ error: "Unknown action." }, { status: 400 });
  return Response.json({ ok: true });
}
