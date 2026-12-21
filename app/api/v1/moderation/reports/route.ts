import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!user)return fail("Sign in with Barkalmo Account first.",401);
 if(!user.isSuperAdmin)return fail("Superadmin access is required.",403);
 const state=request.nextUrl.searchParams.get("state")||"pending";
 if(!["pending","reviewed","dismissed"].includes(state))return fail("Review state is invalid.",400);
 const limit=Number(request.nextUrl.searchParams.get("limit")||"50");
 if(!Number.isInteger(limit)||limit<1||limit>100)return fail("Limit must be between 1 and 100.",400);
 try{
  const result=await getConnectPool().query(`select r.id,r.reporter_subject as "reporterSubject",
   reporter.handle as "reporterHandle",r.target_type as "targetType",r.target_id as "targetId",
   r.reason_code as "reasonCode",r.explanation,r.review_state as "reviewState",r.created_at as "createdAt"
   from connect.moderation_reports r
   left join connect.profiles reporter on reporter.central_subject=r.reporter_subject
   where r.review_state=$1 order by r.created_at asc limit $2`,[state,limit]);
  const counts=await getConnectPool().query(`select review_state as state,count(*)::int as count
   from connect.moderation_reports group by review_state`);
  return NextResponse.json({reports:result.rows,counts:counts.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Moderation queue is unavailable.",503);}
}
