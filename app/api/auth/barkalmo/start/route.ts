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

export function GET(request: NextRequest) {
  const accountCentre = process.env.CONNECT_ACCOUNT_CENTER_URL;
  const redirectUri = process.env.CONNECT_SSO_REDIRECT_URI;
  if (process.env.CONNECT_SSO_ENABLED !== "true" || !accountCentre || !redirectUri || !process.env.CONNECT_SSO_CLIENT_SECRET) {
    return NextResponse.json({ error: "Barkalmo Account Centre sign-in is not configured." }, { status: 503 });
  }

  let destination: URL;
  try {
    destination = new URL(accountCentre);
    const callback = new URL(redirectUri);
    if (destination.protocol !== "https:" || callback.protocol !== "https:") throw new Error("HTTPS is required.");
  } catch {
    return NextResponse.json({ error: "The Barkalmo Account Centre configuration is invalid." }, { status: 503 });
  }

  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");

  destination.searchParams.set("client_id", "connect");
  destination.searchParams.set("redirect_uri", redirectUri);
  destination.searchParams.set("state", state);
  destination.searchParams.set("code_challenge", challenge);

  const response = NextResponse.redirect(destination);
  response.cookies.set("bc_sso_state", state, COOKIE_OPTIONS);
  response.cookies.set("bc_sso_verifier", verifier, COOKIE_OPTIONS);
  return response;
}
