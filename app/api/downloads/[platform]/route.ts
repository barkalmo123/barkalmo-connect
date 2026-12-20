import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const releaseBase =
  "https://github.com/barkalmo123/barkalmo-connect/releases/download/untagged-95c1c0aa036842de54aa/";

const assets: Record<string, { name: string; contentType: string }> = {
  windows: {
    name: "Barkalmo.Connect_0.1.0_x64-setup.exe",
    contentType: "application/vnd.microsoft.portable-executable"
  },
  macos: {
    name: "Barkalmo.Connect_0.1.0_aarch64.dmg",
    contentType: "application/x-apple-diskimage"
  },
  linux: {
    name: "Barkalmo.Connect_0.1.0_amd64.AppImage",
    contentType: "application/vnd.appimage"
  },
  android: {
    name: "Barkalmo-Connect-Android-debug.apk",
    contentType: "application/vnd.android.package-archive"
  }
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ platform: string }> }
) {
  const { platform } = await context.params;
  const asset = assets[platform];
  if (!asset) {
    return NextResponse.json({ error: "Unsupported platform" }, { status: 404 });
  }

  return NextResponse.redirect(releaseBase + encodeURIComponent(asset.name), {
    status: 302,
    headers: {
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
