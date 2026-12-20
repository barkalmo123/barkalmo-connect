import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Use the public service origin, not the internal Render proxy host.
const publicOrigin =
  process.env.NEXT_PUBLIC_CONNECT_URL || "https://barkalmo-connect.onrender.com";

export async function GET() {
  const base = new URL("/api/downloads", publicOrigin).toString();
  return NextResponse.json(
    {
      version: "tauri-v0.1.347",
      windows: base + "/windows",
      macos: base + "/macos",
      linux: base + "/linux",
      android: base + "/android",
      ios: null,
      web: "https://barkalmo-connect.onrender.com/community"
    },
    {
      headers: {
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff"
      }
    }
  );
}
