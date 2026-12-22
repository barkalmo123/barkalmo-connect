import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Recommendation feedback must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const targetType=typeof body?.targetType==="string"?body.targetType:"";
 const targetId=typeof body?.targetId==="string"?body.targetId.trim():"";
 const feedback=typeof body?.feedback==="string"?body.feedback:"";
 if(!["post","profile","community","page","topic","video","event"].includes(targetType)||!targetId||targetId.length>255||!["interested","not_interested","hide","report"].includes(feedback)||Object.keys(body||{}).some(k=>!["targetType","targetId","feedback"].includes(k)))return fail("Recommendation target or feedback is invalid.",400);
 if(targetType==="post"&&!UUID.test(targetId))return fail("Post ID is invalid.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.recommendation_feedback(profile_subject,target_type,target_id,feedback)
    select $1,$2,$3,$4
    where $2<>'post' or exists(select 1 from connect.posts p where p.id=$3::uuid
      and (p.author_subject=$1 or (p.moderation_state='approved' and p.visibility='public')))
    on conflict(profile_subject,target_type,target_id) do update set feedback=excluded.feedback,created_at=now()
    returning target_type as "targetType",target_id as "targetId",feedback,created_at as "createdAt"`,
   [user.centralSubject,targetType,targetId,feedback]
  );
  if(!result.rowCount)return fail("Post is unavailable or private.",404);
  return NextResponse.json({feedback:result.rows[0]},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Recommendation feedback could not be saved.",503);}
}
export async function DELETE(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Recommendation feedback updates must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const targetType=request.nextUrl.searchParams.get("targetType")||"";
 const targetId=request.nextUrl.searchParams.get("targetId")||"";
 if(!["post","profile","community","page","topic","video","event"].includes(targetType)||!targetId||targetId.length>255)return fail("Recommendation target is invalid.",400);
 try{
  await getConnectPool().query("delete from connect.recommendation_feedback where profile_subject=$1 and target_type=$2 and target_id=$3",[user.centralSubject,targetType,targetId]);
  return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Recommendation feedback could not be removed.",503);}
}
