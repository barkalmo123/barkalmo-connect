import {NextRequest,NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(req.headers.get("origin")!==req.nextUrl.origin)return fail("Federation publishing must originate from Connect.",403);
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const b=await req.json().catch(()=>null) as Record<string,unknown>|null,postId=typeof b?.postId==="string"?b.postId:"";
 if(!/^[0-9a-f-]{36}$/i.test(postId)||Object.keys(b||{}).some(k=>k!=="postId"))return fail("Public post ID is invalid.",400);
 try{
  const r=await getConnectPool().query(`select p.id,p.body,p.created_at,a.handle from connect.posts p join connect.profiles a on a.central_subject=p.author_subject
   where p.id=$1::uuid and p.author_subject=$2 and p.visibility='public' and p.moderation_state='approved' and a.visibility='public'`,[postId,user.centralSubject]);
  if(!r.rowCount)return fail("Only your approved public posts can be federated.",404);
  const p=r.rows[0],actor=new URL("/ap/actors/"+p.handle,req.nextUrl.origin).toString(),activityId=actor+"/activities/"+randomUUID(),objectId=actor+"/statuses/"+p.id;
  const payload={"@context":"https://www.w3.org/ns/activitystreams",id:activityId,type:"Create",actor, published:new Date(p.created_at).toISOString(),to:["https://www.w3.org/ns/activitystreams#Public"],object:{id:objectId,type:"Note",attributedTo:actor,content:String(p.body||"").replace(/</g,"&lt;").replace(/>/g,"&gt;"),published:new Date(p.created_at).toISOString(),to:["https://www.w3.org/ns/activitystreams#Public"]}};
  await getConnectPool().query("insert into connect.federation_outbox(activity_id,actor_subject,activity_type,payload) values($1,$2,'Create',$3::jsonb)",[activityId,user.centralSubject,JSON.stringify(payload)]);
  return NextResponse.json({queued:true,activityId,notice:"Public post queued for delivery to trusted federated servers."},{status:202});
 }catch{return fail("Federated post could not be queued.",503);}
}
