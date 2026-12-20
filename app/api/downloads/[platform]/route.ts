import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const assetMatchers: Record<string, RegExp> = {
  windows: /\.exe$/i,
  macos: /\.dmg$/i,
  linux: /\.appimage$/i,
  android: /\.apk$/i
};

const contentTypes: Record<string, string> = {
  windows: "application/vnd.microsoft.portable-executable",
  macos: "application/x-apple-diskimage",
  linux: "application/vnd.appimage",
  android: "application/vnd.android.package-archive"
};

type Release = {
  tag_name?: string;
  assets?: Array<{ name?: string; url?: string }>;
};

function findAsset(release: Release | undefined, matcher: RegExp) {
  return release?.assets?.find((item) =>
    typeof item.name === "string" &&
    matcher.test(item.name) &&
    /barkalmo.*connect/i.test(item.name) &&
    typeof item.url === "string"
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  const matcher = assetMatchers[platform];
  if (!matcher) {
    return NextResponse.json({ error: "Unsupported platform" }, { status: 404 });
  }

  try {
    const releaseResponse = await fetch(
      "https://api.github.com/repos/barkalmo123/barkalmo-connect/releases?per_page=30",
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "Barkalmo-Connect-Downloads"
        },
        cache: "no-store",
        signal: AbortSignal.timeout(10000)
      }
    );
    if (!releaseResponse.ok) {
      return NextResponse.json({ error: "No published installer is available yet" }, { status: 404 });
    }

    const releases: Release[] = await releaseResponse.json();
    const tauriRelease = releases.find((item) =>
      typeof item.tag_name === "string" &&
      item.tag_name.startsWith("tauri-v") &&
      Boolean(findAsset(item, matcher))
    );
    const fallbackRelease = releases.find((item) => Boolean(findAsset(item, matcher)));
    const release = tauriRelease ?? fallbackRelease;
    const asset = findAsset(release, matcher);

    if (!asset?.url || !asset.name) {
      return NextResponse.json({ error: "Installer is not available for this platform yet" }, { status: 404 });
    }

    const download = await fetch(asset.url, {
      headers: {
        Accept: "application/octet-stream",
        "User-Agent": "Barkalmo-Connect-Downloads"
      },
      cache: "no-store",
      redirect: "follow",
      signal: AbortSignal.timeout(120000)
    });
    if (!download.ok || !download.body) {
      return NextResponse.json({ error: "Installer download is temporarily unavailable" }, { status: 502 });
    }

    return new Response(download.body, {
      headers: {
        "Content-Type": contentTypes[platform],
        "Content-Disposition": `attachment; filename="${asset.name}"`,
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return NextResponse.json({ error: "Installer download is temporarily unavailable" }, { status: 502 });
  }
}
