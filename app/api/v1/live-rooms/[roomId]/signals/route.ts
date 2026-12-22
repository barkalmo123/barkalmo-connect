import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{roomId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
function session(r:NextRequest){return openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);}
async function authorized(roomId:string,subject:string){
 const r=await getConnectPool().query(`select 1 from connect.live_rooms r join connect.live_room_participants p on p.room_id=r.id
 where r.id=$1::uuid and r.status='live' and p.participant_subject=$2 and p.participant_state='joined'
 and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=r.host_subject) or (b.blocker_subject=r.host_subject and b.blocked_subject=$2))`,[roomId,subject]);
 return !!r.rowCount;
}
export async function GET(request:NextRequest,context:Context){
 const user=session(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {roomId}=await context.params;if(!UUID.test(roomId))return fail("Room ID is invalid.",400);
 const after=Number(request.nextUrl.searchParams.get("after")||"0");if(!Number.isSafeInteger(after)||after<0)return fail("Signal cursor is invalid.",400);
 try{
  if(!await authorized(roomId,user.centralSubject))return fail("Join this live room before receiving signals.",403);
  const r=await getConnectPool().query(`select sig.id,lp.rtc_peer_id as "senderPeerId",sig.signal_type as "signalType",sig.payload,sig.created_at as "createdAt"
   from connect.live_room_signals sig join connect.live_room_participants lp on lp.room_id=sig.room_id and lp.participant_subject=sig.sender_subject
   where sig.room_id=$1::uuid and sig.recipient_subject=$2 and sig.id>$3 and sig.expires_at>now()
   order by id asc limit 100`,[roomId,user.centralSubject,after]);
  return NextResponse.json({signals:r.rows,nextCursor:r.rows.length?Number(r.rows[r.rows.length-1].id):after},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Live signaling is unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Signaling must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=session(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {roomId}=await context.params;if(!UUID.test(roomId))return fail("Room ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const to=typeof body?.to==="string"?body.to:"",type=typeof body?.type==="string"?body.type:"";
 const payload=body?.payload;
 if(!to||to.length>255||to===user.centralSubject||!["offer","answer","ice-candidate","hangup"].includes(type)||!payload||typeof payload!=="object"||Array.isArray(payload)||Object.keys(body||{}).some(k=>!["to","type","payload"].includes(k))||JSON.stringify(payload).length>60000)return fail("Signaling message is invalid.",400);
 try{
  if(!await authorized(roomId,user.centralSubject))return fail("Join this live room before sending signals.",403);
  const recipient=await getConnectPool().query("select participant_subject from connect.live_room_participants where room_id=$1::uuid and rtc_peer_id=$2::uuid and participant_state='joined'",[roomId,to]);
  if(!recipient.rowCount)return fail("The recipient is not an active participant.",404);
  const r=await getConnectPool().query(`insert into connect.live_room_signals(room_id,sender_subject,recipient_subject,signal_type,payload)
   values($1::uuid,$2,$3,$4,$5::jsonb) returning id`,[roomId,user.centralSubject,recipient.rows[0].participant_subject,type,JSON.stringify(payload)]);
  return NextResponse.json({id:Number(r.rows[0].id)},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Signaling message could not be sent.",503);}
}
