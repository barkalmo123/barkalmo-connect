import {NextRequest,NextResponse} from "next/server";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const resource=req.nextUrl.searchParams.get("resource")||"",match=/^acct:([a-z0-9_.-]{2,40})@([^@]+)$/i.exec(resource);
 if(!match||match[2].toLowerCase()!==req.nextUrl.host.toLowerCase())return NextResponse.json({error:"Resource not found."},{status:404});
 try{
  const r=await getConnectPool().query("select handle from connect.profiles where lower(handle)=lower($1) and visibility='public'",[match[1]]);
  if(!r.rowCount)return NextResponse.json({error:"Resource not found."},{status:404});
  const actor=new URL("/ap/actors/"+r.rows[0].handle,req.nextUrl.origin).toString();
  return NextResponse.json({subject:"acct:"+r.rows[0].handle+"@"+req.nextUrl.host,aliases:[actor],links:[{rel:"self",type:"application/activity+json",href:actor}]},{headers:{"Content-Type":"application/jrd+json","Cache-Control":"public,max-age=300"}});
 }catch{return NextResponse.json({error:"Federation discovery unavailable."},{status:503});}
}
