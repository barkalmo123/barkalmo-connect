import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{storyId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Story views must originate from Connect.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {storyId}=await context.params;if(!UUID.test(storyId))return fail("Story ID is invalid.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.story_views(story_id,viewer_subject)
    select s.id,$2 from connect.stories s join connect.profiles p on p.central_subject=s.owner_subject
    where s.id=$1::uuid and s.expires_at>now() and s.moderation_state='approved'
      and (s.owner_subject=$2 or (s.visibility='public' and p.visibility='public')
        or (s.visibility='followers' and exists(select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=s.owner_subject and f.state='accepted')))
      and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=s.owner_subject) or (b.blocker_subject=s.owner_subject and b.blocked_subject=$2))
    on conflict(story_id,viewer_subject) do update set viewed_at=now()
    returning story_id as "storyId",viewed_at as "viewedAt"`,
   [storyId,user.centralSubject]);
  if(!result.rowCount)return fail("Story not found or not available to your account.",404);
  return NextResponse.json({view:result.rows[0]},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Story view could not be recorded.",503);}
}
