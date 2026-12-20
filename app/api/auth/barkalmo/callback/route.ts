import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getConnectSessionCookieName, sealConnectSession } from "@/lib/identity/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function matchesState(expected: string | undefined, actual: string | null): boolean {
  if (!expected || !actual) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

function clearTransactionCookies(response: NextResponse) {
  response.cookies.set("bc_sso_state", "", { path: "/api/auth/barkalmo", maxAge: 0 });
  response.cookies.set("bc_sso_verifier", "", { path: "/api/auth/barkalmo", maxAge: 0 });
}

function fail(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login?error=account-signin-failed", request.url));
  clearTransactionCookies(response);
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const expectedState = request.cookies.get("bc_sso_state")?.value;
  const verifier = request.cookies.get("bc_sso_verifier")?.value;
  const apiBase = process.env.CONNECT_SSO_API_URL;
  const clientSecret = process.env.CONNECT_SSO_CLIENT_SECRET;

  if (!code || code.length > 128 || !matchesState(expectedState, state) ||
      !verifier || !apiBase || !clientSecret) return fail(request);

  try {
    const exchangeUrl = new URL("/api/sso/exchange", apiBase);
    if (exchangeUrl.protocol !== "https:") return fail(request);
    const authorization = Buffer.from(`connect:${clientSecret}`, "utf8").toString("base64");
    const upstream = await fetch(exchangeUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Basic ${authorization}`
      },
      body: JSON.stringify({
        code,
        redirectUri: process.env.CONNECT_SSO_REDIRECT_URI,
        codeVerifier: verifier
      }),
      cache: "no-store",
      redirect: "error"
    });
    if (!upstream.ok) return fail(request);
    const payload = await upstream.json() as { data?: Record<string, unknown> };
    const identity = payload.data;
    if (!identity ||
        identity.productId !== "connect" ||
        typeof identity.accountId !== "string" || identity.accountId.length < 1 ||
        typeof identity.email !== "string" || identity.email.length < 3 ||
        typeof identity.displayName !== "string") return fail(request);

    const token = sealConnectSession({
      centralSubject: identity.accountId,
      email: identity.email,
      displayName: identity.displayName.slice(0, 100),
      expiresAt: Math.floor(Date.now() / 1000) + 8 * 60 * 60,
      isSuperAdmin: identity.isSuperAdmin === true
    });
    const response = NextResponse.redirect(new URL("/community", request.url));
    response.cookies.set(getConnectSessionCookieName(), token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 8 * 60 * 60
    });
    clearTransactionCookies(response);
    return response;
  } catch {
    return fail(request);
  }
}
