import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{roomId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export async function POST(request:NextRequest,context:Context){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Room controls must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {roomId}=await context.params;if(!UUID.test(roomId))return fail("Room ID is invalid.",400);
 try{
  const r=await getConnectPool().query(`with started as (
   update connect.live_rooms set status='live',started_at=coalesce(started_at,now())
   where id=$1::uuid and host_subject=$2 and status='scheduled' returning id,host_subject
  ), host as (
   insert into connect.live_room_participants(room_id,participant_subject,participant_role,participant_state,joined_at)
   select id,host_subject,'host','joined',now() from started
   on conflict(room_id,participant_subject) do update set participant_role='host',participant_state='joined',joined_at=coalesce(connect.live_room_participants.joined_at,now()),left_at=null
   returning room_id
  ) select id from started`,[roomId,user.centralSubject]);
  if(!r.rowCount)return fail("Only the host can start a scheduled room.",409);
  return NextResponse.json({status:"live",transport:"web-rtc-signaling-ready",notice:"Room is live. Peer media requires browser camera/microphone permission; configure TURN for reliable connections across restrictive networks."},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Room could not be started.",503);}
}
