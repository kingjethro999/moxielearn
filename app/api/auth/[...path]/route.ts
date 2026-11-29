import { authServer } from "@/lib/auth";
import type { NextRequest } from "next/server";

async function handle(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const auth = authServer();
  if (!auth)
    return Response.json(
      {
        message:
          "Account access needs Neon Auth configuration. Guest notebooks are available.",
      },
      { status: 503 },
    );
  const handlers = auth.handler();
  return handlers[request.method as keyof typeof handlers](request, context);
}
export {
  handle as GET,
  handle as POST,
  handle as PUT,
  handle as PATCH,
  handle as DELETE,
};
