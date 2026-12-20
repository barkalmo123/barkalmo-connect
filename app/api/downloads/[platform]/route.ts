import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// GitHub's latest/download endpoint always resolves to the newest published
// release. Draft releases are intentionally excluded from public downloads.
const releaseBase =
  "https://github.com/barkalmo123/barkalmo-connect/releases/latest/download/";

const assets: Record<string, { name: string }> = {
  windows: { name: "Barkalmo.Connect_0.1.0_x64-setup.exe" },
  macos: { name: "Barkalmo.Connect_0.1.0_aarch64.dmg" },
  linux: { name: "Barkalmo.Connect_0.1.0_amd64.AppImage" },
  android: { name: "Barkalmo-Connect-Android-debug.apk" }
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
