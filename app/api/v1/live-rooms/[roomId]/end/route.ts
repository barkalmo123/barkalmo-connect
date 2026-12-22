import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{roomId:string}>};
export async function POST(req:NextRequest,ctx:Ctx){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(req.headers.get("origin")!==req.nextUrl.origin)return fail("Room controls must originate from Connect.",403);
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return fail("Sign in first.",401);
 const {roomId}=await ctx.params;if(!/^[0-9a-f-]{36}$/i.test(roomId))return fail("Room ID is invalid.",400);
 try{
  const r=await getConnectPool().query(`update connect.live_rooms set status='ended',ended_at=now() where id=$1::uuid and host_subject=$2 and status='live' returning id`,[roomId,u.centralSubject]);
  if(!r.rowCount)return fail("Only the host can end an active room.",403);
  await getConnectPool().query("update connect.live_room_participants set participant_state='left',left_at=coalesce(left_at,now()) where room_id=$1::uuid and participant_state='joined'",[roomId]);
  await getConnectPool().query("delete from connect.live_room_signals where room_id=$1::uuid",[roomId]);
  return NextResponse.json({ended:true});
 }catch{return fail("Live room could not be ended.",503);}
}
