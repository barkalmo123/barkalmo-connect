import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const UUID=/^[0-9a-f-]{36}$/i;
type Context={params:Promise<{postId:string}>};
function visibleSql(repost:boolean){return `p.id=$1::uuid and p.moderation_state='approved'
 and ($3::boolean=false or p.visibility='public')
 and (p.author_subject=$2 or (p.visibility<>'private' and (a.visibility='public' or exists(select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=p.author_subject and f.state='accepted')) and (p.visibility='public' or exists(select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=p.author_subject and f.state='accepted')))
 and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=p.author_subject) or (b.blocker_subject=p.author_subject and b.blocked_subject=$2))`;}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Post actions must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const {postId}=await context.params;if(!UUID.test(postId))return fail("Post ID is invalid.",400);
 const body=await request.json().catch(()=>null) as Record<string,unknown>|null;const action=body?.action;
 if(action!=="bookmark"&&action!=="repost")return fail("Choose bookmark or repost.",400);
 try{
  const query=action==="bookmark"
   ?`insert into connect.bookmarks(actor_subject,post_id) select $2,p.id from connect.posts p join connect.profiles a on a.central_subject=p.author_subject where ${visibleSql(false)} on conflict(actor_subject,post_id) do nothing returning post_id`
   :`insert into connect.reposts(actor_subject,post_id) select $2,p.id from connect.posts p join connect.profiles a on a.central_subject=p.author_subject where ${visibleSql(true)} on conflict(actor_subject,post_id) do nothing returning post_id`;
  const r=await getConnectPool().query(query,[postId,user.centralSubject,action==="repost"]);
  if(!r.rowCount)return fail("Post is unavailable or cannot be shared.",404);
  return NextResponse.json({action,created:true},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Post action could not be saved.",503);}
}
export async function DELETE(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Post actions must come from this Connect site.",403);
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const {postId}=await context.params;if(!UUID.test(postId))return fail("Post ID is invalid.",400);
 const action=request.nextUrl.searchParams.get("action");if(action!=="bookmark"&&action!=="repost")return fail("Choose bookmark or repost.",400);
 try{if(action==="bookmark")await getConnectPool().query("delete from connect.bookmarks where actor_subject=$1 and post_id=$2::uuid",[user.centralSubject,postId]);else await getConnectPool().query("delete from connect.reposts where actor_subject=$1 and post_id=$2::uuid",[user.centralSubject,postId]);return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});}
 catch{return fail("Post action could not be removed.",503);}
}
