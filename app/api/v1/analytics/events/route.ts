import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const allowed=new Set(["feed_impression","post_open","reaction","comment","share","follow","profile_open","story_view","video_view","event_rsvp","message_sent","live_room_join"]);
export async function POST(req:NextRequest){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(req.headers.get("origin")!==req.nextUrl.origin)return fail("Analytics events must originate from Connect.",403);
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const b=await req.json().catch(()=>null) as Record<string,unknown>|null;
 const eventName=typeof b?.eventName==="string"?b.eventName:"",targetType=typeof b?.targetType==="string"?b.targetType:null,targetId=typeof b?.targetId==="string"?b.targetId:null,eventData=b?.eventData&&typeof b.eventData==="object"&&!Array.isArray(b.eventData)?b.eventData:{};
 if(!allowed.has(eventName)||targetType!==null&&!["post","profile","story","video","event","live_room","community","page","creator","business"].includes(targetType)||targetId&&targetId.length>255||JSON.stringify(eventData).length>1500||Object.keys(b||{}).some(k=>!["eventName","targetType","targetId","eventData"].includes(k)))return fail("Analytics event is invalid.",400);
 try{
  await getConnectPool().query("insert into connect.analytics_events(actor_subject,event_name,target_type,target_id,event_data) values($1,$2,$3,$4,$5::jsonb)",[user.centralSubject,eventName,targetType,targetId,JSON.stringify(eventData)]);
  return new NextResponse(null,{status:202,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Analytics event could not be recorded.",503);}
}
