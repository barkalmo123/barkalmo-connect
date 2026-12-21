import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
function fail(message:string,status:number){return NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store"}});}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Cross-origin presence updates are blocked.",403);
 const account=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!account)return fail("Sign in first.",401);
 try{
  const result=await getConnectPool().query("select coalesce(ps.show_activity_status,true) as show_activity_status,coalesce(ps.presence_visibility,'everyone') as presence_visibility from connect.profiles p left join connect.profile_settings ps on ps.central_subject=p.central_subject where p.central_subject=$1",[account.centralSubject]);
  if(!result.rowCount||!result.rows[0].show_activity_status||result.rows[0].presence_visibility==="nobody"){
   await getConnectPool().query("delete from connect.agent_presence where agent_subject=$1",[account.centralSubject]);
   return NextResponse.json({visible:false},{headers:{"Cache-Control":"no-store"}});
  }
  await getConnectPool().query("delete from connect.agent_presence where expires_at<=now() and agent_subject<>$1",[account.centralSubject]);
  await getConnectPool().query(
   "insert into connect.agent_presence(agent_subject,last_seen_at,expires_at,updated_at) values($1,now(),now()+interval '90 seconds',now()) on conflict(agent_subject) do update set last_seen_at=excluded.last_seen_at,expires_at=excluded.expires_at,updated_at=now()",
   [account.centralSubject]
  );
  return NextResponse.json({visible:true,expiresInSeconds:90},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Presence service is unavailable.",503);}
}
