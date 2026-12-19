import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(
    {
      error: "TRUST_SAFETY_NOT_CONFIGURED",
      message: "The privileged identity, authorization and persistence adapters are not configured. No moderation data is available."
    },
    {
      status: 503,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Vary": "Cookie, Authorization"
      }
    }
  );
}

export function POST() {
  return NextResponse.json(
    {
      error: "TRUST_SAFETY_NOT_CONFIGURED",
      message: "No enforcement action can be submitted until verified server-side authorization and audit persistence are active."
    },
    {
      status: 503,
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
        "Vary": "Cookie, Authorization"
      }
    }
  );
}
