import { NextResponse } from "next/server";
import { getRuntimeReadiness } from "@/lib/server/readiness";

export const dynamic = "force-dynamic";

export function GET() {
  const readiness = getRuntimeReadiness();
  return NextResponse.json(readiness, {
    status: readiness.status === "ready" ? 200 : 503,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
