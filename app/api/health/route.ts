import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "barkalmo-connect",
      stage: "foundation",
      integrations: {
        centralAccount: "not-configured",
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
