import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{eventId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin||!["same-origin","none"].includes(request.headers.get("sec-fetch-site")||"same-origin"))return fail("Attendance updates must originate from Connect.",403);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {eventId}=await context.params;if(!UUID.test(eventId))return fail("Event ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;
 const response=typeof body?.response==="string"?body.response:"";
 if(!["interested","going","not_going"].includes(response)||Object.keys(body||{}).some(k=>k!=="response"))return fail("Choose interested, going or not going.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.event_attendees(event_id,attendee_subject,response)
    select e.id,$2,$3 from connect.events e
    where e.id=$1::uuid and e.moderation_state='approved'
      and (e.visibility='public' or (e.visibility='followers' and exists(
        select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=e.owner_subject and f.state='accepted')))
      and not exists(select 1 from connect.blocks b where
        (b.blocker_subject=$2 and b.blocked_subject=e.owner_subject)
        or (b.blocker_subject=e.owner_subject and b.blocked_subject=$2))
    on conflict(event_id,attendee_subject) do update set response=excluded.response,updated_at=now()
    returning event_id as "eventId",response,updated_at as "updatedAt"`,
   [eventId,user.centralSubject,response]
  );
  if(!result.rowCount)return fail("Event not found or not available to your account.",404);
  return NextResponse.json({attendance:result.rows[0]},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Attendance could not be saved.",503);}
}
