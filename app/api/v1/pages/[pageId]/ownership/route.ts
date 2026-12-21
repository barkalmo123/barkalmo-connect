import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
type Ctx={params:Promise<{pageId:string}>};
async function load(request:NextRequest,ctx:Ctx){
 if(request.method!=="GET"&&request.headers.get("origin")!==request.nextUrl.origin)return {error:fail("Ownership requests must come from Connect.",403)} as const;
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!actor)return {error:fail("Sign in with Barkalmo Account first.",401)} as const;
 const {pageId}=await ctx.params;if(!UUID.test(pageId))return {error:fail("Page ID is invalid.",400)} as const;
 const pool=getConnectPool();const page=await pool.query("select id,owner_subject from connect.pages where id=$1::uuid",[pageId]);
 if(!page.rowCount)return {error:fail("Page not found.",404)} as const;
 const owner=page.rows[0].owner_subject as string|null;
 const isOwner=owner===actor.centralSubject;
 if(!isOwner&&!actor.isSuperAdmin)return {error:fail("Only the Page owner or Superadmin can manage succession.",403)} as const;
 return {actor,pageId,owner,isOwner,pool} as const;
}
export async function GET(request:NextRequest,ctx:Ctx){
 const c=await load(request,ctx);if("error" in c)return c.error;
 const [members,transfer]=await Promise.all([
 c.pool.query("select central_subject,role,granted_at from connect.page_roles where page_id=$1::uuid and revoked_at is null and role<>'owner' order by granted_at,central_subject",[c.pageId]),
 c.pool.query("select id,proposed_owner_subject,transfer_after,request_state,reason from connect.page_ownership_transfers where page_id=$1::uuid and request_state in ('scheduled','appeal_pending') order by created_at desc limit 1",[c.pageId])
 ]);
 return NextResponse.json({ownerSubject:c.owner,eligibleMembers:members.rows,pendingTransfer:transfer.rows[0]||null},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:NextRequest,ctx:Ctx){
 const c=await load(request,ctx);if("error" in c)return c.error;
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const action=body?.action,reason=typeof body?.reason==="string"?body.reason.trim():"";
 if(!["appeal","schedule","approve_appeal","cancel"].includes(String(action)))return fail("Ownership action is invalid.",400);
 if(reason.length<10||reason.length>2000)return fail("Provide a reason of 10–2,000 characters.",400);
 const client=await c.pool.connect();
 try{
  await client.query("begin");
  const page=await client.query("select owner_subject from connect.pages where id=$1::uuid for update",[c.pageId]);
  const current=page.rows[0].owner_subject as string|null;
  if(action==="appeal"&&!c.isOwner){await client.query("rollback");return fail("Only the current Page owner can appeal.",403);}
  if(action!=="appeal"&&!c.actor.isSuperAdmin){await client.query("rollback");return fail("Superadmin access is required.",403);}
  if(action==="cancel"){
   const r=await client.query("update connect.page_ownership_transfers set request_state='cancelled',updated_at=now() where page_id=$1::uuid and request_state in ('scheduled','appeal_pending') returning id",[c.pageId]);
   if(!r.rowCount){await client.query("rollback");return fail("There is no pending transfer to cancel.",404);}
  }else if(action==="approve_appeal"){
   const r=await client.query("update connect.page_ownership_transfers set request_state='scheduled',transfer_after=now(),updated_at=now() where page_id=$1::uuid and request_state='appeal_pending' returning id",[c.pageId]);
   if(!r.rowCount){await client.query("rollback");return fail("There is no pending appeal to approve.",404);}
  }else{
   const proposed=typeof body?.successorSubject==="string"?body.successorSubject.trim():null;
   if(proposed){
    const eligible=await client.query("select 1 from connect.page_roles where page_id=$1::uuid and central_subject=$2 and revoked_at is null and role<>'owner'",[c.pageId,proposed]);
    if(!eligible.rowCount){await client.query("rollback");return fail("The nominee must already have an active Page role.",409);}
   }
   await client.query("insert into connect.page_ownership_transfers(page_id,previous_owner_subject,proposed_owner_subject,transfer_after,request_state,requested_by_subject,reason) values($1::uuid,$2,$3,now()+interval '1 month',$4,$5,$6) on conflict(page_id) where request_state in ('scheduled','appeal_pending') do update set previous_owner_subject=excluded.previous_owner_subject,proposed_owner_subject=excluded.proposed_owner_subject,transfer_after=excluded.transfer_after,request_state=excluded.request_state,requested_by_subject=excluded.requested_by_subject,reason=excluded.reason,updated_at=now()",[c.pageId,current,proposed,action==="appeal"?"appeal_pending":"scheduled",c.actor.centralSubject,reason]);
  }
  await client.query("insert into connect.resource_governance_audit(resource_type,resource_id,actor_subject,target_subject,action,reason,details) values('page',$1::uuid,$2,$3,$4,$5,$6::jsonb)",[c.pageId,c.actor.centralSubject,typeof body?.successorSubject==="string"?body.successorSubject:null,"ownership_"+String(action),reason,JSON.stringify({action})]);
  await client.query("commit");return NextResponse.json({saved:true,action,transferAfter:action==="approve_appeal"?"immediately":"one_month"});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Page succession request could not be saved.",503);}finally{client.release();}
}
