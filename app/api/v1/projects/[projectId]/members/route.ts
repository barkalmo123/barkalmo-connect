import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{projectId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
async function project(context:Context){return (await context.params).projectId;}
export async function GET(request:NextRequest,context:Context){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const id=await project(context);if(!UUID.test(id))return fail("Project ID is invalid.",400);
 try{
  const access=await getConnectPool().query("select 1 from connect.collaboration_project_members where project_id=$1::uuid and member_subject=$2 and membership_state='active'",[id,user.centralSubject]);
  if(!access.rowCount)return fail("Project not found.",404);
  const r=await getConnectPool().query(
   `select m.member_subject as "memberSubject",p.handle,p.display_name as "displayName",m.member_role as role,m.membership_state as state,m.created_at as "createdAt"
    from connect.collaboration_project_members m join connect.profiles p on p.central_subject=m.member_subject
    where m.project_id=$1::uuid order by case m.membership_state when 'active' then 0 when 'invited' then 1 else 2 end,m.created_at`,[id]);
  return NextResponse.json({members:r.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Project members are unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Invitations must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const id=await project(context);if(!UUID.test(id))return fail("Project ID is invalid.",400);
 const b=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const handle=typeof b?.handle==="string"?b.handle.trim().replace(/^@/,"").toLowerCase():"";
 const role=typeof b?.role==="string"?b.role:"contributor";
 if(!/^[a-z0-9_.-]{2,40}$/.test(handle)||!["contributor","viewer","manager"].includes(role)||Object.keys(b||{}).some(k=>!["handle","role"].includes(k)))return fail("Member handle or role is invalid.",400);
 try{
  const r=await getConnectPool().query(
   `insert into connect.collaboration_project_members(project_id,member_subject,member_role,membership_state,granted_by_subject)
    select $1::uuid,p.central_subject,$4,'invited',$2 from connect.profiles p
    join connect.collaboration_project_members actor on actor.project_id=$1::uuid and actor.member_subject=$2 and actor.membership_state='active'
    where p.handle=$3 and p.central_subject<>$2
      and (actor.member_role='owner' or (actor.member_role='manager' and $4<>'manager'))
    on conflict(project_id,member_subject) do update set member_role=excluded.member_role,membership_state='invited',granted_by_subject=excluded.granted_by_subject
    where connect.collaboration_project_members.membership_state in ('left','removed')
    returning member_subject as "memberSubject",member_role as role,membership_state as state`,
   [id,user.centralSubject,handle,role]);
  if(!r.rowCount)return fail("Member not found, already invited, or your project role cannot grant this access.",409);
  return NextResponse.json({invitation:r.rows[0],notice:"Invitation created. The member must accept before accessing the workspace."},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Project invitation could not be created.",503);}
}
export async function PATCH(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Membership changes must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const id=await project(context);if(!UUID.test(id))return fail("Project ID is invalid.",400);
 const b=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const action=typeof b?.action==="string"?b.action:"";
 const target=typeof b?.memberSubject==="string"?b.memberSubject:user.centralSubject;
 const role=typeof b?.role==="string"?b.role:"";
 if(!["accept","leave","remove","set_role"].includes(action)||Object.keys(b||{}).some(k=>!["action","memberSubject","role"].includes(k))||!target|| (action==="set_role"&&!["manager","contributor","viewer"].includes(role)))return fail("Membership action is invalid.",400);
 try{
  if(action==="accept"||action==="leave"){
   if(target!==user.centralSubject)return fail("You can only accept or leave your own membership.",403);
   const state=action==="accept"?"active":"left";
   const r=await getConnectPool().query("update connect.collaboration_project_members set membership_state=$3 where project_id=$1::uuid and member_subject=$2 and membership_state=$4 returning member_subject",[id,target,state,action==="accept"?"invited":"active"]);
   if(!r.rowCount)return fail("Invitation or active membership not found.",404);
   return NextResponse.json({state});
  }
  const r=await getConnectPool().query(
   `update connect.collaboration_project_members target_member set
      member_role=case when $4='set_role' then $5 else target_member.member_role end,
      membership_state=case when $4='remove' then 'removed' else target_member.membership_state end
    from connect.collaboration_project_members actor
    where target_member.project_id=$1::uuid and target_member.member_subject=$2
      and actor.project_id=$1::uuid and actor.member_subject=$3 and actor.membership_state='active'
      and target_member.membership_state='active' and target_member.member_role<>'owner'
      and (actor.member_role='owner' or (actor.member_role='manager' and $4='remove' and target_member.member_role in ('contributor','viewer')))
    returning target_member.member_role as role,target_member.membership_state as state`,
   [id,target,user.centralSubject,action,role]);
  if(!r.rowCount)return fail("Member not found or your project role cannot change this membership.",403);
  return NextResponse.json({membership:r.rows[0]});
 }catch{return fail("Membership could not be updated.",503);}
}
