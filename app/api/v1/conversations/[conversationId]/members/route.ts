import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{conversationId:string}>};
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const UUID=/^[0-9a-f-]{36}$/i;
async function access(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return {error:fail("Group changes must originate from Connect.",403)} as const;
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return {error:fail("Sign in with Barkalmo Account first.",401)} as const;
 const {conversationId}=await context.params;if(!UUID.test(conversationId))return {error:fail("Conversation ID is invalid.",400)} as const;
 return {user,conversationId} as const;
}
export async function GET(request:NextRequest,context:Context){
 const a=await access(request,context);if("error" in a)return a.error;
 try{
  const r=await getConnectPool().query(`select p.participant_subject as subject,coalesce(pr.handle,'') as handle,coalesce(pr.display_name,'Barkalmo member') as "displayName",p.participant_role as role,p.joined_at as "joinedAt"
   from connect.conversation_participants p left join connect.profiles pr on pr.central_subject=p.participant_subject
   where p.conversation_id=$1::uuid and p.participant_state='active'
   and exists(select 1 from connect.conversation_participants mine where mine.conversation_id=p.conversation_id and mine.participant_subject=$2 and mine.participant_state='active')
   order by case when p.participant_role='owner' then 0 else 1 end,p.joined_at`,[a.conversationId,a.user.centralSubject]);
  return NextResponse.json({members:r.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Group members are unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 const a=await access(request,context);if("error" in a)return a.error;
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const target=typeof body?.participantSubject==="string"?body.participantSubject:"";
 if(!target||target.length>255||target===a.user.centralSubject)return fail("Choose a valid account to add.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const owner=await client.query("select 1 from connect.conversation_participants where conversation_id=$1::uuid and participant_subject=$2 and participant_role='owner' and participant_state='active' for update",[a.conversationId,a.user.centralSubject]);
  if(!owner.rowCount){await client.query("rollback");return fail("Only the group owner can add members.",403);}
  const eligible=await client.query(`select 1 from connect.profiles p where p.central_subject=$1
   and coalesce((select s.allow_message_requests from connect.profile_settings s where s.central_subject=p.central_subject),true)=true
   and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=$1) or (b.blocker_subject=$1 and b.blocked_subject=$2))`,[target,a.user.centralSubject]);
  if(!eligible.rowCount){await client.query("rollback");return fail("That account is unavailable for group invitations.",403);}
  const count=await client.query("select count(*)::int as n from connect.conversation_participants where conversation_id=$1::uuid and participant_state='active'",[a.conversationId]);
  if(count.rows[0].n>=50){await client.query("rollback");return fail("This group has reached its 50-member limit.",409);}
  await client.query(`insert into connect.conversation_participants(conversation_id,participant_subject,participant_role)
   values($1::uuid,$2,'member') on conflict(conversation_id,participant_subject) do update set participant_state='active',joined_at=now()
   where connect.conversation_participants.participant_role<>'owner'`,[a.conversationId,target]);
  await client.query("commit");
  return NextResponse.json({added:true},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Member could not be added.",503);}finally{client.release();}
}
export async function DELETE(request:NextRequest,context:Context){
 const a=await access(request,context);if("error" in a)return a.error;
 const target=request.nextUrl.searchParams.get("participantSubject")||a.user.centralSubject;
 if(target.length>255)return fail("Member identifier is invalid.",400);
 try{
  const r=await getConnectPool().query(`update connect.conversation_participants p set participant_state='left'
   where p.conversation_id=$1::uuid and p.participant_subject=$2 and p.participant_role<>'owner'
   and (p.participant_subject=$3 or exists(select 1 from connect.conversation_participants owner
    where owner.conversation_id=p.conversation_id and owner.participant_subject=$3 and owner.participant_role='owner' and owner.participant_state='active'))
   returning p.participant_subject`,[a.conversationId,target,a.user.centralSubject]);
  if(!r.rowCount)return fail("Member not found, or the owner cannot be removed.",404);
  return NextResponse.json({removed:true},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Member could not be removed.",503);}
}
