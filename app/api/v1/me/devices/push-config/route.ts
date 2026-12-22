import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);
 if(!user)return NextResponse.json({error:"Sign in first."},{status:401,headers:{"Cache-Control":"no-store"}});
 const publicKey=process.env.NEXT_PUBLIC_CONNECT_VAPID_PUBLIC_KEY||"";
 return NextResponse.json({enabled:!!publicKey,publicKey:publicKey||null},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
}
