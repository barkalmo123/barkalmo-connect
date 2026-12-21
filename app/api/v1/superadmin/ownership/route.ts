import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
export async function GET(request:NextRequest){
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!hasConnectCapability(actor,"connect:communities:manage"))return fail("Connect community-management authority is required.",403);
 try{
  const result=await getConnectPool().query(`select g.id::text as id,g.slug,g.name,g.creator_subject as "ownerSubject",
   coalesce(owner.display_name,'Unresolved account') as "ownerDisplayName",coalesce(owner.handle,'') as "ownerHandle",
   (select count(*)::int from connect.group_memberships gm where gm.group_id=g.id and gm.membership_state='active') as "memberCount",
   t.request_state as "transferStatus",t.transfer_after as "transferAfter",t.proposed_owner_subject as "proposedOwnerSubject",
   coalesce(nominee.display_name,'') as "proposedOwnerDisplayName",coalesce(nominee.handle,'') as "proposedOwnerHandle",
   coalesce(t.appeal_reason,'') as "appealReason",
   coalesce((select json_agg(json_build_object('subject',gm.member_subject,'handle',coalesce(member.handle,''),'displayName',coalesce(member.display_name,'Community member'),'joinedAt',gm.joined_at) order by gm.joined_at,gm.member_subject)
    from connect.group_memberships gm left join connect.profiles member on member.central_subject=gm.member_subject
    where gm.group_id=g.id and gm.membership_state='active' and gm.member_role<>'owner'),'[]'::json) as members
   from connect.groups g
   left join connect.profiles owner on owner.central_subject=g.creator_subject
   left join lateral(select * from connect.group_ownership_transfers x where x.group_id=g.id and x.request_state in ('scheduled','appeal_pending') order by x.created_at desc limit 1)t on true
   left join connect.profiles nominee on nominee.central_subject=t.proposed_owner_subject
   order by g.created_at desc limit 200`);
  return NextResponse.json({groups:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Ownership administration data is unavailable.",503);}
}