import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Context={params:Promise<{groupId:string}>};
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Ownership requests must come from Connect.",403);
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!actor)return fail("Sign in with Barkalmo Account first.",401);
 const {groupId}=await context.params;if(!UUID.test(groupId))return fail("Community ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const action=body?.action;
 if(!["appeal","schedule","approve_appeal","cancel"].includes(String(action)))return fail("Ownership action is invalid.",400);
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
  if(!actor.isSuperAdmin){await client.query("rollback");return fail("Superadmin access is required for this action.",403);}
  if(action==="cancel"){
   await client.query("update connect.group_ownership_transfers set request_state='cancelled',updated_at=now() where group_id=$1::uuid and request_state in ('scheduled','appeal_pending')",[groupId]);
   await client.query("commit");return NextResponse.json({status:"cancelled"},{headers:{"Cache-Control":"no-store"}});
  }
  if(action==="approve_appeal"){
   const updated=await client.query("update connect.group_ownership_transfers set request_state='scheduled',transfer_after=now(),updated_at=now() where group_id=$1::uuid and request_state='appeal_pending' and proposed_owner_subject is not null returning id",[groupId]);
   if(!updated.rowCount){await client.query("rollback");return fail("There is no pending ownership appeal to approve.",404);}
  }else{
   const proposed=typeof body?.alternativeOwnerSubject==="string"?body.alternativeOwnerSubject:null;
   if(proposed){
    const eligible=await client.query("select 1 from connect.group_memberships where group_id=$1::uuid and member_subject=$2 and membership_state='active' and member_role<>'owner'",[groupId,proposed]);
    if(!eligible.rowCount){await client.query("rollback");return fail("The proposed successor must be an active member.",409);}
   }
   await client.query("insert into connect.group_ownership_transfers(group_id,previous_owner_subject,proposed_owner_subject,transfer_after,request_state,requested_by_subject) values($1::uuid,$2,$3,now()+interval '1 month','scheduled',$4) on conflict(group_id) where request_state in ('scheduled','appeal_pending') do update set previous_owner_subject=excluded.previous_owner_subject,proposed_owner_subject=excluded.proposed_owner_subject,transfer_after=excluded.transfer_after,request_state='scheduled',requested_by_subject=excluded.requested_by_subject,updated_at=now()",[groupId,owner,proposed,actor.centralSubject]);
  }
  await client.query("commit");return NextResponse.json({status:"scheduled",transferAfter:action==="approve_appeal"?"immediately":"in_one_month",successorPolicy:"approved alternative account or earliest active member"},{headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Ownership succession could not be saved.",503);}finally{client.release();}
}
