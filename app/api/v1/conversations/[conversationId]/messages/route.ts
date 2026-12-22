import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number,code?:string)=>NextResponse.json({error:message,...(code?{code}:{})},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const account=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
const sameOrigin=(r:NextRequest)=>r.headers.get("origin")===r.nextUrl.origin&&(!r.headers.get("sec-fetch-site")||["same-origin","none"].includes(r.headers.get("sec-fetch-site")!));
type Context={params:Promise<{conversationId:string}>};
async function activeMember(id:string,subject:string){const r=await getConnectPool().query("select 1 from connect.conversation_participants where conversation_id=$1::uuid and participant_subject=$2 and participant_state='active'",[id,subject]);return !!r.rowCount;}
export async function GET(request:NextRequest,context:Context){
 const user=account(request);if(!user)return fail("Sign in with Barkalmo Account first.",401,"AUTH_REQUIRED");
 const {conversationId}=await context.params;if(!UUID.test(conversationId))return fail("Conversation ID is invalid.",400);
 const limit=Number(request.nextUrl.searchParams.get("limit")??"50");if(!Number.isInteger(limit)||limit<1||limit>100)return fail("Limit must be between 1 and 100.",400);
 const cursor=request.nextUrl.searchParams.get("before");let cursorAt:string|null=null,cursorId:string|null=null;
 if(cursor){const i=cursor.indexOf("~");if(i<1||!Number.isFinite(Date.parse(cursor.slice(0,i)))||!UUID.test(cursor.slice(i+1)))return fail("Message cursor is invalid.",400);cursorAt=new Date(cursor.slice(0,i)).toISOString();cursorId=cursor.slice(i+1);}
 try{
  if(!await activeMember(conversationId,user.centralSubject))return fail("Conversation was not found.",404);
  const r=await getConnectPool().query(`select m.id,m.conversation_id as "conversationId",m.sender_subject as "senderSubject",(m.sender_subject=$2) as "isMine",case when m.deleted_at is null then m.body else '' end as body,m.created_at as "createdAt",m.edited_at as "editedAt",m.deleted_at as "deletedAt",
   coalesce((select jsonb_agg(a.media_id order by a.position) from connect.message_attachments a where a.message_id=m.id),'[]'::jsonb) as "mediaIds"
   from connect.messages m where m.conversation_id=$1::uuid and (m.moderation_state='approved' or m.sender_subject=$2)
   and ($3::timestamptz is null or (m.created_at,m.id)<($3::timestamptz,$4::uuid))
   and (select count(*) from connect.messages recent where recent.sender_subject=$2 and recent.created_at>now()-interval '1 minute') < 30\n   and not exists(select 1 from connect.conversation_participants o join connect.blocks b on (b.blocker_subject=$2 and b.blocked_subject=o.participant_subject) or (b.blocker_subject=o.participant_subject and b.blocked_subject=$2) where o.conversation_id=m.conversation_id and o.participant_state='active' and o.participant_subject<>$2)
   order by m.created_at desc,m.id desc limit $5`,[conversationId,user.centralSubject,cursorAt,cursorId,limit+1]);
  const rows=r.rows as Array<Record<string,unknown>>;const more=rows.length>limit;const items=rows.slice(0,limit).reverse();const last=rows[limit-1];
  return NextResponse.json({messages:items,nextCursor:more&&last?new Date(last.createdAt as string).toISOString()+"~"+String(last.id):null},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Message history is unavailable.",503,"MESSAGE_STORAGE_UNAVAILABLE");}
}
export async function POST(request:NextRequest,context:Context){
 if(!sameOrigin(request))return fail("Messages must be sent from this Connect site.",403,"CROSS_ORIGIN_BLOCKED");
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=account(request);if(!user)return fail("Sign in with Barkalmo Account first.",401,"AUTH_REQUIRED");
 const {conversationId}=await context.params;if(!UUID.test(conversationId))return fail("Conversation ID is invalid.",400);
 const raw=await request.text().catch(()=>"");if(Buffer.byteLength(raw)>12000)return fail("Message request is too large.",413);
 let body:Record<string,unknown>;try{body=JSON.parse(raw);}catch{return fail("A valid JSON object is required.",400);}
 if(Object.keys(body).some(k=>!["body","idempotencyKey","mediaIds"].includes(k)))return fail("Unsupported message fields.",400);
 const message=typeof body.body==="string"?body.body.trim():"";const key=typeof body.idempotencyKey==="string"?body.idempotencyKey:randomUUID();
 const mediaIds=body.mediaIds??[];if(!Array.isArray(mediaIds)||mediaIds.length>10||mediaIds.some(id=>typeof id!=="string"||!UUID.test(id))||new Set(mediaIds).size!==mediaIds.length)return fail("Message media references are invalid.",400);
 if((!message&&!mediaIds.length)||message.length>4000||key.length<8||key.length>128)return fail("Message text, attachments or idempotency key are invalid.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  if(mediaIds.length){
   const ready=await client.query("select id from connect.media_assets where owner_subject=$1 and id=any($2::uuid[]) and scan_status='clean'",[user.centralSubject,mediaIds]);
   if(ready.rowCount!==mediaIds.length){await client.query("rollback");return fail("One or more message attachments are not cleared by the security scanner.",409);}
  }
  const r=await client.query(`insert into connect.messages(conversation_id,sender_subject,body,moderation_state,client_idempotency_key)
   select c.id,$2,$3,'approved',$4 from connect.conversations c
   where c.id=$1::uuid and (select count(*) from connect.messages recent where recent.sender_subject=$2 and recent.created_at>now()-interval '1 minute') < 30 and exists(select 1 from connect.conversation_participants p where p.conversation_id=c.id and p.participant_subject=$2 and p.participant_state='active')
   and not exists(select 1 from connect.conversation_participants o join connect.blocks b on (b.blocker_subject=$2 and b.blocked_subject=o.participant_subject) or (b.blocker_subject=o.participant_subject and b.blocked_subject=$2) where o.conversation_id=c.id and o.participant_state='active' and o.participant_subject<>$2)
   on conflict(conversation_id,sender_subject,client_idempotency_key) do update set client_idempotency_key=excluded.client_idempotency_key
   returning id,conversation_id as "conversationId",sender_subject as "senderSubject",true as "isMine",body,moderation_state as "moderationState",created_at as "createdAt"`,[conversationId,user.centralSubject,message,key]);
  if(!r.rows[0]){await client.query("rollback");return fail("Conversation is unavailable or messaging is blocked.",404);}
  if(mediaIds.length){
   await client.query("insert into connect.message_attachments(message_id,media_id,position) select $1::uuid,x,ordinality-1 from unnest($2::uuid[]) with ordinality as items(x,ordinality) on conflict(message_id,media_id) do nothing",[r.rows[0].id,mediaIds]);
  }
  await client.query("update connect.conversations set updated_at=now() where id=$1::uuid",[conversationId]);
  await client.query("commit");
  return NextResponse.json({message:{...r.rows[0],mediaIds}},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>{});return fail("Message could not be saved.",503,"MESSAGE_STORAGE_UNAVAILABLE");}
 finally{client.release();}
}
export async function PATCH(request:NextRequest,context:Context){
 if(!sameOrigin(request))return fail("Read state updates must come from this Connect site.",403);
 const user=account(request);if(!user)return fail("Sign in first.",401);
 const {conversationId}=await context.params;if(!UUID.test(conversationId))return fail("Conversation ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const id=typeof body?.lastReadMessageId==="string"?body.lastReadMessageId:"";if(!UUID.test(id))return fail("Read cursor is invalid.",400);
 try{
  const r=await getConnectPool().query(`insert into connect.message_read_cursors(conversation_id,participant_subject,last_read_message_id,last_read_at)
   select m.conversation_id,$2,m.id,now() from connect.messages m where m.id=$1::uuid and m.conversation_id=$3::uuid
   and exists(select 1 from connect.conversation_participants p where p.conversation_id=m.conversation_id and p.participant_subject=$2 and p.participant_state='active')
   on conflict(conversation_id,participant_subject) do update set last_read_message_id=excluded.last_read_message_id,last_read_at=now() where connect.message_read_cursors.last_read_message_id is null or (select created_at from connect.messages where id=excluded.last_read_message_id) >= (select created_at from connect.messages where id=connect.message_read_cursors.last_read_message_id)
   returning conversation_id as "conversationId",last_read_message_id as "lastReadMessageId",last_read_at as "readAt"`,[id,user.centralSubject,conversationId]);
  if(!r.rowCount)return fail("Message or conversation was not found.",404);
  return NextResponse.json({readCursor:r.rows[0]},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Read state could not be saved.",503);}
}
