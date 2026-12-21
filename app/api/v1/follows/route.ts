import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const same=(r:NextRequest)=>r.headers.get("origin")===r.nextUrl.origin&&(!r.headers.get("sec-fetch-site")||["same-origin","none"].includes(r.headers.get("sec-fetch-site")!));
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 try{const r=await getConnectPool().query(`select f.followed_subject as "subject",
 case when coalesce(ps.anonymous_mode,false) then 'anonymous' else p.handle end as handle,
 case when coalesce(ps.anonymous_mode,false) then coalesce(ps.anonymous_display_name,'Anonymous member') else p.display_name end as "displayName",
 coalesce(ps.anonymous_mode,false) as anonymous,f.state,f.created_at as "createdAt"
 from connect.follows f join connect.profiles p on p.central_subject=f.followed_subject
 left join connect.profile_settings ps on ps.central_subject=p.central_subject
 where f.follower_subject=$1 order by f.created_at desc limit 200`,[user.centralSubject]);return NextResponse.json({following:r.rows},{headers:{"Cache-Control":"no-store"}});}
 catch{return fail("Follow relationships are unavailable.",503);}
}
export async function POST(request:NextRequest){
 if(!same(request))return fail("Follow changes must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;const target=typeof body?.subject==="string"?body.subject:"";
 if(!target||target.length>255||target===user.centralSubject)return fail("Choose a valid account.",400);
 try{
  const r=await getConnectPool().query(`insert into connect.follows(follower_subject,followed_subject,state)
   select $1,p.central_subject,case when p.visibility='private' then 'pending' else 'accepted' end from connect.profiles p
   left join connect.profile_settings s on s.central_subject=p.central_subject
   where p.central_subject=$2 and coalesce(s.discoverable,true)=true
   and not exists(select 1 from connect.blocks b where (b.blocker_subject=$1 and b.blocked_subject=$2) or (b.blocker_subject=$2 and b.blocked_subject=$1))
   on conflict(follower_subject,followed_subject) do update set state=case when connect.follows.state='rejected' then excluded.state else connect.follows.state end,updated_at=now()
   returning state`,[user.centralSubject,target]);
  if(!r.rowCount)return fail("Account is unavailable or cannot be followed.",404);
  return NextResponse.json({state:r.rows[0].state},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Follow request could not be saved.",503);}
}
export async function PATCH(request:NextRequest){
 if(!same(request))return fail("Follow request updates must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const subject=typeof body?.subject==="string"?body.subject:"",state=body?.state;
 if(!subject||subject.length>255||(state!=="accepted"&&state!=="rejected"))return fail("A valid pending follower and decision are required.",400);
 try{
  const r=await getConnectPool().query("update connect.follows set state=$3,updated_at=now() where follower_subject=$1 and followed_subject=$2 and state='pending' returning state",[subject,user.centralSubject,state]);
  if(!r.rowCount)return fail("Pending follow request was not found.",404);
  return NextResponse.json({state:r.rows[0].state},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Follow request could not be updated.",503);}
}
export async function DELETE(request:NextRequest){
 if(!same(request))return fail("Follow changes must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const target=request.nextUrl.searchParams.get("subject")??"";if(!target||target.length>255)return fail("Account identifier is invalid.",400);
 try{await getConnectPool().query("delete from connect.follows where follower_subject=$1 and followed_subject=$2",[user.centralSubject,target]);return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});}
 catch{return fail("Follow relationship could not be removed.",503);}
}
