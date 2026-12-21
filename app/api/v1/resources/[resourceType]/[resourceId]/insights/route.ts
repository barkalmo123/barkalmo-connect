import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{resourceType:string;resourceId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
export async function GET(request:NextRequest,ctx:Context){
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!actor)return fail("Sign in with Barkalmo Account first.",401);
 const p=await ctx.params;const kind=p.resourceType;const id=p.resourceId;
 if(!["page","group"].includes(kind)||!UUID.test(id))return fail("Page or Group was not found.",404);
 const pool=getConnectPool();
 const ownerQuery=kind==="page"?"select owner_subject as owner from connect.pages where id=$1::uuid":"select creator_subject as owner from connect.groups where id=$1::uuid";
 const owner=await pool.query(ownerQuery,[id]);if(!owner.rowCount)return fail("Page or Group was not found.",404);
 const grant=await pool.query("select 1 from connect.resource_admin_grants where resource_type=$1 and resource_id=$2::uuid and central_subject=$3 and revoked_at is null and (expires_at is null or expires_at>now()) and coalesce((permissions->>'view_insights')::boolean,false)",[kind,id,actor.centralSubject]);
 if(owner.rows[0].owner!==actor.centralSubject&&!hasConnectCapability(actor,"connect:analytics:read")&&!grant.rowCount)return fail("The owner has not granted analytics access.",403);
 if(kind==="page"){
  const [followers,content]=await Promise.all([
   pool.query("select count(*)::int as total,count(*) filter(where created_at>=now()-interval '30 days')::int as last_30_days from connect.page_follows where page_id=$1::uuid",[id]),
   pool.query("select status,count(*)::int as count from connect.page_content where page_id=$1::uuid group by status",[id])
  ]);
  return NextResponse.json({resourceType:"page",followers:followers.rows[0],contentByStatus:content.rows},{headers:{"Cache-Control":"no-store"}});
 }
 const [members,created]=await Promise.all([
  pool.query("select count(*) filter(where membership_state='active')::int as active,count(*) filter(where membership_state='pending')::int as pending,count(*) filter(where membership_state='suspended')::int as suspended from connect.group_memberships where group_id=$1::uuid",[id]),
  pool.query("select created_at as \"createdAt\",visibility,moderation_state as \"moderationState\" from connect.groups where id=$1::uuid",[id])
 ]);
 return NextResponse.json({resourceType:"group",members:members.rows[0],group:created.rows[0]},{headers:{"Cache-Control":"no-store"}});
}
