import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 try{
  const result=await getConnectPool().query(
   `select id,export_format as "format",status,requested_at as "requestedAt",
      completed_at as "completedAt",expires_at as "expiresAt"
    from connect.data_export_requests where profile_subject=$1
    order by requested_at desc limit 20`,
   [user.centralSubject]
  );
  return NextResponse.json({requests:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Data export requests are unavailable.",503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Export requests must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const format=typeof body?.format==="string"?body.format:"json";
 if(!["json","csv"].includes(format)||Object.keys(body||{}).some(k=>k!=="format"))return fail("Choose JSON, CSV or ZIP.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.data_export_requests(profile_subject,export_format,status)
    select $1,$2,'requested'
    where not exists(select 1 from connect.data_export_requests r
      where r.profile_subject=$1 and r.status in ('requested','processing'))
    returning id,export_format as "format",status,requested_at as "requestedAt"`,
   [user.centralSubject,format]
  );
  if(!result.rowCount)return fail("An export request is already being processed for this account.",409);
  return NextResponse.json({request:result.rows[0],notice:"Your export request is queued. The export is queued for secure generation. Download links become available after the worker completes."},{status:202,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Data export request could not be queued.",503);}
}
export async function DELETE(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Export request changes must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const id=request.nextUrl.searchParams.get("id")||"";
 if(!/^[0-9a-f-]{36}$/i.test(id))return fail("Export request ID is invalid.",400);
 try{
  const result=await getConnectPool().query(
   "update connect.data_export_requests set status='cancelled' where id=$1::uuid and profile_subject=$2 and status='requested' returning id",
   [id,user.centralSubject]
  );
  if(!result.rowCount)return fail("Pending export request not found.",404);
  return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Export request could not be cancelled.",503);}
}
