import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{roomId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Room participation must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {roomId}=await context.params;if(!UUID.test(roomId))return fail("Room ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const action=typeof body?.action==="string"?body.action:"";
 if(!["join","leave"].includes(action)||Object.keys(body||{}).some(k=>k!=="action"))return fail("Choose join or leave.",400);
 try{
  if(action==="leave"){
   const left=await getConnectPool().query(
    "update connect.live_room_participants set participant_state='left',left_at=now() where room_id=$1::uuid and participant_subject=$2 and participant_role<>'host' returning room_id",
    [roomId,user.centralSubject]
   );
   if(!left.rowCount)return fail("You are not an active audience participant in this room.",404);
   return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
  }
  const joined=await getConnectPool().query(
   `insert into connect.live_room_participants(room_id,participant_subject,participant_role,participant_state,joined_at)
    select r.id,$2,'audience','joined',now() from connect.live_rooms r
    where r.id=$1::uuid and r.status='live'
      and (r.visibility='public' or (r.visibility='invite_only' and exists(select 1 from connect.live_room_participants ip where ip.room_id=r.id and ip.participant_subject=$2 and ip.participant_state='invited')) or (r.visibility='followers' and exists(
        select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=r.host_subject and f.state='accepted')))
      and ((select count(*) from connect.live_room_participants cap where cap.room_id=r.id and cap.participant_state='joined')<4 or exists(select 1 from connect.live_room_participants existing where existing.room_id=r.id and existing.participant_subject=$2 and existing.participant_state='joined'))
      and not exists(select 1 from connect.blocks b where
        (b.blocker_subject=$2 and b.blocked_subject=r.host_subject)
        or (b.blocker_subject=r.host_subject and b.blocked_subject=$2))
    on conflict(room_id,participant_subject) do update
      set participant_state='joined',joined_at=now(),left_at=null
    returning room_id as "roomId",participant_role as "role",participant_state as "state",joined_at as "joinedAt"`,
   [roomId,user.centralSubject]
  );
  if(!joined.rowCount)return fail("Room is not live or is not available to your account.",404);
  return NextResponse.json({participation:joined.rows[0],notice:"Your attendance is recorded. Browser WebRTC can connect participants directly; configure TURN for reliable calls across restrictive networks."},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Room participation could not be updated.",503);}
}

export async function GET(request:NextRequest,context:Context){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {roomId}=await context.params;if(!UUID.test(roomId))return fail("Room ID is invalid.",400);
 try{
  const access=await getConnectPool().query("select 1 from connect.live_room_participants where room_id=$1::uuid and participant_subject=$2 and participant_state='joined'",[roomId,user.centralSubject]);
  if(!access.rowCount)return fail("Join this room before viewing its participants.",403);
  const result=await getConnectPool().query(`select lp.rtc_peer_id as "peerId",lp.participant_subject=$2 as "isMe",case when coalesce(s.anonymous_mode,false) then coalesce(nullif(s.anonymous_display_name,''),'Anonymous member') else p.display_name end as "displayName",p.handle,case when coalesce(s.anonymous_mode,false) then 'anonymous' else p.handle end as handle,lp.participant_role as role,lp.joined_at as "joinedAt"
   from connect.live_room_participants lp join connect.profiles p on p.central_subject=lp.participant_subject left join connect.profile_settings s on s.central_subject=p.central_subject
   where lp.room_id=$1::uuid and lp.participant_state='joined' order by case lp.participant_role when 'host' then 0 when 'cohost' then 1 else 2 end,lp.joined_at asc limit 100`,[roomId,user.centralSubject]);
  return NextResponse.json({participants:result.rows},{headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
 }catch{return fail("Live room participants are unavailable.",503);}
}
