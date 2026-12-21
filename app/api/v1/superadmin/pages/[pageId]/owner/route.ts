import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{pageId:string}>};const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:NextRequest,ctx:Ctx){
 if(request.headers.get("origin")!==request.nextUrl.origin)return NextResponse.json({error:"Request origin rejected."},{status:403});
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!actor||!hasConnectCapability(actor,"connect:pages:manage"))return NextResponse.json({error:"Connect Page-management authority is required."},{status:403});
 const {pageId}=await ctx.params;if(!UUID.test(pageId))return NextResponse.json({error:"Page ID is invalid."},{status:400});
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const subject=typeof body?.ownerSubject==="string"?body.ownerSubject.trim():"";
 const reason=typeof body?.reason==="string"?body.reason.trim():"";
 if(!subject||reason.length<10||reason.length>1000)return NextResponse.json({error:"Provide an existing account subject and a reason of 10–1,000 characters."},{status:400});
 const pool=getConnectPool();const client=await pool.connect();
 try{
  await client.query("begin");
  const page=await client.query("select owner_subject from connect.pages where id=$1::uuid for update",[pageId]);
  if(!page.rowCount){await client.query("rollback");return NextResponse.json({error:"Page not found."},{status:404});}
  const profile=await client.query("select 1 from connect.profiles where central_subject=$1",[subject]);
  if(!profile.rowCount){await client.query("rollback");return NextResponse.json({error:"The selected account does not exist in Barkalmo Connect."},{status:404});}
  const previous=page.rows[0].owner_subject as string|null;
  if(previous&&previous!==subject){
   await client.query("update connect.page_roles set role='admin' where page_id=$1::uuid and central_subject=$2 and revoked_at is null",[pageId,previous]);
  }
  await client.query("insert into connect.page_roles(page_id,central_subject,role,granted_by,granted_at,revoked_at) values($1::uuid,$2,'owner',$3,now(),null) on conflict(page_id,central_subject) do update set role='owner',granted_by=excluded.granted_by,granted_at=now(),revoked_at=null",[pageId,subject,actor.centralSubject]);
  await client.query("update connect.pages set owner_subject=$2,updated_at=now() where id=$1::uuid",[pageId,subject]);
  await client.query("insert into connect.resource_governance_audit(resource_type,resource_id,actor_subject,target_subject,action,reason,details) values('page',$1::uuid,$2,$3,'initial_owner_assigned',$4,$5::jsonb)",[pageId,actor.centralSubject,subject,reason,JSON.stringify({previousOwner:previous})]);
  await client.query("commit");return NextResponse.json({assigned:true,ownerSubject:subject});
 }catch{await client.query("rollback").catch(()=>undefined);return NextResponse.json({error:"Page owner assignment failed."},{status:503});}finally{client.release();}
}
