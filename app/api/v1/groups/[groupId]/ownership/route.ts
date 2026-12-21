import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Context={params:Promise<{groupId:string}>};
export async function GET(request:NextRequest,context:Context){
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!actor)return fail("Sign in with Barkalmo Account first.",401);
 const {groupId}=await context.params;if(!UUID.test(groupId))return fail("Community ID is invalid.",400);
 try{
  const group=await getConnectPool().query("select creator_subject from connect.groups where id=$1::uuid",[groupId]);
  if(!group.rowCount)return fail("Community was not found.",404);
  const owner=String(group.rows[0].creator_subject);
  if(actor.centralSubject!==owner&&!hasConnectCapability(actor,"connect:communities:manage"))return fail("Only the community owner or an authorized Connect community administrator can view succession details.",403);
  const members=await getConnectPool().query(`select gm.member_subject as subject,coalesce(p.handle,'') as handle,coalesce(p.display_name,'Community member') as "displayName",gm.joined_at as "joinedAt"
   from connect.group_memberships gm left join connect.profiles p on p.central_subject=gm.member_subject
   where gm.group_id=$1::uuid and gm.membership_state='active' and gm.member_role<>'owner'
   order by gm.joined_at asc,gm.member_subject asc`,[groupId]);
  const transfer=await getConnectPool().query(`select request_state as status,transfer_after as "transferAfter",proposed_owner_subject as "proposedOwnerSubject",appeal_reason as "appealReason"
   from connect.group_ownership_transfers where group_id=$1::uuid and request_state in ('scheduled','appeal_pending') order by created_at desc limit 1`,[groupId]);
  return NextResponse.json({members:members.rows,transfer:transfer.rows[0]??null,isOwner:actor.centralSubject===owner},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Ownership details are unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Ownership requests must come from Connect.",403);
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!actor)return fail("Sign in with Barkalmo Account first.",401);
 const {groupId}=await context.params;if(!UUID.test(groupId))return fail("Community ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const action=body?.action;
 const reason=typeof body?.reason==="string"?body.reason.trim():"";
 if(!["appeal","schedule","approve_appeal","cancel"].includes(String(action)))return fail("Ownership action is invalid.",400);
 if(action!=="appeal"&&(reason.length<10||reason.length>2000))return fail("A 10–2,000 character administrative reason is required.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const group=await client.query("select creator_subject from connect.groups where id=$1::uuid for update",[groupId]);
  if(!group.rowCount){await client.query("rollback");return fail("Community was not found.",404);}
  const owner=String(group.rows[0].creator_subject);
  if(action==="appeal"){
   if(actor.centralSubject!==owner){await client.query("rollback");return fail("Only the current owner can submit a succession appeal.",403);}
   const nominee=typeof body?.alternativeOwnerSubject==="string"?body.alternativeOwnerSubject:"";
   const reason=typeof body?.reason==="string"?body.reason.trim():"";
   if(!nominee||nominee===owner||reason.length<10||reason.length>2000){await client.query("rollback");return fail("Provide an eligible alternative account and an appeal reason of 10–2,000 characters.",400);}
   const eligible=await client.query("select 1 from connect.group_memberships where group_id=$1::uuid and member_subject=$2 and membership_state='active' and member_role<>'owner'",[groupId,nominee]);
   if(!eligible.rowCount){await client.query("rollback");return fail("The alternative account must already be an active community member.",409);}
   await client.query("insert into connect.group_ownership_transfers(group_id,previous_owner_subject,proposed_owner_subject,transfer_after,request_state,requested_by_subject,appeal_reason) values($1::uuid,$2,$3,now()+interval '1 month','appeal_pending',$2,$4) on conflict(group_id) where request_state in ('scheduled','appeal_pending') do update set proposed_owner_subject=excluded.proposed_owner_subject,transfer_after=excluded.transfer_after,request_state='appeal_pending',requested_by_subject=excluded.requested_by_subject,appeal_reason=excluded.appeal_reason,updated_at=now()",[groupId,owner,nominee,reason]);
   await client.query("commit");return NextResponse.json({status:"appeal_pending",review:"A Superadmin must review this succession appeal."},{headers:{"Cache-Control":"no-store"}});
  }
  if(!hasConnectCapability(actor,"connect:communities:manage")){await client.query("rollback");return fail("Connect community-management authority is required for this action.",403);}
  if(action==="cancel"){
   const cancelled=await client.query("update connect.group_ownership_transfers set request_state='cancelled',updated_at=now() where group_id=$1::uuid and request_state in ('scheduled','appeal_pending') returning id",[groupId]);
   if(cancelled.rowCount)await client.query("insert into connect.group_ownership_admin_audit(group_id,actor_subject,action,reason,details) values($1::uuid,$2,'cancel',$3,$4::jsonb)",[groupId,actor.centralSubject,reason,JSON.stringify({transferId:cancelled.rows[0].id})]);
   await client.query("commit");return NextResponse.json({status:"cancelled"},{headers:{"Cache-Control":"no-store"}});
  }
  if(action==="approve_appeal"){
   const updated=await client.query("update connect.group_ownership_transfers set request_state='scheduled',transfer_after=now(),updated_at=now() where group_id=$1::uuid and request_state='appeal_pending' and proposed_owner_subject is not null returning id,proposed_owner_subject",[groupId]);
   if(!updated.rowCount){await client.query("rollback");return fail("There is no pending ownership appeal to approve.",404);}
   await client.query("insert into connect.group_ownership_admin_audit(group_id,actor_subject,action,reason,details) values($1::uuid,$2,'approve_appeal',$3,$4::jsonb)",[groupId,actor.centralSubject,reason,JSON.stringify({transferId:updated.rows[0].id,successor:updated.rows[0].proposed_owner_subject})]);
  }else{
   const proposed=typeof body?.alternativeOwnerSubject==="string"?body.alternativeOwnerSubject:null;
   if(proposed){
    const eligible=await client.query("select 1 from connect.group_memberships where group_id=$1::uuid and member_subject=$2 and membership_state='active' and member_role<>'owner'",[groupId,proposed]);
    if(!eligible.rowCount){await client.query("rollback");return fail("The proposed successor must be an active member.",409);}
   }
   const scheduled=await client.query("insert into connect.group_ownership_transfers(group_id,previous_owner_subject,proposed_owner_subject,transfer_after,request_state,requested_by_subject,appeal_reason) values($1::uuid,$2,$3,now()+interval '1 month','scheduled',$4,$5) on conflict(group_id) where request_state in ('scheduled','appeal_pending') do update set previous_owner_subject=excluded.previous_owner_subject,proposed_owner_subject=excluded.proposed_owner_subject,transfer_after=excluded.transfer_after,request_state='scheduled',requested_by_subject=excluded.requested_by_subject,appeal_reason=excluded.appeal_reason,updated_at=now() returning id",[groupId,owner,proposed,actor.centralSubject,reason]);
   await client.query("insert into connect.group_ownership_admin_audit(group_id,actor_subject,action,reason,details) values($1::uuid,$2,'schedule',$3,$4::jsonb)",[groupId,actor.centralSubject,reason,JSON.stringify({transferId:scheduled.rows[0].id,successor:proposed})]);
  }
  await client.query("commit");return NextResponse.json({status:"scheduled",transferAfter:action==="approve_appeal"?"immediately":"in_one_month",successorPolicy:"approved alternative account or earliest active member"},{headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Ownership succession could not be saved.",503);}finally{client.release();}
}
