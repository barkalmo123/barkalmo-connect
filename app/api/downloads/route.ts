import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type Release = {
  tag_name?: string;
  assets?: Array<{ name?: string }>;
};

const supportedAssets: Record<string, RegExp> = {
  windows: /\.exe$/i,
  macos: /\.dmg$/i,
  linux: /\.appimage$/i,
  android: /\.apk$/i
};

function hasSupportedAsset(release: Release, matcher: RegExp) {
  return Array.isArray(release.assets) && release.assets.some((asset) =>
    typeof asset.name === "string" &&
    matcher.test(asset.name) &&
    /barkalmo.*connect/i.test(asset.name)
  );
}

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
      const releases: Release[] = await response.json();
      const tauriRelease = releases.find((item) =>
        typeof item.tag_name === "string" &&
        item.tag_name.startsWith("tauri-v") &&
        Object.values(supportedAssets).some((matcher) => hasSupportedAsset(item, matcher))
      );
      const fallbackRelease = releases.find((item) =>
        Object.values(supportedAssets).some((matcher) => hasSupportedAsset(item, matcher))
      );
      const release = tauriRelease ?? fallbackRelease;
      version = typeof release?.tag_name === "string" ? release.tag_name : null;
      assets = new Set(
        Array.isArray(release?.assets)
          ? release.assets.map((asset) => asset.name).filter((name): name is string => Boolean(name))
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
      windows: [...assets].some((name) => supportedAssets.windows.test(name) && /barkalmo.*connect/i.test(name)) ? base + "/windows" : null,
      macos: [...assets].some((name) => supportedAssets.macos.test(name) && /barkalmo.*connect/i.test(name)) ? base + "/macos" : null,
      linux: [...assets].some((name) => supportedAssets.linux.test(name) && /barkalmo.*connect/i.test(name)) ? base + "/linux" : null,
      android: [...assets].some((name) => supportedAssets.android.test(name) && /barkalmo.*connect/i.test(name)) ? base + "/android" : null,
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
