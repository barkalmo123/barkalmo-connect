import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Kind="page"|"group";type Context={params:Promise<{resourceType:string;resourceId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
async function access(request:NextRequest,ctx:Context){
 if(request.method!=="GET"&&request.headers.get("origin")!==request.nextUrl.origin)return {error:fail("Requests must come from Connect.",403)} as const;
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!actor)return {error:fail("Sign in with Barkalmo Account first.",401)} as const;
 const p=await ctx.params;const kind=p.resourceType as Kind;if(!["page","group"].includes(kind)||!UUID.test(p.resourceId))return {error:fail("Page or Group was not found.",404)} as const;
 if(kind!=="page")return {error:fail("Group content moderation is not available until Group posts are enabled.",409)} as const;
 const pool=getConnectPool();const row=await pool.query("select owner_subject from connect.pages where id=$1::uuid",[p.resourceId]);if(!row.rowCount)return {error:fail("Page was not found.",404)} as const;
 const owner=row.rows[0].owner_subject===actor.centralSubject;
 const grant=await pool.query("select 1 from connect.resource_admin_grants where resource_type='page' and resource_id=$1::uuid and central_subject=$2 and revoked_at is null and (expires_at is null or expires_at>now()) and coalesce((permissions->>'moderate_content')::boolean,false)",[p.resourceId,actor.centralSubject]);
 if(!owner&&!hasConnectCapability(actor,"connect:content:moderate")&&!grant.rowCount)return {error:fail("The Page owner has not granted content-moderation permission.",403)} as const;
 return {pool,id:p.resourceId,actor} as const;
}
export async function GET(request:NextRequest,ctx:Context){
 const c=await access(request,ctx);if("error" in c)return c.error;
 const result=await c.pool.query("select id,author_subject as \"authorSubject\",content_kind as kind,body,status,created_at as \"createdAt\" from connect.page_content where page_id=$1::uuid and status='pending_review' order by created_at asc limit 100",[c.id]);
 return NextResponse.json({pending:result.rows},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:NextRequest,ctx:Context){
 const c=await access(request,ctx);if("error" in c)return c.error;
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const contentId=typeof body?.contentId==="string"?body.contentId:"";const decision=body?.decision;const reason=typeof body?.reason==="string"?body.reason.trim():"";
 if(!UUID.test(contentId)||!["approve","reject"].includes(String(decision))||reason.length<10||reason.length>1000)return fail("Provide content, an approve/reject decision and a 10–1,000 character reason.",400);
 const client=await c.pool.connect();
 try{
  await client.query("begin");
  const current=await client.query("select id,status from connect.page_content where id=$1::uuid and page_id=$2::uuid for update",[contentId,c.id]);
  if(!current.rowCount){await client.query("rollback");return fail("Page content was not found.",404);}
  if(current.rows[0].status!=="pending_review"){await client.query("rollback");return fail("This item is no longer awaiting review.",409);}
  const next=decision==="approve"?"published":"rejected";
  await client.query("update connect.page_content set status=$3,published_at=case when $3='published' then now() else null end,updated_at=now() where id=$1::uuid and page_id=$2::uuid",[contentId,c.id,next]);
  await client.query("insert into connect.page_audit_events(id,page_id,actor_subject,action,target_id,details) values(gen_random_uuid(),$1::uuid,$2,$3,$4::uuid,$5::jsonb)",[c.id,c.actor.centralSubject,"page.content."+next,contentId,JSON.stringify({reason})]);
  await client.query("insert into connect.resource_governance_audit(resource_type,resource_id,actor_subject,target_subject,action,reason,details) select 'page',$1::uuid,$2,author_subject,$3,$4,$5::jsonb from connect.page_content where id=$6::uuid",[c.id,c.actor.centralSubject,"content_"+next,reason,JSON.stringify({contentId}),contentId]);
  await client.query("commit");return NextResponse.json({updated:true,status:next},{headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Content review could not be saved.",503);}finally{client.release();}
}
