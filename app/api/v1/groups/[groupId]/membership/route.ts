import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const UUID=/^[0-9a-f-]{36}$/i;
type Context={params:Promise<{groupId:string}>};
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Membership changes must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const {groupId}=await context.params;if(!UUID.test(groupId))return fail("Community ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;const action=body?.action;
 if(!["join","leave","approve","remove"].includes(String(action)))return fail("Choose join, leave, approve or remove.",400);
 const pool=getConnectPool();
 try{
  if(action==="join"){
   const group=await pool.query("select visibility,moderation_state,settings from connect.groups where id=$1::uuid",[groupId]);
   if(!group.rowCount||group.rows[0].moderation_state!=="approved")return fail("Community is unavailable.",404);
   const settings=(group.rows[0].settings||{}) as Record<string,unknown>;
   const state=group.rows[0].visibility==="private"||settings.joinApproval===true?"pending":"active";
   await pool.query(`insert into connect.group_memberships(group_id,member_subject,member_role,membership_state)
    values($1::uuid,$2,'member',$3) on conflict(group_id,member_subject) do update set membership_state=excluded.membership_state,updated_at=now()
    where connect.group_memberships.member_role<>'owner'`,[groupId,user.centralSubject,state]);
   return NextResponse.json({membershipState:state},{headers:{"Cache-Control":"no-store"}});
  }
  if(action==="leave"){
   const r=await pool.query("update connect.group_memberships set membership_state='left',updated_at=now() where group_id=$1::uuid and member_subject=$2 and member_role<>'owner' returning group_id",[groupId,user.centralSubject]);
   if(!r.rowCount)return fail("Membership was not found or owner membership cannot be left here.",404);
   return NextResponse.json({membershipState:"left"},{headers:{"Cache-Control":"no-store"}});
  }
  const target=typeof body?.memberSubject==="string"?body.memberSubject.trim():"";
  const reason=typeof body?.reason==="string"?body.reason.trim():"";
  if(!target||target.length>255||reason.length<10||reason.length>1000)return fail("Provide a member account and a 10–1,000 character reason.",400);
  const permission=await pool.query(`select
    exists(select 1 from connect.group_memberships gm where gm.group_id=$1::uuid and gm.member_subject=$2 and gm.member_role='owner' and gm.membership_state='active')
    or exists(select 1 from connect.resource_admin_grants g where g.resource_type='group' and g.resource_id=$1::uuid and g.central_subject=$2 and g.revoked_at is null and (g.expires_at is null or g.expires_at>now()) and coalesce((g.permissions->>'manage_members')::boolean,false)) as allowed`,[groupId,user.centralSubject]);
  if(!permission.rows[0]?.allowed&&!user.isSuperAdmin)return fail("The Group owner has not granted member-management permission.",403);
  if(target===user.centralSubject)return fail("You cannot remove or approve your own membership.",400);
  const client=await pool.connect();
  try{
   await client.query("begin");
   const member=await client.query("select member_role,membership_state from connect.group_memberships where group_id=$1::uuid and member_subject=$2 for update",[groupId,target]);
   if(!member.rowCount){await client.query("rollback");return fail("Member record was not found.",404);}
   if(member.rows[0].member_role==="owner"){await client.query("rollback");return fail("The sole Group owner cannot be changed through member management.",403);}
   if(action==="approve"){
    if(member.rows[0].membership_state!=="pending"){await client.query("rollback");return fail("Only pending join requests can be approved.",409);}
    await client.query("update connect.group_memberships set membership_state='active',updated_at=now() where group_id=$1::uuid and member_subject=$2",[groupId,target]);
   }else{
    if(!["active","pending"].includes(String(member.rows[0].membership_state))){await client.query("rollback");return fail("This membership is not active or pending.",409);}
    await client.query("update connect.group_memberships set membership_state='left',updated_at=now() where group_id=$1::uuid and member_subject=$2",[groupId,target]);
   }
   await client.query("insert into connect.resource_governance_audit(resource_type,resource_id,actor_subject,target_subject,action,reason) values('group',$1::uuid,$2,$3,$4,$5)",[groupId,user.centralSubject,target,action==="approve"?"member_join_approved":"member_removed",reason]);
   await client.query("commit");
   return NextResponse.json({updated:true,membershipState:action==="approve"?"active":"left"},{headers:{"Cache-Control":"no-store"}});
  }catch{await client.query("rollback").catch(()=>undefined);return fail("Group membership could not be updated.",503);}finally{client.release();}
 }catch{return fail("Community membership could not be updated.",503);}
}
