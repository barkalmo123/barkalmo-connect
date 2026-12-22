import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 try{
  const result=await getConnectPool().query(
   `select r.id,r.host_subject=$1 as "isHost",case when coalesce(ps.anonymous_mode,false) and r.host_subject<>$1 then 'anonymous' else p.handle end as "hostHandle",case when coalesce(ps.anonymous_mode,false) and r.host_subject<>$1 then coalesce(nullif(ps.anonymous_display_name,''),'Anonymous member') else p.display_name end as "hostDisplayName",
      r.event_id as "eventId",r.title,r.room_type as "roomType",r.visibility,r.status,
      r.scheduled_at as "scheduledAt",r.started_at as "startedAt"
    from connect.live_rooms r join connect.profiles p on p.central_subject=r.host_subject left join connect.profile_settings ps on ps.central_subject=r.host_subject
    where (r.status in ('scheduled','live') and (r.visibility='public'
      or r.host_subject=$1
      or (r.visibility='invite_only' and exists(select 1 from connect.live_room_participants ip where ip.room_id=r.id and ip.participant_subject=$1 and ip.participant_state='invited'))
      or (r.visibility='followers' and exists(select 1 from connect.follows f
        where f.follower_subject=$1 and f.followed_subject=r.host_subject and f.state='accepted'))))
      and not exists(select 1 from connect.blocks b where
        (b.blocker_subject=$1 and b.blocked_subject=r.host_subject)
        or (b.blocker_subject=r.host_subject and b.blocked_subject=$1))
    order by case r.status when 'live' then 0 else 1 end,r.scheduled_at asc nulls last limit 50`,
   [user?.centralSubject??null]
  );
  return NextResponse.json({rooms:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Live rooms are unavailable.",503);}
}
export async function POST(request:NextRequest){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Live rooms must be created from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 if(Object.keys(body||{}).some(k=>!["title","roomType","visibility","scheduledAt","eventId"].includes(k)))return fail("Unsupported live room fields.",400);
 const title=typeof body?.title==="string"?body.title.trim():"";
 const roomType=typeof body?.roomType==="string"?body.roomType:"video";
 const visibility=typeof body?.visibility==="string"?body.visibility:"followers";
 const scheduledAt=typeof body?.scheduledAt==="string"?Date.parse(body.scheduledAt):null;
 const eventId=typeof body?.eventId==="string"?body.eventId:null;
 if(title.length<3||title.length>140||!["video","audio","discussion"].includes(roomType)
   ||!["public","followers","invite_only"].includes(visibility)
   ||(body?.scheduledAt!==undefined&&(!Number.isFinite(scheduledAt)))
   ||(eventId!==null&&!UUID.test(eventId)))return fail("Live room details are invalid.",400);
 try{
  if(eventId){
   const event=await getConnectPool().query("select 1 from connect.events where id=$1::uuid and owner_subject=$2",[eventId,user.centralSubject]);
   if(!event.rowCount)return fail("Only the event owner may attach a live room to that event.",403);
  }
  const result=await getConnectPool().query(
   `insert into connect.live_rooms(host_subject,event_id,title,room_type,visibility,status,scheduled_at)
    values($1,$2::uuid,$3,$4,$5,'scheduled',$6::timestamptz)
    returning id,title,room_type as "roomType",visibility,status,scheduled_at as "scheduledAt"`,
   [user.centralSubject,eventId,title,roomType,visibility,scheduledAt===null?null:new Date(scheduledAt).toISOString()]
  );
  return NextResponse.json({room:result.rows[0],notice:"Room scheduled. The host can start browser WebRTC audio/video when participants join; TURN is recommended for cross-network reliability."},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Live room could not be scheduled.",503);}
}
