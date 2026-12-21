import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const categories=["social","messages","communities","security"] as const;
const channels=["in_app","email","push"] as const;
const frequency=["immediate","daily_digest","off"] as const;
function user(request:NextRequest){return openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);}
function sameOrigin(request:NextRequest){return request.headers.get("origin")===request.nextUrl.origin&&(!request.headers.get("sec-fetch-site")||["same-origin","none"].includes(request.headers.get("sec-fetch-site")!));}
export async function GET(request:NextRequest){
 const actor=user(request);if(!actor)return fail("Sign in first.",401);
 try{
  const result=await getConnectPool().query(`select channel,category,frequency,updated_at as "updatedAt"
   from connect.notification_preferences where central_subject=$1 order by category,channel`,[actor.centralSubject]);
  return NextResponse.json({preferences:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Notification preferences are unavailable.",503);}
}
export async function PATCH(request:NextRequest){
 if(!sameOrigin(request))return fail("Notification settings must be changed from Connect.",403);
 const actor=user(request);if(!actor)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body||!Array.isArray(body.preferences)||body.preferences.length<1||body.preferences.length>12)return fail("Provide 1–12 notification preferences.",400);
 const normalized:Array<{channel:string;category:string;frequency:string}>=[];
 for(const item of body.preferences){
  if(!item||typeof item!=="object")return fail("Each notification preference must be an object.",400);
  const p=item as Record<string,unknown>;
  if(!channels.includes(p.channel as typeof channels[number])||!categories.includes(p.category as typeof categories[number])||!frequency.includes(p.frequency as typeof frequency[number]))return fail("A notification channel, category or frequency is invalid.",400);
  if(p.channel==="in_app"&&p.frequency==="off")return fail("In-app security and account notifications cannot be disabled here.",400);
  normalized.push({channel:String(p.channel),category:String(p.category),frequency:String(p.frequency)});
 }
 if(new Set(normalized.map(p=>p.channel+":"+p.category)).size!==normalized.length)return fail("Duplicate notification preferences are not allowed.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  for(const p of normalized)await client.query(`insert into connect.notification_preferences(central_subject,channel,category,frequency)
   values($1,$2,$3,$4) on conflict(central_subject,channel,category) do update set frequency=excluded.frequency,updated_at=now()`,[actor.centralSubject,p.channel,p.category,p.frequency]);
  const result=await client.query(`select channel,category,frequency,updated_at as "updatedAt" from connect.notification_preferences where central_subject=$1 order by category,channel`,[actor.centralSubject]);
  await client.query("commit");
  return NextResponse.json({preferences:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Notification preferences could not be saved.",503);}finally{client.release();}
}
