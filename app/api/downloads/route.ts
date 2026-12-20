import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// Keep this fallback aligned with the newest published Tauri release.
// The GitHub API lookup below will automatically supersede it when available.
const publishedReleaseFallback = "tauri-v0.1.357";

// Use the public service origin, not the internal Render proxy host.
const publicOrigin =
  process.env.NEXT_PUBLIC_CONNECT_URL || "https://barkalmo-connect.onrender.com";

export async function GET() {
  const base = new URL("/api/downloads", publicOrigin).toString();
  let version = publishedReleaseFallback;

  try {
    const response = await fetch(
      "https://api.github.com/repos/barkalmo123/barkalmo-connect/releases/latest",
      {
        headers: {
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28"
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000)
      }
    );
    if (response.ok) {
      const release: { tag_name?: string; draft?: boolean; prerelease?: boolean } =
        await response.json();
      if (release.tag_name && !release.draft && !release.prerelease) {
        version = release.tag_name;
      }
    }
  } catch {
    // Use the last verified public release if GitHub is slow or temporarily unavailable.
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
