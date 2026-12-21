import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
function admin(request:NextRequest){const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);return hasConnectCapability(user,"connect:accounts:manage")?user:null;}
function sameOrigin(request:NextRequest){return request.headers.get("origin")===request.nextUrl.origin&&(!request.headers.get("sec-fetch-site")||["same-origin","none"].includes(request.headers.get("sec-fetch-site")!));}
export async function GET(request:NextRequest){
 const actor=admin(request);if(!actor)return fail("Connect account-management authority is required.",401);
 const q=(request.nextUrl.searchParams.get("q")||"").trim().slice(0,80);
 const limit=Number(request.nextUrl.searchParams.get("limit")||"50");if(!Number.isInteger(limit)||limit<1||limit>100)return fail("Limit must be between 1 and 100.",400);
 try{
  const r=await getConnectPool().query(`select central_subject as "centralSubject",handle,display_name as "displayName",visibility
   from connect.profiles where ($1='' or handle ilike '%'||$1||'%' or display_name ilike '%'||$1||'%')
   order by display_name asc limit $2`,[q,limit]);
  return NextResponse.json({accounts:r.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Account directory is unavailable.",503);}
}
export async function PATCH(request:NextRequest){
 if(!sameOrigin(request))return fail("Account changes must come from Connect.",403);
 const actor=admin(request);if(!actor)return fail("Superadmin access is required.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body||typeof body.centralSubject!=="string"||body.centralSubject.length<1||body.centralSubject.length>256||typeof body.reason!=="string"||body.reason.trim().length<10||body.reason.trim().length>2000)return fail("Target account and a 10–2,000 character reason are required.",400);
 const updates:Record<string,unknown>={};
 if(body.displayName!==undefined){if(typeof body.displayName!=="string"||body.displayName.trim().length<1||body.displayName.trim().length>100)return fail("Display name must be 1–100 characters.",400);updates.display_name=body.displayName.trim();}
 if(body.visibility!==undefined){if(body.visibility!=="public"&&body.visibility!=="private")return fail("Visibility must be public or private.",400);updates.visibility=body.visibility;}
 if(!Object.keys(updates).length)return fail("Provide a supported profile correction.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const before=await client.query("select central_subject,display_name,visibility from connect.profiles where central_subject=$1 for update",[body.centralSubject]);
  if(!before.rowCount){await client.query("rollback");return fail("Connect profile was not found.",404);}
  const old=before.rows[0],displayName=updates.display_name??old.display_name,visibility=updates.visibility??old.visibility;
  const after=await client.query(`update connect.profiles set display_name=$2,visibility=$3 where central_subject=$1
   returning central_subject as "centralSubject",handle,display_name as "displayName",visibility`,[body.centralSubject,displayName,visibility]);
  await client.query(`insert into connect.superadmin_profile_audit(actor_subject,target_subject,action,before_values,after_values,reason)
   values($1,$2,'profile_correction',$3::jsonb,$4::jsonb,$5)`,[actor.centralSubject,body.centralSubject,JSON.stringify({displayName:old.display_name,visibility:old.visibility}),JSON.stringify({displayName,visibility}),body.reason.trim()]);
  await client.query("commit");
  return NextResponse.json({account:after.rows[0],audited:true},{headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Profile correction failed; no changes were saved.",503);}finally{client.release();}
}
