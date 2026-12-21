import { NextRequest, NextResponse } from "next/server";
import { getConnectSessionCookieName, openConnectSession } from "@/lib/identity/session";
import { getConnectPool } from "@/lib/server/connect-database";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const fail = (message: string, status: number, code?: string) => NextResponse.json({ error: message, ...(code ? { code } : {}) }, { status, headers: { "Cache-Control": "no-store", Vary: "Cookie, Origin" } });
const account = (r: NextRequest) => openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
const sameOrigin = (r: NextRequest) => r.headers.get("origin") === r.nextUrl.origin && (!r.headers.get("sec-fetch-site") || ["same-origin","none"].includes(r.headers.get("sec-fetch-site")!));
export async function GET(request: NextRequest) {
 const user = account(request); if (!user) return fail("Sign in with Barkalmo Account first.",401,"AUTH_REQUIRED");
 try {
  const result = await getConnectPool().query(`select c.id, c.conversation_type as "type", c.updated_at as "updatedAt",
    (select p.central_subject from connect.conversation_participants p where p.conversation_id=c.id and p.participant_subject<>$1 and p.participant_state='active' order by p.joined_at limit 1) as "otherSubject",
    (select pr.handle from connect.conversation_participants p join connect.profiles pr on pr.central_subject=p.participant_subject where p.conversation_id=c.id and p.participant_subject<>$1 and p.participant_state='active' order by p.joined_at limit 1) as "otherHandle",
    case when c.conversation_type='group' then (select g.name from connect.conversation_groups g where g.conversation_id=c.id)
      else (select pr.display_name from connect.conversation_participants p join connect.profiles pr on pr.central_subject=p.participant_subject where p.conversation_id=c.id and p.participant_subject<>$1 and p.participant_state='active' order by p.joined_at limit 1) end as "otherDisplayName",
    (select m.body from connect.messages m where m.conversation_id=c.id and (m.moderation_state='approved' or m.sender_subject=$1) order by m.created_at desc limit 1) as "lastMessage",
    (select m.created_at from connect.messages m where m.conversation_id=c.id and (m.moderation_state='approved' or m.sender_subject=$1) order by m.created_at desc limit 1) as "lastMessageAt",
    (select count(*)::int from connect.messages m left join connect.message_read_cursors rc on rc.conversation_id=m.conversation_id and rc.participant_subject=$1 where m.conversation_id=c.id and m.sender_subject<>$1 and m.moderation_state='approved' and (rc.last_read_at is null or m.created_at>rc.last_read_at)) as "unreadCount"
    from connect.conversations c join connect.conversation_participants mine on mine.conversation_id=c.id and mine.participant_subject=$1 and mine.participant_state='active'
    where not exists (select 1 from connect.conversation_participants other join connect.blocks b on (b.blocker_subject=$1 and b.blocked_subject=other.participant_subject) or (b.blocker_subject=other.participant_subject and b.blocked_subject=$1) where other.conversation_id=c.id and other.participant_state='active' and other.participant_subject<>$1)
    order by c.updated_at desc limit 100`,[user.centralSubject]);
  return NextResponse.json({ conversations: result.rows },{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 } catch { return fail("Conversation storage is unavailable.",503,"MESSAGE_STORAGE_UNAVAILABLE"); }
}
export async function POST(request: NextRequest) {
 if(!sameOrigin(request))return fail("Conversation creation must come from this Connect site.",403,"CROSS_ORIGIN_BLOCKED");
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=account(request);if(!user)return fail("Sign in with Barkalmo Account first.",401,"AUTH_REQUIRED");
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const target=typeof body?.participantSubject==="string"?body.participantSubject:"";
 if(!target||target.length>255||target===user.centralSubject)return fail("Choose a valid account to start a conversation.",400);
 const pool=getConnectPool();const client=await pool.connect();
 try{
  await client.query("begin");
  const available=await client.query(`select p.central_subject from connect.profiles p left join connect.profile_settings s on s.central_subject=p.central_subject
   where p.central_subject=$1 and coalesce(s.allow_message_requests,true)=true
   and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=$1) or (b.blocker_subject=$1 and b.blocked_subject=$2))`,[target,user.centralSubject]);
  if(!available.rowCount){await client.query("rollback");return fail("This account is unavailable for message requests.",404);}
  await client.query("select pg_advisory_xact_lock(hashtextextended(least($1,$2)||':'||greatest($1,$2),0))",[user.centralSubject,target]);
  const found=await client.query(`select c.id from connect.conversations c
    join connect.conversation_participants a on a.conversation_id=c.id and a.participant_subject=$1 and a.participant_state='active'
    join connect.conversation_participants b on b.conversation_id=c.id and b.participant_subject=$2 and b.participant_state='active'
    where c.conversation_type='direct' and (select count(*) from connect.conversation_participants x where x.conversation_id=c.id and x.participant_state='active')=2
    order by c.created_at limit 1`,[user.centralSubject,target]);
  let id=found.rows[0]?.id;
  if(!id){
   const c=await client.query("insert into connect.conversations(conversation_type,created_by_subject) values('direct',$1) returning id",[user.centralSubject]);id=c.rows[0].id;
   await client.query("insert into connect.conversation_participants(conversation_id,participant_subject,participant_role) values($1,$2,'owner'),($1,$3,'member')",[id,user.centralSubject,target]);
  }
  await client.query("commit");
  return NextResponse.json({conversationId:id,created:!found.rowCount},{status:found.rowCount?200:201,headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Conversation could not be created.",503);}finally{client.release();}
}
