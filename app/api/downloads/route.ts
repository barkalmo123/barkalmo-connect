import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET(request: Request) {
  let version: string | null = null;
  let assets = new Set<string>();
  try {
    const response = await fetch(
      "https://api.github.com/repos/barkalmo123/barkalmo-connect/releases?per_page=30",
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Barkalmo-Connect-Downloads"
        },
        cache: "no-store",
        signal: AbortSignal.timeout(8000)
      }
    );
    if (response.ok) {
      const releases = await response.json();
      const release = Array.isArray(releases)
        ? releases.find((item: { tag_name?: string }) =>
            typeof item.tag_name === "string" && item.tag_name.startsWith("tauri-v")
          )
        : undefined;
      version = typeof release?.tag_name === "string" ? release.tag_name : null;
      assets = new Set(
        Array.isArray(release?.assets)
          ? release.assets.map((asset: { name?: string }) => asset.name).filter(Boolean)
          : []
      );
    }
  } catch {
    // The web app remains usable when release metadata is temporarily unavailable.
  }

  const base = new URL("/api/downloads", request.url).toString();
  return NextResponse.json(
    {
      version,
      windows: [...assets].some((name) => /\.exe$/i.test(String(name)) && /barkalmo.*connect/i.test(String(name))) ? base + "/windows" : null,
      macos: [...assets].some((name) => /\.dmg$/i.test(String(name)) && /barkalmo.*connect/i.test(String(name))) ? base + "/macos" : null,
      linux: [...assets].some((name) => /\.appimage$/i.test(String(name)) && /barkalmo.*connect/i.test(String(name))) ? base + "/linux" : null,
      android: [...assets].some((name) => /\.apk$/i.test(String(name)) && /barkalmo.*connect/i.test(String(name))) ? base + "/android" : null,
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
