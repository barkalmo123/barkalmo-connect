import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const session = openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
  return NextResponse.json(
    { authenticated: Boolean(session), account: session ? {
      centralSubject: session.centralSubject,
      email: session.email,
      displayName: session.displayName
    } : null },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}
