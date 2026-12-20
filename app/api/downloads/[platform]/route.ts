import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const assetNames: Record<string, string> = {
  windows: "Barkalmo-Connect-Setup.exe",
  macos: "Barkalmo-Connect-macOS.dmg",
  linux: "Barkalmo-Connect-Linux.AppImage",
  android: "Barkalmo-Connect-Android.apk"
};

const contentTypes: Record<string, string> = {
  windows: "application/vnd.microsoft.portable-executable",
  macos: "application/x-apple-diskimage",
  linux: "application/vnd.appimage",
  android: "application/vnd.android.package-archive"
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  const assetName = assetNames[platform];
  if (!assetName) {
    return NextResponse.json({ error: "Unsupported platform" }, { status: 404 });
  }

  try {
    const releaseResponse = await fetch(
      "https://api.github.com/repos/barkalmo123/barkalmo-connect/releases/latest",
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

    const release = await releaseResponse.json();
    const asset = Array.isArray(release.assets)
      ? release.assets.find((item: { name?: string }) => item.name === assetName)
      : undefined;
    if (!asset?.url) {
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
        "Content-Disposition": `attachment; filename="${assetName}"`,
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff"
      }
    });
  } catch {
    return NextResponse.json({ error: "Installer download is temporarily unavailable" }, { status: 502 });
  }
}
