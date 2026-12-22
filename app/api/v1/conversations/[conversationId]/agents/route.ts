import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{conversationId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const actor=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
const sameOrigin=(r:NextRequest)=>r.headers.get("origin")===r.nextUrl.origin&&(!r.headers.get("sec-fetch-site")||["same-origin","none"].includes(r.headers.get("sec-fetch-site")!));
async function activateIfAllConsented(client:Awaited<ReturnType<ReturnType<typeof getConnectPool>["connect"]>>,conversationId:string,agentId:string,approvedBy:string){
 const counts=await client.query(
  `select count(*)::int as active_count,
    count(*) filter(where c.decision='accepted')::int as accepted_count,
    count(*) filter(where c.decision='declined')::int as declined_count
   from connect.conversation_participants p
   left join connect.conversation_agent_consents c
     on c.conversation_id=p.conversation_id and c.agent_id=$2::uuid and c.participant_subject=p.participant_subject
   where p.conversation_id=$1::uuid and p.participant_state='active'`,
  [conversationId,agentId]
 );
 const row=counts.rows[0] as {active_count:number;accepted_count:number;declined_count:number};
 if(row.declined_count>0){
  await client.query("update connect.conversation_agent_participants set participation_state='removed',consented_at=null,updated_at=now() where conversation_id=$1::uuid and agent_id=$2::uuid",[conversationId,agentId]);
  return "removed";
 }
 if(row.active_count>0&&row.accepted_count===row.active_count){
  await client.query("update connect.conversation_agent_participants set participation_state='active',approved_by_subject=$3,consented_at=now(),updated_at=now() where conversation_id=$1::uuid and agent_id=$2::uuid",[conversationId,agentId,approvedBy]);
  return "active";
 }
 await client.query("update connect.conversation_agent_participants set participation_state='invited',consented_at=null,updated_at=now() where conversation_id=$1::uuid and agent_id=$2::uuid",[conversationId,agentId]);
 return "invited";
}
export async function GET(request:NextRequest,context:Context){
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {conversationId}=await context.params;if(!UUID.test(conversationId))return fail("Conversation ID is invalid.",400);
 try{
  const member=await getConnectPool().query("select 1 from connect.conversation_participants where conversation_id=$1::uuid and participant_subject=$2 and participant_state='active'",[conversationId,user.centralSubject]);
  if(!member.rowCount)return fail("Conversation not found.",404);
  const result=await getConnectPool().query(
   `select p.agent_id as "agentId",a.name,a.description,p.participation_state as "participationState",
     (select c.decision from connect.conversation_agent_consents c where c.conversation_id=p.conversation_id and c.agent_id=p.agent_id and c.participant_subject=$2) as "myDecision"
    from connect.conversation_agent_participants p join connect.ai_agents a on a.id=p.agent_id
    where p.conversation_id=$1::uuid and p.participation_state<>'removed'
    order by p.created_at`,
   [conversationId,user.centralSubject]
  );
  return NextResponse.json({agents:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Conversation agent settings are unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(!sameOrigin(request))return fail("Agent invitations must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {conversationId}=await context.params;if(!UUID.test(conversationId))return fail("Conversation ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const agentId=typeof body?.agentId==="string"?body.agentId:"";
 if(!UUID.test(agentId)||Object.keys(body||{}).some(k=>k!=="agentId"))return fail("A valid agent ID is required.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const member=await client.query("select 1 from connect.conversation_participants where conversation_id=$1::uuid and participant_subject=$2 and participant_state='active' for update",[conversationId,user.centralSubject]);
  if(!member.rowCount){await client.query("rollback");return fail("Conversation not found.",404);}
  const agent=await client.query(
   `select a.id from connect.ai_agents a
    left join connect.ai_agent_shares s on s.agent_id=a.id and s.recipient_subject=$2 and s.permission in ('chat','edit')
    where a.id=$1::uuid and a.status='active' and (a.owner_subject=$2 or s.recipient_subject=$2 or a.visibility='public')
      and not exists(select 1 from connect.conversation_participants p join connect.blocks b
        on (b.blocker_subject=$2 and b.blocked_subject=p.participant_subject)
        or (b.blocker_subject=p.participant_subject and b.blocked_subject=$2)
        where p.conversation_id=$3::uuid and p.participant_state='active' and p.participant_subject<>$2)
    limit 1`,
   [agentId,user.centralSubject,conversationId]
  );
  if(!agent.rowCount){await client.query("rollback");return fail("Agent is unavailable or not permitted in this conversation.",404);}
  await client.query(
   `insert into connect.conversation_agent_participants(conversation_id,agent_id,invited_by_subject,participation_state)
    values($1::uuid,$2::uuid,$3,'invited')
    on conflict(conversation_id,agent_id) do update set invited_by_subject=excluded.invited_by_subject,
      participation_state='invited',approved_by_subject=null,consented_at=null,updated_at=now()
    where connect.conversation_agent_participants.participation_state in ('removed','paused')`,
   [conversationId,agentId,user.centralSubject]
  );
  const invitation=await client.query("select participation_state from connect.conversation_agent_participants where conversation_id=$1::uuid and agent_id=$2::uuid",[conversationId,agentId]);
  if(invitation.rows[0]?.participation_state==="removed"){await client.query("rollback");return fail("This agent was already declined or removed from the conversation.",409);}
  await client.query(
   `insert into connect.conversation_agent_consents(conversation_id,agent_id,participant_subject,decision)
    values($1::uuid,$2::uuid,$3,'accepted')
    on conflict(conversation_id,agent_id,participant_subject) do update set decision='accepted',decided_at=now()`,
   [conversationId,agentId,user.centralSubject]
  );
  const state=await activateIfAllConsented(client,conversationId,agentId,user.centralSubject);
  await client.query("commit");
  return NextResponse.json({agentId,participationState:state,notice:state==="active"?"All active participants consented. The AI agent is now active.":"Invitation recorded. Every active human participant must accept before the agent can join."},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{
  await client.query("rollback").catch(()=>{});
  return fail("Agent invitation could not be saved.",503);
 }finally{client.release();}
}
export async function PATCH(request:NextRequest,context:Context){
 if(!sameOrigin(request))return fail("Consent updates must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {conversationId}=await context.params;if(!UUID.test(conversationId))return fail("Conversation ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const agentId=typeof body?.agentId==="string"?body.agentId:"";
 const decision=typeof body?.decision==="string"?body.decision:"";
 if(!UUID.test(agentId)||!["accepted","declined"].includes(decision)||Object.keys(body||{}).some(k=>!["agentId","decision"].includes(k)))return fail("Agent ID and consent decision are required.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const member=await client.query(
   `select 1 from connect.conversation_participants p join connect.conversation_agent_participants a on a.conversation_id=p.conversation_id
    where p.conversation_id=$1::uuid and p.participant_subject=$2 and p.participant_state='active'
      and a.agent_id=$3::uuid and a.participation_state in ('invited','active') for update`,
   [conversationId,user.centralSubject,agentId]
  );
  if(!member.rowCount){await client.query("rollback");return fail("No active invitation exists for this conversation and agent.",404);}
  await client.query(
   `insert into connect.conversation_agent_consents(conversation_id,agent_id,participant_subject,decision)
    values($1::uuid,$2::uuid,$3,$4)
    on conflict(conversation_id,agent_id,participant_subject) do update set decision=excluded.decision,decided_at=now()`,
   [conversationId,agentId,user.centralSubject,decision]
  );
  const state=decision==="declined"?"removed":await activateIfAllConsented(client,conversationId,agentId,user.centralSubject);
  if(decision==="declined")await client.query("update connect.conversation_agent_participants set participation_state='removed',consented_at=null,updated_at=now() where conversation_id=$1::uuid and agent_id=$2::uuid",[conversationId,agentId]);
  await client.query("commit");
  return NextResponse.json({agentId,participationState:state,notice:state==="active"?"All active participants consented. The agent is active.":state==="removed"?"The agent will not participate in this conversation.":"Your consent is saved. The agent remains inactive until all active participants accept."},{headers:{"Cache-Control":"no-store"}});
 }catch{
  await client.query("rollback").catch(()=>{});
  return fail("Agent consent could not be saved.",503);
 }finally{client.release();}
}
