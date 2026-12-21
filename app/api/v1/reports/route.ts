import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const UUID=/^[0-9a-f-]{36}$/i;
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Reports must be submitted from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const targetType=body?.targetType, targetId=typeof body?.targetId==="string"?body.targetId:"",reason=typeof body?.reasonCode==="string"?body.reasonCode:"",explanation=typeof body?.explanation==="string"?body.explanation.trim():"";
 if(!["profile","post","comment","message","group","media"].includes(String(targetType))||!targetId||targetId.length>255||!/^[a-z0-9_-]{2,64}$/i.test(reason)||explanation.length>2000)return fail("Report details are invalid.",400);
 if(["post","comment","message","group","media"].includes(String(targetType))&&!UUID.test(targetId))return fail("Target identifier is invalid.",400);
 try{
  let visible=false;
  if(targetType==="profile"){const r=await getConnectPool().query("select 1 from connect.profiles where central_subject=$1 and central_subject<>$2",[targetId,user.centralSubject]);visible=!!r.rowCount;}
  if(targetType==="post"){const r=await getConnectPool().query("select 1 from connect.posts where id=$1::uuid and (moderation_state='approved' or author_subject=$2)",[targetId,user.centralSubject]);visible=!!r.rowCount;}
  if(targetType==="comment"){const r=await getConnectPool().query("select 1 from connect.comments where id=$1::uuid and (moderation_state='approved' or author_subject=$2)",[targetId,user.centralSubject]);visible=!!r.rowCount;}
  if(targetType==="message"){const r=await getConnectPool().query("select 1 from connect.messages m join connect.conversation_participants p on p.conversation_id=m.conversation_id where m.id=$1::uuid and p.participant_subject=$2 and p.participant_state='active'",[targetId,user.centralSubject]);visible=!!r.rowCount;}
  if(targetType==="group"){const r=await getConnectPool().query("select 1 from connect.groups where id=$1::uuid and (moderation_state='approved' or creator_subject=$2)",[targetId,user.centralSubject]);visible=!!r.rowCount;}
  if(targetType==="media"){const r=await getConnectPool().query("select 1 from connect.media_assets where id=$1::uuid and owner_subject<>$2 and scan_status='clean'",[targetId,user.centralSubject]);visible=!!r.rowCount;}
  if(!visible)return fail("The item is unavailable or cannot be reported by this account.",404);
  const saved=await getConnectPool().query("insert into connect.moderation_reports(reporter_subject,target_type,target_id,reason_code,explanation) values($1,$2,$3,$4,$5) returning id,review_state as \"reviewState\",created_at as \"createdAt\"",[user.centralSubject,targetType,targetId,reason,explanation]);
  return NextResponse.json({report:saved.rows[0]},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Your report could not be submitted.",503);}
}
