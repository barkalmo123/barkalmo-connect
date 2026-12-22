import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{provider:string}>};
export async function DELETE(req:NextRequest,ctx:Ctx){
 if(req.headers.get("origin")!==req.nextUrl.origin)return NextResponse.json({error:"Account disconnection must originate from Connect."},{status:403});
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return NextResponse.json({error:"Sign in first."},{status:401});
 const {provider}=await ctx.params;if(!["google","meta","tiktok","x"].includes(provider))return NextResponse.json({error:"Unsupported provider."},{status:404});
 try{
  const r=await getConnectPool().query("update connect.external_identity_links set connection_state='revoked',updated_at=now() where profile_subject=$1 and provider_key=$2 returning id",[u.centralSubject,provider]);if(!r.rowCount)return NextResponse.json({error:"Connected account not found."},{status:404});
  await getConnectPool().query("delete from connect.external_oauth_credentials where external_identity_id=$1",[r.rows[0].id]);
  return NextResponse.json({disconnected:true});
 }catch{return NextResponse.json({error:"Social account could not be disconnected."},{status:503});}
}
