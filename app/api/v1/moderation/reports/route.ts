import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!user)return fail("Sign in with Barkalmo Account first.",401);
 if(!hasConnectCapability(user,"connect:content:moderate"))return fail("Connect content-moderation authority is required.",403);
 const state=request.nextUrl.searchParams.get("state")||"pending";
 if(!["pending","reviewed","dismissed"].includes(state))return fail("Review state is invalid.",400);
 const limit=Number(request.nextUrl.searchParams.get("limit")||"50");
 if(!Number.isInteger(limit)||limit<1||limit>100)return fail("Limit must be between 1 and 100.",400);
 try{
  const result=await getConnectPool().query(`select r.id,r.reporter_subject as "reporterSubject",
   reporter.handle as "reporterHandle",r.target_type as "targetType",r.target_id as "targetId",
   target.handle as "targetHandle",target.display_name as "targetDisplayName",
   r.reason_code as "reasonCode",r.explanation,r.review_state as "reviewState",r.created_at as "createdAt"
   from connect.moderation_reports r
   left join connect.profiles reporter on reporter.central_subject=r.reporter_subject
   left join connect.profiles target on r.target_type='profile' and target.central_subject=r.target_id
   where r.review_state=$1 order by r.created_at asc limit $2`,[state,limit]);
  const counts=await getConnectPool().query(`select review_state as state,count(*)::int as count
   from connect.moderation_reports group by review_state`);
  return NextResponse.json({reports:result.rows,counts:counts.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Moderation queue is unavailable.",503);}
}

export async function POST(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!user)return fail("Sign in with Barkalmo Account first.",401);
 if(!user.isSuperAdmin)return fail("Superadmin access is required.",403);
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Review actions must come from Connect.",403);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const reportId=typeof body?.reportId==="string"?body.reportId:"";
 const nextState=body?.decision;
 const note=typeof body?.note==="string"?body.note.trim():"";
 if(!/^[0-9a-f-]{36}$/i.test(reportId)||!["reviewed","dismissed"].includes(String(nextState))||note.length<5||note.length>2000)
  return fail("Provide a valid report, review decision and a 5–2,000 character review note.",400);
 const client=await getConnectPool().connect();
 try{
  await client.query("begin");
  const current=await client.query("select id,review_state from connect.moderation_reports where id=$1::uuid for update",[reportId]);
  if(!current.rowCount){await client.query("rollback");return fail("Report was not found.",404);}
  const previous=String(current.rows[0].review_state);
  if(previous!=="pending"){await client.query("rollback");return fail("This report has already been reviewed. Refresh the queue before making another decision.",409);}
  const updated=await client.query("update connect.moderation_reports set review_state=$2 where id=$1::uuid returning id,review_state as state",[reportId,nextState]);
  await client.query("insert into connect.moderation_review_audit(report_id,reviewer_subject,previous_state,new_state,review_note) values($1::uuid,$2,$3,$4,$5)",[reportId,user.centralSubject,previous,nextState,note]);
  await client.query("commit");
  return NextResponse.json({report:updated.rows[0],audited:true},{headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 }catch{await client.query("rollback").catch(()=>undefined);return fail("Review decision could not be saved.",503);}finally{client.release();}
}
