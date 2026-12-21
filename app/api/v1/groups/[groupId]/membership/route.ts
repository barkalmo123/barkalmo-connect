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
 if(action!=="join"&&action!=="leave")return fail("Choose join or leave.",400);
 try{
  if(action==="join"){
   const group=await getConnectPool().query("select visibility,moderation_state from connect.groups where id=$1::uuid",[groupId]);
   if(!group.rowCount||group.rows[0].moderation_state!=="approved")return fail("Community is unavailable.",404);
   const state=group.rows[0].visibility==="private"?"pending":"active";
   await getConnectPool().query(`insert into connect.group_memberships(group_id,member_subject,member_role,membership_state)
    values($1::uuid,$2,'member',$3) on conflict(group_id,member_subject) do update set membership_state=excluded.membership_state,updated_at=now()
    where connect.group_memberships.member_role<>'owner'`,[groupId,user.centralSubject,state]);
   return NextResponse.json({membershipState:state},{headers:{"Cache-Control":"no-store"}});
  }
  const r=await getConnectPool().query("update connect.group_memberships set membership_state='left',updated_at=now() where group_id=$1::uuid and member_subject=$2 and member_role<>'owner' returning group_id",[groupId,user.centralSubject]);
  if(!r.rowCount)return fail("Membership was not found or owner membership cannot be left here.",404);
  return NextResponse.json({membershipState:"left"},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Community membership could not be updated.",503);}
}
