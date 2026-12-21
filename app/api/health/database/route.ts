import { NextResponse } from "next/server";
import { getConnectPool } from "@/lib/server/connect-database";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  try {
    const result = await getConnectPool().query<{ connected: number }>(
      "select 1 as connected"
    );
    if (result.rows[0]?.connected !== 1) {
      throw new Error("Database ping returned an unexpected result.");
    }

    return NextResponse.json(
      { status: "ok", database: "reachable" },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { status: "unavailable", database: "unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
