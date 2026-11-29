import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import { authServer } from "@/lib/auth";

const keys = process.env.NEON_AUTH_JWKS_URL
  ? createRemoteJWKSet(new URL(process.env.NEON_AUTH_JWKS_URL))
  : null;
export const GUEST_COOKIE = "moxie_learn_guest";
export const LEGACY_COOKIE = "moxie_uid";
export interface Identity {
  kind: "account" | "guest";
  owner: string;
  name: string;
  email?: string;
}

export async function guestOwner() {
  const jar = await cookies();
  const token = jar.get(GUEST_COOKIE)?.value;
  if (token && /^[a-f0-9]{64}$/.test(token))
    return "guest:" + createHash("sha256").update(token).digest("hex");
  const legacy = jar.get(LEGACY_COOKIE)?.value;
  return legacy && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(legacy)
    ? legacy
    : null;
}

export async function identity(): Promise<Identity | null> {
  const bearer = (await headers()).get("authorization");
  if (bearer) {
    if (
      !bearer.startsWith("Bearer ") ||
      !keys ||
      !process.env.NEON_AUTH_BASE_URL
    )
      return null;
    try {
      const { payload } = await jwtVerify(bearer.slice(7), keys, {
        issuer: new URL(process.env.NEON_AUTH_BASE_URL).origin,
        algorithms: ["EdDSA"],
        requiredClaims: ["sub", "exp"],
      });
      if (!payload.sub) return null;
      return {
        kind: "account",
        owner: "user:" + payload.sub,
        name: typeof payload.name === "string" ? payload.name : "Researcher",
        email:
          payload.email_verified === true && typeof payload.email === "string"
            ? payload.email
            : undefined,
      };
    } catch {
      return null;
    }
  }
  const jar = await cookies();
  if (jar.has("__Secure-neon-auth.session_token")) {
    const session = await authServer()?.getSession();
    const user = session?.data?.user;
    if (user)
      return {
        kind: "account",
        owner: "user:" + user.id,
        name: user.name || user.email,
        email: user.emailVerified ? user.email : undefined,
      };
    if (session?.error && session.error.status >= 500)
      throw new Error("Account service unavailable");
  }
  const owner = await guestOwner();
  return owner ? { kind: "guest", owner, name: "Guest reader" } : null;
}

export async function startGuest(secure: boolean) {
  const jar = await cookies();
  const token = randomBytes(32).toString("hex");
  jar.set(GUEST_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 31536000,
  });
}

export async function clearGuest() {
  const jar = await cookies();
  jar.delete(GUEST_COOKIE);
  jar.delete(LEGACY_COOKIE);
}
