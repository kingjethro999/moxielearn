import { NextResponse, type NextRequest } from "next/server";

// Resource ownership is checked by each route. Reject cross-origin mutations before parsing their bodies.
export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    origin &&
    origin !== request.nextUrl.origin &&
    origin !== process.env.APP_ORIGIN
  ) {
    return NextResponse.json(
      { error: "This action must originate from Moxie Learn." },
      { status: 403 },
    );
  }
  return NextResponse.next();
}
export const config = { matcher: "/api/:path*" };
