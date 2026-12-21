import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";
export const dynamic="force-dynamic";
type Context={params:Promise<{subject:string}>};
export async function GET(request:NextRequest,context:Context){
 const viewer=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);
 if(!viewer)return NextResponse.json({error:"Sign in first."},{status:401});
 const {subject}=await context.params;
 if(!subject||subject.length>255)return NextResponse.json({error:"Invalid account."},{status:400});
 try{
  const result=await getConnectPool().query(
   `select (p.central_subject=$1) as self,
           coalesce(ps.show_activity_status,false) as show_status,
           coalesce(ps.presence_visibility,'everyone') as presence_visibility,
           exists(select 1 from connect.follows f where f.follower_subject=$1 and f.followed_subject=p.central_subject and f.state='accepted') as viewer_follows,
           exists(select 1 from connect.blocks b where (b.blocker_subject=$1 and b.blocked_subject=p.central_subject) or (b.blocker_subject=p.central_subject and b.blocked_subject=$1)) as blocked,
           exists(select 1 from connect.agent_presence ap where ap.agent_subject=p.central_subject and ap.expires_at>now()) as online
    from connect.profiles p left join connect.profile_settings ps on ps.central_subject=p.central_subject
    where p.central_subject=$2 limit 1`,
   [viewer.centralSubject,subject]
  );
  const row=result.rows[0];
  if(!row||row.blocked||!row.show_status||(!row.self&&row.presence_visibility==="nobody")||(!row.self&&row.presence_visibility==="following"&&!row.viewer_follows))return NextResponse.json({visible:false,online:false},{headers:{"Cache-Control":"no-store"}});
  return NextResponse.json({visible:true,online:row.online},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Presence service unavailable."},{status:503});}
}
