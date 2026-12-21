import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{agentId:string}>};
function fail(message:string,status:number){return NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});}
function session(request:NextRequest){return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);}
function sameOrigin(request:NextRequest){return request.headers.get("origin")===request.nextUrl.origin&&(!request.headers.get("sec-fetch-site")||["same-origin","none"].includes(request.headers.get("sec-fetch-site")!));}
export async function GET(request:NextRequest,context:Context){
 const user=session(request);if(!user)return fail("Sign in first.",401);
 const {agentId}=await context.params;
 try{
  const owner=await getConnectPool().query("select id from connect.ai_agents where id=$1 and owner_subject=$2",[agentId,user.centralSubject]);
  if(!owner.rowCount)return fail("Only the owner can manage agent sharing.",404);
  const shares=await getConnectPool().query("select s.recipient_subject,p.handle as recipient_handle,s.permission,s.created_at from connect.ai_agent_shares s join connect.profiles p on p.central_subject=s.recipient_subject where s.agent_id=$1 and s.owner_subject=$2 order by s.created_at desc",[agentId,user.centralSubject]);
  return NextResponse.json({shares:shares.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Sharing details are unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(!sameOrigin(request))return fail("Cross-origin sharing is blocked.",403);
 const user=session(request);if(!user)return fail("Sign in first.",401);
 const {agentId}=await context.params;
 const body=await request.json().catch(()=>null) as {recipientHandle?:unknown;permission?:unknown}|null;
 const recipient=typeof body?.recipientHandle==="string"?body.recipientHandle.trim().replace(/^@/,""):"";
 const permission=body?.permission==="edit"?"edit":"chat";
 if(!recipient||recipient.length<3||recipient.length>30)return fail("Enter a valid @username.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.ai_agent_shares(agent_id,owner_subject,recipient_subject,permission)
    select a.id,a.owner_subject,p.central_subject,$4 from connect.ai_agents a
    join connect.profiles p on lower(p.handle)=lower($3)
    where a.id=$1 and a.owner_subject=$2
    on conflict(agent_id,recipient_subject) do update set permission=excluded.permission
    returning recipient_subject,permission,created_at`,
   [agentId,user.centralSubject,recipient,permission]
  );
  if(!result.rowCount)return fail("Agent or recipient account was not found.",404);
  return NextResponse.json({share:result.rows[0]},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Agent sharing could not be saved.",503);}
}
export async function DELETE(request:NextRequest,context:Context){
 if(!sameOrigin(request))return fail("Cross-origin sharing changes are blocked.",403);
 const user=session(request);if(!user)return fail("Sign in first.",401);
 const {agentId}=await context.params;
 const body=await request.json().catch(()=>null) as {recipientHandle?:unknown}|null;
 const recipient=typeof body?.recipientHandle==="string"?body.recipientHandle.trim().replace(/^@/,""):"";
 if(!recipient)return fail("Recipient @username is required.",400);
 try{
  const result=await getConnectPool().query("delete from connect.ai_agent_shares s using connect.profiles p where s.agent_id=$1 and s.owner_subject=$2 and s.recipient_subject=p.central_subject and lower(p.handle)=lower($3) returning s.recipient_subject",[agentId,user.centralSubject,recipient]);
  return NextResponse.json({revoked:Boolean(result.rowCount)},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Share permission could not be revoked.",503);}
}
