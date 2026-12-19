import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "barkalmo-connect",
      stage: "foundation",
      integrations: {
        centralAccount: process.env.CONNECT_SSO_ENABLED === "true" && process.env.CONNECT_SSO_CLIENT_SECRET && process.env.CONNECT_SESSION_SECRET && process.env.CONNECT_SSO_REDIRECT_URI && process.env.CONNECT_ACCOUNT_CENTER_URL ? "configured" : "not-configured",
        database: "not-configured"
      }
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store"
      }
    }
  );
}
