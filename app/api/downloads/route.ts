import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export const revalidate = 0;
const base = "https://github.com/barkalmo123/barkalmo-connect/releases/latest/download";
export async function GET() {
 let version: string | null = null;
 try { const r = await fetch("https://api.github.com/repos/barkalmo123/barkalmo-connect/releases/latest", {headers:{Accept:"application/vnd.github+json","User-Agent":"Barkalmo-Connect-Downloads"},cache:"no-store",signal:AbortSignal.timeout(4000)}); if(r.ok){const d=await r.json();version=typeof d.tag_name==="string"?d.tag_name:null;} } catch {}
 return NextResponse.json({version,windows:base+"/Barkalmo-Connect-Setup.exe",macos:base+"/Barkalmo-Connect-macOS.dmg",linux:base+"/Barkalmo-Connect-Linux.AppImage",android:null,ios:null,web:"https://barkalmo-connect.onrender.com/community"},{headers:{"Cache-Control":"no-store, max-age=0","X-Content-Type-Options":"nosniff"}});
}
