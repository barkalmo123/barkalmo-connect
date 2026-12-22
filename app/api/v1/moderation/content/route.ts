import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const actor=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
export async function GET(request:NextRequest){
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 if(!hasConnectCapability(user,"connect:content:moderate"))return fail("Content moderation authority is required.",403);
 try{
  const [stories,events,businesses]=await Promise.all([
   getConnectPool().query(`select s.id,s.owner_subject as "ownerSubject",p.handle,p.display_name as "displayName",s.media_id as "mediaId",s.caption,s.visibility,s.created_at as "createdAt"
    from connect.stories s join connect.profiles p on p.central_subject=s.owner_subject where s.moderation_state='pending' order by s.created_at limit 100`),
   getConnectPool().query(`select e.id,e.owner_subject as "ownerSubject",p.handle,p.display_name as "displayName",e.title,e.description,e.event_type as "eventType",e.starts_at as "startsAt",e.created_at as "createdAt"
    from connect.events e join connect.profiles p on p.central_subject=e.owner_subject where e.moderation_state='pending' order by e.created_at limit 100`),
   user.isSuperAdmin?getConnectPool().query(`select b.id,b.owner_subject as "ownerSubject",p.handle,p.display_name as "displayName",b.slug,b.business_name as "businessName",b.category,b.created_at as "createdAt"
    from connect.business_profiles b join connect.profiles p on p.central_subject=b.owner_subject where b.verification_state='pending' order by b.created_at limit 100`):Promise.resolve({rows:[]})
  ]);
  return NextResponse.json({stories:stories.rows,events:events.rows,businesses:businesses.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Content review queue is unavailable.",503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Review actions must originate from Connect.",403);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const type=typeof body?.targetType==="string"?body.targetType:"";
 const id=typeof body?.targetId==="string"?body.targetId:"";
 const decision=typeof body?.decision==="string"?body.decision:"";
 const reason=typeof body?.reason==="string"?body.reason.trim():"";
 if(!["story","event","business"].includes(type)||! /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||reason.length<10||reason.length>1000||Object.keys(body||{}).some(k=>!["targetType","targetId","decision","reason"].includes(k)))return fail("Review target, decision and a 10–1,000 character reason are required.",400);
 if(type==="business"){if(!user.isSuperAdmin)return fail("Business verification is reserved for Central Superadmin.",403);if(!["verified","rejected","suspended"].includes(decision))return fail("Business decision is invalid.",400);}
 else {if(!hasConnectCapability(user,"connect:content:moderate"))return fail("Content moderation authority is required.",403);if(!["approved","rejected"].includes(decision))return fail("Content decision is invalid.",400);}
 const table=type==="story"?"stories":type==="event"?"events":"business_profiles";
 const stateColumn=type==="business"?"verification_state":"moderation_state";
 const pending="pending";
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const current=await client.query("select id,"+stateColumn+" as state from connect."+table+" where id=$1::uuid for update",[id]);
  if(!current.rowCount){await client.query("rollback");return fail("Review target was not found.",404);}
  const previous=String(current.rows[0].state);if(previous!==pending){await client.query("rollback");return fail("This item is no longer awaiting review.",409);}
  const nextState=type==="business"?decision:(decision==="approved"?"approved":"removed");
  const updateSql=type==="story"?"update connect.stories set moderation_state=$2 where id=$1::uuid returning id,moderation_state as state":"update connect."+table+" set "+stateColumn+"=$2,updated_at=now() where id=$1::uuid returning id,"+stateColumn+" as state";
  const updated=await client.query(updateSql,[id,nextState]);
  await client.query("insert into connect.content_review_audit(reviewer_subject,target_type,target_id,decision,previous_state,new_state,reason) values($1,$2,$3::uuid,$4,$5,$6,$7)",[user.centralSubject,type,id,decision,previous,nextState,reason]);
  await client.query("commit");
  return NextResponse.json({target:updated.rows[0],audited:true},{headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>{});return fail("Review decision could not be saved.",503);}
 finally{client.release();}
}
