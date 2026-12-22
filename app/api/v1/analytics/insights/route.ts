import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const scopeType=request.nextUrl.searchParams.get("scopeType")||"profile";
 const scopeId=(request.nextUrl.searchParams.get("scopeId")||"").trim();
 const days=Number(request.nextUrl.searchParams.get("days")||"30");
 if(!["platform","profile","creator","business","community","event"].includes(scopeType)||scopeId.length>255||!Number.isInteger(days)||days<1||days>365)return fail("Analytics scope or date range is invalid.",400);\n if(["business","community","event"].includes(scopeType)&&!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(scopeId))return fail("A valid resource ID is required.",400);
 const analyticsAuthority=hasConnectCapability(user,"connect:analytics:read");
 const pool=getConnectPool();
 try{
  let owner=false;
  if(scopeType==="platform")owner=user.isSuperAdmin;
  else if(scopeType==="profile"){const r=await pool.query("select 1 from connect.profiles where central_subject=$1",[scopeId]);owner=!!r.rowCount&&scopeId===user.centralSubject;}
  else if(scopeType==="creator"){const r=await pool.query("select 1 from connect.creator_profiles where creator_subject=$1",[scopeId]);owner=!!r.rowCount&&scopeId===user.centralSubject;}
  else if(scopeType==="business"){const r=await pool.query("select 1 from connect.business_staff where business_id=$1::uuid and staff_subject=$2 and staff_role in ('owner','admin')",[scopeId,user.centralSubject]);owner=!!r.rowCount;}
  else if(scopeType==="event"){const r=await pool.query("select 1 from connect.events where id=$1::uuid and owner_subject=$2",[scopeId,user.centralSubject]);owner=!!r.rowCount;}
  else if(scopeType==="community"){const r=await pool.query("select 1 from connect.groups where id=$1::uuid and creator_subject=$2",[scopeId,user.centralSubject]);owner=!!r.rowCount;}
  if(!owner&&!analyticsAuthority)return fail("Analytics access is not assigned to this account or resource.",403);
  const values:unknown[]=[scopeType,scopeType==="platform"?"platform":scopeId,days];
  const result=await pool.query(
   `select metric_key as "metricKey",metric_day as "date",metric_value as value,sample_size as "sampleSize"
    from connect.analytics_daily_rollups
    where scope_type=$1 and scope_id=$2 and metric_day>=current_date-($3::int-1)
      and sample_size>=privacy_threshold
    order by metric_day asc,metric_key asc limit 5000`,values);
  return NextResponse.json({scopeType,scopeId:scopeType==="platform"?null:scopeId,days,privacyThresholdApplied:true,metrics:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Privacy-safe analytics are unavailable.",503);}
}
