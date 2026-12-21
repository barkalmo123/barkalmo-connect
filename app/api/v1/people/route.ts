import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(request:NextRequest){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return NextResponse.json({error:"Sign in first."},{status:401});
 const q=(request.nextUrl.searchParams.get("q")??"").trim().replace(/^@/,"").slice(0,80);if(q.length<2)return NextResponse.json({people:[]},{headers:{"Cache-Control":"no-store"}});
 try{
  const r=await getConnectPool().query(`select p.central_subject as subject,p.handle,p.display_name as "displayName",p.bio,
   (p.visibility='private') as "privateProfile"
   from connect.profiles p left join connect.profile_settings s on s.central_subject=p.central_subject
   where p.central_subject<>$1 and coalesce(s.discoverable,true)=true
   and (p.handle ilike $2||'%' or p.display_name ilike '%'||$2||'%')
   and not exists(select 1 from connect.blocks b where (b.blocker_subject=$1 and b.blocked_subject=p.central_subject) or (b.blocker_subject=p.central_subject and b.blocked_subject=$1))
   and (p.visibility='public' or exists(select 1 from connect.follows f where f.follower_subject=$1 and f.followed_subject=p.central_subject and f.state='accepted'))
   order by p.handle limit 20`,[user.centralSubject,q]);
  return NextResponse.json({people:r.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Account discovery is unavailable."},{status:503});}
}
