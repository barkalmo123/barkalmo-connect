import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/api/auth/barkalmo",
  maxAge: 300
};

export function GET(_request: NextRequest) {
  const accountCentre = process.env.CONNECT_ACCOUNT_CENTER_URL;
  const redirectUri = process.env.CONNECT_SSO_REDIRECT_URI;
  if (process.env.CONNECT_SSO_ENABLED !== "true" || !accountCentre || !redirectUri || !process.env.CONNECT_SSO_CLIENT_SECRET) {
    return NextResponse.json({ error: "Barkalmo Account Centre sign-in is not configured." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  let destination: URL;
  try {
    destination = new URL(accountCentre);
    const callback = new URL(redirectUri);
    if (destination.protocol !== "https:" || callback.protocol !== "https:" ||
        destination.username || destination.password || callback.username || callback.password ||
        callback.search || callback.hash) throw new Error("Invalid SSO URL configuration.");
  } catch {
    return NextResponse.json({ error: "The Barkalmo Account Centre configuration is invalid." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  destination.searchParams.set("client_id", "connect");
  destination.searchParams.set("redirect_uri", redirectUri);
  destination.searchParams.set("response_type", "code");
  destination.searchParams.set("state", state);
  destination.searchParams.set("code_challenge", challenge);
  destination.searchParams.set("code_challenge_method", "S256");

  const response = NextResponse.redirect(destination);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.cookies.set("bc_sso_state", state, COOKIE_OPTIONS);
  response.cookies.set("bc_sso_verifier", verifier, COOKIE_OPTIONS);
  return response;
}
