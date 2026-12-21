import { NextRequest,NextResponse } from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function fail(message:string,status:number){return NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});}
function user(request:NextRequest){return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);}
function sameOrigin(request:NextRequest){return request.headers.get("origin")===request.nextUrl.origin&&(!request.headers.get("sec-fetch-site")||["same-origin","none"].includes(request.headers.get("sec-fetch-site")!));}
export async function GET(request:NextRequest){
 const account=user(request);if(!account)return fail("Sign in first.",401);
 try{
  const result=await getConnectPool().query("select coalesce(ps.discoverable,true) as discoverable,coalesce(ps.allow_mentions,'everyone') as allow_mentions,coalesce(ps.allow_message_requests,true) as allow_message_requests,coalesce(ps.show_activity_status,true) as show_activity_status,coalesce(ps.presence_visibility,'everyone') as presence_visibility,coalesce(ps.anonymous_mode,false) as anonymous_mode,coalesce(ps.anonymous_display_name,'Anonymous member') as anonymous_display_name,ps.updated_at from connect.profiles p left join connect.profile_settings ps on ps.central_subject=p.central_subject where p.central_subject=$1",[account.centralSubject]);
  return NextResponse.json({settings:result.rows[0]??null},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Privacy settings are unavailable.",503);}
}
export async function PATCH(request:NextRequest){
 if(!sameOrigin(request))return fail("Cross-origin settings updates are blocked.",403);
 const account=user(request);if(!account)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body||Array.isArray(body))return fail("A valid JSON object is required.",400);
 const allowed=["discoverable","allowMentions","allowMessageRequests","showActivityStatus","presenceVisibility","anonymousMode","anonymousDisplayName"];
 if(!Object.keys(body).length||Object.keys(body).some(k=>!allowed.includes(k)))return fail("Unsupported privacy setting.",400);
 const current=await getConnectPool().query("select central_subject from connect.profiles where central_subject=$1",[account.centralSubject]);
 if(!current.rowCount)return fail("Your Connect profile has not been provisioned.",404);
 const columns:Record<string,string>={discoverable:"discoverable",allowMentions:"allow_mentions",allowMessageRequests:"allow_message_requests",showActivityStatus:"show_activity_status",presenceVisibility:"presence_visibility",anonymousMode:"anonymous_mode",anonymousDisplayName:"anonymous_display_name"};
 const values:unknown[]=[];const sets:string[]=[];
 for(const [key,value] of Object.entries(body)){
  const column=columns[key];
  if(["discoverable","allowMessageRequests","showActivityStatus","anonymousMode"].includes(key)&&typeof value!=="boolean")return fail("Invalid boolean setting: "+key,400);
  if(key==="allowMentions"&&!["everyone","following","none"].includes(String(value)))return fail("Invalid mention setting.",400);
  if(key==="presenceVisibility"&&!["everyone","following","nobody"].includes(String(value)))return fail("Invalid presence visibility.",400);
  if(key==="anonymousDisplayName"&&(typeof value!=="string"||value.trim().length<3||value.trim().length>40))return fail("Anonymous display name must contain 3 to 40 characters.",400);
  values.push(typeof value==="string"?value.trim():value);sets.push(column+"=$"+values.length);
 }
 values.push(account.centralSubject);
 try{
  const result=await getConnectPool().query("insert into connect.profile_settings(central_subject) values($"+values.length+") on conflict(central_subject) do update set "+sets.join(",")+",updated_at=now() returning discoverable,allow_mentions,allow_message_requests,show_activity_status,presence_visibility,anonymous_mode,anonymous_display_name,updated_at",values);
  return NextResponse.json({settings:result.rows[0]},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Privacy settings could not be saved. Existing settings were preserved.",503);}
}
