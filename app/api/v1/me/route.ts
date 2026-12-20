import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";

export const dynamic = "force-dynamic";

export function GET(request: NextRequest) {
  const token = request.cookies.get(getConnectSessionCookieName())?.value;
  const session = openConnectSession(token);
  if (!session) {
    return NextResponse.json(
      { authenticated: false, account: null },
      { status: 401, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }
  return NextResponse.json({
    authenticated: true,
    account: {
      subject: session.centralSubject,
      email: session.email,
      displayName: session.displayName,
      expiresAt: session.expiresAt,
      isSuperAdmin: session.isSuperAdmin
    },
    capabilities: {
      socialApi: "first_party_page_and_offline_sync",
      messaging: "pending_database_adapter",
      media: "pending_storage_and_scanner",
      pageManagement: "role_checked_page_api",
      externalProviders: "disabled_pending_approval"
    }
  }, { headers: { "Cache-Control": "no-store, max-age=0", Vary: "Cookie" } });
}
