import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const actor=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
export async function GET(request:NextRequest){
 const user=actor(request);
 try{const result=await getConnectPool().query(
  `select t.id,t.slug,t.display_name as "displayName",t.description,
    count(distinct pt.post_id)::int as "recentPostCount",
    coalesce(pi.preference_weight,0) as "preferenceWeight",
    (pi.profile_subject is not null) as "selected"
   from connect.topics t
   left join connect.post_topics pt on pt.topic_id=t.id and pt.created_at>now()-interval '30 days'
   left join connect.profile_interests pi on pi.topic_id=t.id and pi.profile_subject=$1
   where t.status='active'
   group by t.id,pi.preference_weight,pi.profile_subject
   order by (pi.profile_subject is not null) desc,count(distinct pt.post_id) desc,t.display_name limit 200`,
  [user?.centralSubject??null]);
  return NextResponse.json({topics:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Topics are unavailable.",503);}
}
export async function PUT(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Topic preferences must originate from Connect.",403);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const b=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const ids=b?.topicIds;
 const weight=typeof b?.weight==="number"?b.weight:0.75;
 if(!Array.isArray(ids)||ids.length>50||ids.some(x=>typeof x!=="string"||!/^[0-9a-f-]{36}$/i.test(x))||new Set(ids).size!==ids.length||Object.keys(b||{}).some(k=>!["topicIds","weight"].includes(k))||weight<0||weight>1)return fail("Choose up to 50 unique topics and a preference weight between 0 and 1.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  if(ids.length){const valid=await client.query("select count(*)::int as n from connect.topics where id=any($1::uuid[]) and status='active'",[ids]);if(Number(valid.rows[0].n)!==ids.length){await client.query("rollback");return fail("One or more topics are unavailable.",400);}}
  await client.query("delete from connect.profile_interests where profile_subject=$1 and source='user'",[user.centralSubject]);
  if(ids.length)await client.query(
   "insert into connect.profile_interests(profile_subject,topic_id,preference_weight,source) select $1,x,$3,'user' from unnest($2::uuid[]) x",
   [user.centralSubject,ids,weight]);
  await client.query("commit");
  return NextResponse.json({selectedTopicIds:ids,notice:"Your discovery interests have been updated."},{headers:{"Cache-Control":"no-store"}});
 }catch{await client.query("rollback").catch(()=>{});return fail("Topic preferences could not be saved.",503);}
 finally{client.release();}
}
