import {NextRequest,NextResponse} from "next/server";
import {createHmac} from "node:crypto";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);
 if(!user)return NextResponse.json({error:"Sign in first."},{status:401,headers:{"Cache-Control":"no-store"}});
 const iceServers:RTCIceServer[]=[{urls:["stun:stun.l.google.com:19302","stun:stun.cloudflare.com:3478"]}];
 const urls=(process.env.CONNECT_TURN_URLS||"").split(",").map(x=>x.trim()).filter(Boolean),secret=process.env.CONNECT_TURN_SHARED_SECRET;
 if(urls.length&&secret){
  const expiry=Math.floor(Date.now()/1000)+3600,username=expiry+":"+user.centralSubject;
  const credential=createHmac("sha1",secret).update(username).digest("base64");
  iceServers.push({urls,username,credential});
 }
 return NextResponse.json({iceServers,turnConfigured:iceServers.length>1,expiresInSeconds:3600},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
}
