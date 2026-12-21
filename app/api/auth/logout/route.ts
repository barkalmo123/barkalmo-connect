import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName } from "@/lib/identity/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clearCookie(response: NextResponse, name: string, path: string) {
  response.cookies.set(name, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path,
    maxAge: 0
  });
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin) {
    return NextResponse.json(
      { error: "Sign-out requests must originate from this site." },
      { status: 403, headers: { "Cache-Control": "no-store", "Vary": "Origin" } }
    );
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return NextResponse.json(
      { error: "Cross-site sign-out requests are not allowed." },
      { status: 403, headers: { "Cache-Control": "no-store", "Vary": "Origin" } }
    );
  }

  const response = NextResponse.json(
    { signedOut: true },
    { headers: { "Cache-Control": "no-store", "Vary": "Origin" } }
  );
  clearCookie(response, getConnectSessionCookieName(), "/");
  clearCookie(response, "bc_sso_state", "/api/auth/barkalmo");
  clearCookie(response, "bc_sso_verifier", "/api/auth/barkalmo");
  return response;
}
