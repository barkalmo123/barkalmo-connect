import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Kind="page"|"group";type Ctx={params:Promise<{resourceType:string;resourceId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowed=new Set(["manage_settings","publish_content","moderate_content","manage_members","view_insights"]);
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
async function context(request:NextRequest,ctx:Ctx){
 if(request.method!=="GET"&&request.headers.get("origin")!==request.nextUrl.origin)return {error:fail("Requests must come from Barkalmo Connect.",403)} as const;
 const actor=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!actor)return {error:fail("Sign in with Barkalmo Account first.",401)} as const;
 const p=await ctx.params;const kind=p.resourceType as Kind;
 if(!["page","group"].includes(kind)||!UUID.test(p.resourceId))return {error:fail("Page or Group was not found.",404)} as const;
 const pool=getConnectPool();
 const q=kind==="page"?"select id,owner_subject as owner,settings from connect.pages where id=$1::uuid":"select id,creator_subject as owner,settings from connect.groups where id=$1::uuid";
 const result=await pool.query(q,[p.resourceId]);
 if(!result.rowCount)return {error:fail("Page or Group was not found.",404)} as const;
 const row=result.rows[0];const isOwner=row.owner===actor.centralSubject;
 const grants=await pool.query("select permissions from connect.resource_admin_grants where resource_type=$1 and resource_id=$2::uuid and central_subject=$3 and revoked_at is null and (expires_at is null or expires_at>now())",[kind,p.resourceId,actor.centralSubject]);
 const permissions=(grants.rows[0]?.permissions||{}) as Record<string,boolean>;
 return {actor,kind,id:p.resourceId,row,isOwner,permissions,pool} as const;
}
export async function GET(request:NextRequest,ctx:Ctx){
 const c=await context(request,ctx);if("error" in c)return c.error;
 if(!c.isOwner&&!Object.values(c.permissions).some(Boolean)&&!c.actor.isSuperAdmin&&!hasConnectCapability(c.actor,"connect:workspace:manage")&&!hasConnectCapability(c.actor,c.kind==="page"?"connect:pages:manage":"connect:communities:manage"))return fail("Only the owner or a specifically authorized administrator can view governance settings.",403);
 const grants=await c.pool.query("select id,central_subject,permissions,granted_at,expires_at from connect.resource_admin_grants where resource_type=$1 and resource_id=$2::uuid and revoked_at is null order by granted_at",[c.kind,c.id]);
 return NextResponse.json({resourceType:c.kind,resourceId:c.id,isSoleOwner:c.isOwner,settings:c.row.settings||{},permissions:c.permissions,grants:c.isOwner||c.actor.isSuperAdmin||hasConnectCapability(c.actor,"connect:authorities:manage")?grants.rows:[]},{headers:{"Cache-Control":"no-store"}});
}
export async function PATCH(request:NextRequest,ctx:Ctx){
 const c=await context(request,ctx);if("error" in c)return c.error;
 if(!c.isOwner&&!c.actor.isSuperAdmin&&!hasConnectCapability(c.actor,"connect:workspace:manage")&&!hasConnectCapability(c.actor,c.kind==="page"?"connect:pages:manage":"connect:communities:manage")&&!c.permissions.manage_settings)return fail("The owner has not granted settings-management permission.",403);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const settings=body?.settings;if(!settings||typeof settings!=="object"||Array.isArray(settings)||JSON.stringify(settings).length>12000)return fail("Settings must be a JSON object under 12 KB.",400);
 const permitted=new Set(["description","category","visibility","joinApproval","postApproval","memberVisibility","contentDefaults","blockedTerms","slowModeSeconds","postingRateLimit","allowMemberInvites","allowExternalSharing","allowSearchIndexing","contactButtons","location","website","branding","notificationDefaults","contentRetentionDays","ageGate","regionalAvailability","linkedDestinations","analyticsEnabled"]);
 const values=settings as Record<string,unknown>;
 if(Object.keys(values).some(k=>!permitted.has(k)))return fail("One or more settings are not supported.",400);
 for(const key of ["joinApproval","postApproval","allowMemberInvites","allowExternalSharing","allowSearchIndexing","analyticsEnabled"]){if(key in values&&typeof values[key]!=="boolean")return fail("Boolean settings must use true or false.",400);}
 for(const key of ["slowModeSeconds","contentRetentionDays"]){if(key in values&&(!Number.isInteger(values[key])||Number(values[key])<0||Number(values[key])>(key==="slowModeSeconds"?86400:3650)))return fail("A numeric setting is outside its supported range.",400);}
 for(const key of ["description","category","website","location"]){if(key in values&&typeof values[key]!=="string")return fail("Text settings must be strings.",400);}
 if("description" in values&&String(values.description).length>2000)return fail("Description cannot exceed 2,000 characters.",400);
 if("visibility" in values&&!((c.kind==="page"&&["public","private","unlisted"].includes(String(values.visibility)))||(c.kind==="group"&&["public","private"].includes(String(values.visibility)))))return fail("Visibility is not supported for this resource type.",400);
 if(!c.isOwner&&!c.actor.isSuperAdmin&&Object.keys(settings as object).some(k=>["visibility","memberVisibility","allowExternalSharing","allowSearchIndexing","branding","linkedDestinations"].includes(k)))return fail("This administrator does not have permission to change governance-level settings.",403);
 const table=c.kind==="page"?"pages":"groups";
 await c.pool.query(`update connect.${table} set settings=$2::jsonb,updated_at=now() where id=$1::uuid`,[c.id,JSON.stringify(settings)]);
 await c.pool.query("insert into connect.resource_governance_audit(resource_type,resource_id,actor_subject,action,reason,details) values($1,$2::uuid,$3,'settings_updated','Owner or delegated administrator updated settings',$4::jsonb)",[c.kind,c.id,c.actor.centralSubject,JSON.stringify({keys:Object.keys(settings as object)})]);
 return NextResponse.json({saved:true},{headers:{"Cache-Control":"no-store"}});
}
export async function POST(request:NextRequest,ctx:Ctx){
 const c=await context(request,ctx);if("error" in c)return c.error;
 if(!c.isOwner&&!c.actor.isSuperAdmin&&!hasConnectCapability(c.actor,"connect:authorities:manage"))return fail("Only the sole owner or an authorized Connect authority administrator can grant or revoke administrator permissions.",403);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const action=body?.action,subject=typeof body?.centralSubject==="string"?body.centralSubject.trim():"",reason=typeof body?.reason==="string"?body.reason.trim():"";
 if(!["grant","revoke"].includes(String(action))||!subject||subject===c.actor.centralSubject||reason.length<10||reason.length>1000)return fail("Provide an account, action, and a reason of 10–1,000 characters.",400);
 const profile=await c.pool.query("select 1 from connect.profiles where central_subject=$1",[subject]);
 if(!profile.rowCount)return fail("The selected Barkalmo account does not exist.",404);
 if(body?.expiresAt!==undefined&&body.expiresAt!==null){const expiry=Date.parse(String(body.expiresAt));if(!Number.isFinite(expiry)||expiry<=Date.now()||expiry>Date.now()+366*24*60*60*1000)return fail("Access expiry must be within the next 366 days.",400);}
 if(c.kind==="group"){
  const member=await c.pool.query("select 1 from connect.group_memberships where group_id=$1::uuid and member_subject=$2 and membership_state='active'",[c.id,subject]);
  if(!member.rowCount)return fail("Group administrators must first be active Group members.",409);
 }
 if(action==="revoke"){
  const result=await c.pool.query("update connect.resource_admin_grants set revoked_at=now() where resource_type=$1 and resource_id=$2::uuid and central_subject=$3 and revoked_at is null returning id",[c.kind,c.id,subject]);
  if(!result.rowCount)return fail("No active delegated access exists for this account.",404);
 }else{
  const raw=body?.permissions;if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail("Choose at least one explicit permission.",400);
  const entries=Object.entries(raw as Record<string,unknown>);
  if(!entries.length||entries.some(([key,value])=>!allowed.has(key)||typeof value!=="boolean")||entries.every(([,v])=>v!==true))return fail("Permissions contain unsupported capabilities or no enabled capability.",400);
  if((c.kind==="group"&&entries.some(([key,value])=>value===true&&["publish_content","moderate_content"].includes(key)))||
     (c.kind==="page"&&entries.some(([key,value])=>value===true&&key==="manage_members")))return fail("That capability is not available for this resource type yet.",400);
  await c.pool.query("insert into connect.resource_admin_grants(resource_type,resource_id,central_subject,permissions,granted_by_subject,expires_at) values($1,$2::uuid,$3,$4::jsonb,$5,$6) on conflict(resource_type,resource_id,central_subject) where revoked_at is null do update set permissions=excluded.permissions,granted_by_subject=excluded.granted_by_subject,granted_at=now(),expires_at=excluded.expires_at",[c.kind,c.id,subject,JSON.stringify(raw),c.actor.centralSubject,typeof body?.expiresAt==="string"?body.expiresAt:null]);
 }
 await c.pool.query("insert into connect.resource_governance_audit(resource_type,resource_id,actor_subject,target_subject,action,reason,details) values($1,$2::uuid,$3,$4,$5,$6,$7::jsonb)",[c.kind,c.id,c.actor.centralSubject,subject,action==="grant"?"admin_granted":"admin_revoked",reason,JSON.stringify(action==="grant"?{permissions:body?.permissions,expiresAt:body?.expiresAt||null}:{})]);
 return NextResponse.json({saved:true,action},{headers:{"Cache-Control":"no-store"}});
}
