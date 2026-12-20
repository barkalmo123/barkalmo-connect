import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Use the public service origin, not the internal Render proxy host.
const publicOrigin =
  process.env.NEXT_PUBLIC_CONNECT_URL || "https://barkalmo-connect.onrender.com";

export async function GET() {
  const base = new URL("/api/downloads", publicOrigin).toString();
  let version = "latest";

  try {
    const response = await fetch(
      "https://api.github.com/repos/barkalmo123/barkalmo-connect/releases/latest",
      {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store",
        signal: AbortSignal.timeout(4000)
      }
    );
    if (response.ok) {
      const release: { tag_name?: string } = await response.json();
      if (release.tag_name) version = release.tag_name;
    }
  } catch {
    // Keep the catalogue usable if GitHub's release API is temporarily unavailable.
  }

  return NextResponse.json(
    {
      version,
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
