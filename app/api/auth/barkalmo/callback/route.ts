import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { getConnectSessionCookieName, sealConnectSession } from "@/lib/identity/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function matchesState(expected: string | undefined, actual: string | null): boolean {
  if (!expected || !actual || expected.length !== 43 || actual.length !== 43) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

function clearTransactionCookies(response: NextResponse) {
  const options = { path: "/api/auth/barkalmo", maxAge: 0, httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" };
  response.cookies.set("bc_sso_state", "", options);
  response.cookies.set("bc_sso_verifier", "", options);
}

function fail(request: NextRequest) {
  const response = NextResponse.redirect(new URL("/login?error=account-signin-failed", request.url));
  response.headers.set("Cache-Control", "no-store");
  clearTransactionCookies(response);
  return response;
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const state = request.nextUrl.searchParams.get("state");
  const oauthError = request.nextUrl.searchParams.get("error");
  const expectedState = request.cookies.get("bc_sso_state")?.value;
  const verifier = request.cookies.get("bc_sso_verifier")?.value;
  const apiBase = process.env.CONNECT_SSO_API_URL;
  const redirectUri = process.env.CONNECT_SSO_REDIRECT_URI;
  const clientSecret = process.env.CONNECT_SSO_CLIENT_SECRET;

  if (oauthError || !code || code.length > 128 || !/^[A-Za-z0-9._~-]+$/.test(code) ||
      !matchesState(expectedState, state) || !verifier || !/^[A-Za-z0-9_-]{43,128}$/.test(verifier) ||
      !apiBase || !redirectUri || !clientSecret) return fail(request);

  try {
    const exchangeUrl = new URL("/api/sso/exchange", apiBase);
    const callbackUrl = new URL(redirectUri);
    if (exchangeUrl.protocol !== "https:" || callbackUrl.protocol !== "https:" ||
        exchangeUrl.username || exchangeUrl.password || callbackUrl.username || callbackUrl.password) return fail(request);

    const authorization = Buffer.from(`connect:${clientSecret}`, "utf8").toString("base64");
    const upstream = await fetch(exchangeUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
        authorization: `Basic ${authorization}`
      },
      body: JSON.stringify({ code, redirectUri, codeVerifier: verifier }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8_000)
    });
    if (!upstream.ok || !upstream.headers.get("content-type")?.toLowerCase().includes("application/json")) return fail(request);

    const declaredLength = Number(upstream.headers.get("content-length") ?? "0");
    if (Number.isFinite(declaredLength) && declaredLength > 16_384) return fail(request);
    const responseText = await upstream.text();
    if (new TextEncoder().encode(responseText).byteLength > 16_384) return fail(request);

    const payload = JSON.parse(responseText) as { data?: Record<string, unknown> };
    const identity = payload?.data;
    if (!identity ||
        identity.productId !== "connect" ||
        typeof identity.accountId !== "string" || identity.accountId.trim().length < 1 || identity.accountId.length > 255 ||
        typeof identity.email !== "string" || identity.email.length > 320 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity.email) ||
        typeof identity.displayName !== "string" || identity.displayName.trim().length < 1 || identity.displayName.length > 100 ||
        (identity.isSuperAdmin !== undefined && typeof identity.isSuperAdmin !== "boolean") ||
        (identity.roles !== undefined && (!Array.isArray(identity.roles) || identity.roles.length > 100 || identity.roles.some(role => !role || typeof role.key !== "string" || !/^[a-z][a-z0-9-]{2,39}$/.test(role.key)))) ||
        (identity.capabilities !== undefined && (!Array.isArray(identity.capabilities) || identity.capabilities.length > 256 || identity.capabilities.some(capability => typeof capability !== "string" || !/^[a-z][a-z0-9:._-]{2,99}$/.test(capability))))) return fail(request);

    const token = sealConnectSession({
      centralSubject: identity.accountId,
      email: identity.email,
      displayName: identity.displayName.trim(),
      expiresAt: Math.floor(Date.now() / 1000) + 8 * 60 * 60,
      // The exchange endpoint is reached over HTTPS with the product's private Basic
      // client credential and consumes a one-time PKCE authorization code. Its role and
      // capability claims are resolved by the Ecosystem server from active DB assignments.
      isSuperAdmin: identity.isSuperAdmin === true,
      roles: Array.isArray(identity.roles) ? identity.roles.map((role: {key:string}) => role.key) : [],
      capabilities: Array.isArray(identity.capabilities) ? identity.capabilities as string[] : []
    });
    // Render terminates TLS at its proxy; request.url may resolve to the internal localhost:10000 origin.
    // Build the post-login destination from the configured public HTTPS callback URL instead.
    const communityUrl = new URL("/community", callbackUrl);
    const response = NextResponse.redirect(communityUrl);
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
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
