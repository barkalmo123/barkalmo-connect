import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const same=(r:NextRequest)=>r.headers.get("origin")===r.nextUrl.origin&&(!r.headers.get("sec-fetch-site")||["same-origin","none"].includes(r.headers.get("sec-fetch-site")!));
export async function POST(request:NextRequest){
 if(!same(request))return fail("Relationship changes must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const subject=typeof body?.subject==="string"?body.subject:"",action=body?.action;
 if(!subject||subject.length>255||subject===user.centralSubject||(action!=="block"&&action!=="mute"))return fail("Choose a valid account and action.",400);
 const client=await getConnectPool().connect();
 try{await client.query("begin");const exists=await client.query("select 1 from connect.profiles where central_subject=$1",[subject]);if(!exists.rowCount){await client.query("rollback");return fail("Account was not found.",404);}
 if(action==="block"){
  await client.query("insert into connect.blocks(blocker_subject,blocked_subject) values($1,$2) on conflict do nothing",[user.centralSubject,subject]);
  await client.query("delete from connect.follows where (follower_subject=$1 and followed_subject=$2) or (follower_subject=$2 and followed_subject=$1)",[user.centralSubject,subject]);
 }else await client.query("insert into connect.mutes(muter_subject,muted_subject) values($1,$2) on conflict do nothing",[user.centralSubject,subject]);
 await client.query("commit");return NextResponse.json({action,subject,active:true},{headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Relationship change could not be saved.",503);}finally{client.release();}
}
export async function DELETE(request:NextRequest){
 if(!same(request))return fail("Relationship changes must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const subject=request.nextUrl.searchParams.get("subject")??"",action=request.nextUrl.searchParams.get("action");
 if(!subject||subject.length>255||(action!=="block"&&action!=="mute"))return fail("Choose a valid account and action.",400);
 try{if(action==="block")await getConnectPool().query("delete from connect.blocks where blocker_subject=$1 and blocked_subject=$2",[user.centralSubject,subject]);else await getConnectPool().query("delete from connect.mutes where muter_subject=$1 and muted_subject=$2",[user.centralSubject,subject]);return NextResponse.json({action,subject,active:false},{headers:{"Cache-Control":"no-store"}});}
 catch{return fail("Relationship could not be removed.",503);}
}
