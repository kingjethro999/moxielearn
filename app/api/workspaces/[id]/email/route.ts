import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db, studyArtifacts } from "@/lib/db";
import { ownedWorkspace } from "@/lib/workspaces";
import { identity } from "@/lib/session";
import { artifactText } from "@/lib/artifact";
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const viewer = await identity();
  if (!(await ownedWorkspace(id, viewer)))
    return Response.json({ error: "Project not found." }, { status: 404 });
  if (viewer?.kind !== "account" || !viewer.email)
    return Response.json(
      {
        error:
          "Use a verified account email for delivery, or download Markdown.",
      },
      { status: 403 },
    );
  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD)
    return Response.json(
      { error: "Email delivery is unavailable." },
      { status: 503 },
    );
  const body = z
    .object({ artifactId: z.string().uuid() })
    .safeParse(await req.json());
  if (!body.success)
    return Response.json({ error: "Choose a study set." }, { status: 400 });
  const [art] = await db
    .select()
    .from(studyArtifacts)
    .where(
      and(
        eq(studyArtifacts.id, body.data.artifactId),
        eq(studyArtifacts.workspaceId, id),
      ),
    );
  if (!art)
    return Response.json({ error: "Study set not found." }, { status: 404 });
  try {
    const mail = (await import("nodemailer")).default;
    const transport = mail.createTransport({
      service: "gmail",
      connectionTimeout: 12000,
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });
    await transport.sendMail({
      from: process.env.GMAIL_USER,
      to: viewer.email,
      subject: art.title + " | Moxie Learn",
      text: artifactText(art),
    });
    return Response.json({ ok: true });
  } catch {
    return Response.json(
      { error: "Could not send email. You can still download the study set." },
      { status: 502 },
    );
  }
}
