import {NextRequest,NextResponse} from "next/server";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{handle:string}>};
export async function GET(req:NextRequest,ctx:Ctx){
 const {handle}=await ctx.params;
 try{
  const r=await getConnectPool().query("select handle,display_name,biography from connect.profiles where lower(handle)=lower($1) and visibility='public'",[handle]);
  if(!r.rowCount)return NextResponse.json({error:"Actor not found."},{status:404});
  const p=r.rows[0],id=new URL("/ap/actors/"+p.handle,req.nextUrl.origin).toString(),key=process.env.CONNECT_FEDERATION_PUBLIC_KEY;
  const actor={ "@context":["https://www.w3.org/ns/activitystreams","https://w3id.org/security/v1"],id,type:"Person",preferredUsername:p.handle,name:p.display_name,summary:p.biography||"",inbox:id+"/inbox",outbox:id+"/outbox",followers:id+"/followers",following:id+"/following",url:new URL("/profile/"+p.handle,req.nextUrl.origin).toString(),...(key?{publicKey:{id:id+"#main-key",owner:id,publicKeyPem:key}}:{})};
  return NextResponse.json(actor,{headers:{"Content-Type":"application/activity+json","Cache-Control":"public,max-age=120"}});
 }catch{return NextResponse.json({error:"Actor profile unavailable."},{status:503});}
}
