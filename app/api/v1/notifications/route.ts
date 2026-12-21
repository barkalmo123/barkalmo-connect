import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const account=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
const sameOrigin=(r:NextRequest)=>r.headers.get("origin")===r.nextUrl.origin&&(!r.headers.get("sec-fetch-site")||["same-origin","none"].includes(r.headers.get("sec-fetch-site")!));
export async function GET(request:NextRequest){
 const user=account(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const limit=Number(request.nextUrl.searchParams.get("limit")??"30");if(!Number.isInteger(limit)||limit<1||limit>100)return fail("Limit must be between 1 and 100.",400);
 const unreadOnly=request.nextUrl.searchParams.get("unread")==="true";
 try{
  const r=await getConnectPool().query(`select n.id,n.category,n.safe_preview as "safePreview",n.target_type as "targetType",n.target_id as "targetId",n.read_at as "readAt",n.created_at as "createdAt",
   case when n.actor_subject is null then null else jsonb_build_object('handle',p.handle,'displayName',p.display_name) end as actor
   from connect.notifications n left join connect.profiles p on p.central_subject=n.actor_subject
   where n.recipient_subject=$1 and ($3::boolean=false or n.read_at is null)
   order by n.created_at desc,n.id desc limit $2`,[user.centralSubject,limit,unreadOnly]);
  const count=await getConnectPool().query("select count(*)::int as count from connect.notifications where recipient_subject=$1 and read_at is null",[user.centralSubject]);
  return NextResponse.json({notifications:r.rows,unreadCount:Number(count.rows[0]?.count??0)},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Notification storage is unavailable.",503);}
}
export async function PATCH(request:NextRequest){
 if(!sameOrigin(request))return fail("Notification updates must come from this Connect site.",403);
 const user=account(request);if(!user)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(!body||Array.isArray(body)||Object.keys(body).some(k=>!["notificationId","markAllRead"].includes(k)))return fail("A valid notification update is required.",400);
 try{
  if(body.markAllRead===true){await getConnectPool().query("update connect.notifications set read_at=now() where recipient_subject=$1 and read_at is null",[user.centralSubject]);}
  else if(typeof body.notificationId==="string"&&/^[0-9a-f-]{36}$/i.test(body.notificationId)){
   const r=await getConnectPool().query("update connect.notifications set read_at=coalesce(read_at,now()) where id=$1::uuid and recipient_subject=$2 returning id",[body.notificationId,user.centralSubject]);
   if(!r.rowCount)return fail("Notification was not found.",404);
  }else return fail("Specify a notification or markAllRead.",400);
  return NextResponse.json({updated:true},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Notification update failed.",503);}
}
