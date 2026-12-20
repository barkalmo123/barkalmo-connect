import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const revalidate = 0;

// These are verified assets from the current published Tauri release.
// The release workflow updates this manifest when it publishes a newer build.
const releaseBase =
  "https://github.com/barkalmo123/barkalmo-connect/releases/download/untagged-95c1c0aa036842de54aa/";

const assets = {
  windows: releaseBase + "Barkalmo.Connect_0.1.0_x64-setup.exe",
  macos: releaseBase + "Barkalmo.Connect_0.1.0_aarch64.dmg",
  linux: releaseBase + "Barkalmo.Connect_0.1.0_amd64.AppImage",
  android: releaseBase + "Barkalmo-Connect-Android-debug.apk"
};

export async function GET(request: Request) {
  const base = new URL("/api/downloads", request.url).toString();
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
