import { NextResponse, type NextRequest } from "next/server";

// Resource ownership is checked by each route. Reject cross-origin mutations before parsing their bodies.
export function proxy(request: NextRequest) {
  const origin = request.headers.get("origin");
  // Next can canonicalize a loopback IP to localhost. The browser signs its
  // Origin using the actual Host header, including the port.
  const host = request.headers.get("host");
  const sameOrigin = host
    ? origin === request.nextUrl.protocol + "//" + host
    : origin === request.nextUrl.origin;
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    origin &&
    !sameOrigin &&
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
