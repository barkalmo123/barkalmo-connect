import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{collectionId:string}>};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
const actor=(r:NextRequest)=>openConnectSession(r.cookies.get(getConnectSessionCookieName())?.value);
async function id(context:Context){const {collectionId}=await context.params;return collectionId;}
export async function GET(request:NextRequest,context:Context){
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const collectionId=await id(context);if(!UUID.test(collectionId))return fail("Collection ID is invalid.",400);
 try{
  const result=await getConnectPool().query(
   `select c.id as "collectionId",c.name,c.description,c.visibility,
      p.id as "postId",p.body,p.created_at as "createdAt",p.visibility as "postVisibility",
      case when coalesce(ps.anonymous_mode,false) and p.author_subject<>$2 then 'anonymous' else pr.handle end as "authorHandle",
      case when coalesce(ps.anonymous_mode,false) and p.author_subject<>$2 then ps.anonymous_display_name else pr.display_name end as "authorDisplayName",
      i.position,i.added_at as "addedAt"
    from connect.content_collections c
    join connect.collection_items i on i.collection_id=c.id
    join connect.posts p on p.id=i.post_id
    join connect.profiles pr on pr.central_subject=p.author_subject
    left join connect.profile_settings ps on ps.central_subject=p.author_subject
    where c.id=$1::uuid and (c.owner_subject=$2 or c.visibility='public')
      and (p.author_subject=$2 or (p.moderation_state='approved' and p.visibility<>'private'
        and (pr.visibility='public' or exists(select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=p.author_subject and f.state='accepted'))
        and (p.visibility='public' or exists(select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=p.author_subject and f.state='accepted'))))
      and not exists(select 1 from connect.blocks b where
        (b.blocker_subject=$2 and b.blocked_subject=p.author_subject) or (b.blocker_subject=p.author_subject and b.blocked_subject=$2))
    order by i.position,i.added_at desc limit 200`,[collectionId,user.centralSubject]);
  if(!result.rowCount){const exists=await getConnectPool().query("select 1 from connect.content_collections where id=$1::uuid and (owner_subject=$2 or visibility='public')",[collectionId,user.centralSubject]);if(!exists.rowCount)return fail("Collection not found.",404);}
  return NextResponse.json({items:result.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Collection items are unavailable.",503);}
}
export async function POST(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Collection changes must originate from Connect.",403);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const collectionId=await id(context);if(!UUID.test(collectionId))return fail("Collection ID is invalid.",400);
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))return fail("Content-Type must be application/json.",415);
 const b=await request.json().catch(()=>null) as Record<string,unknown>|null;const postId=typeof b?.postId==="string"?b.postId:"";
 if(!UUID.test(postId)||Object.keys(b||{}).some(k=>k!=="postId"))return fail("A valid post ID is required.",400);
 try{
  const result=await getConnectPool().query(
   `insert into connect.collection_items(collection_id,post_id)
    select c.id,p.id from connect.content_collections c join connect.posts p on p.id=$3::uuid
    join connect.profiles author on author.central_subject=p.author_subject
    where c.id=$1::uuid and c.owner_subject=$2
      and (p.author_subject=$2 or (p.moderation_state='approved' and p.visibility<>'private'
        and (author.visibility='public' or exists(select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=p.author_subject and f.state='accepted'))
        and (p.visibility='public' or exists(select 1 from connect.follows f where f.follower_subject=$2 and f.followed_subject=p.author_subject and f.state='accepted'))))
      and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=p.author_subject) or (b.blocker_subject=p.author_subject and b.blocked_subject=$2))
    on conflict(collection_id,post_id) do nothing returning collection_id as "collectionId",post_id as "postId"`,
   [collectionId,user.centralSubject,postId]);
  if(!result.rowCount)return fail("Collection not found or post is not available to your account.",404);
  return NextResponse.json({item:result.rows[0]},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Post could not be saved to this collection.",503);}
}
export async function DELETE(request:NextRequest,context:Context){
 if(request.headers.get("origin")!==request.nextUrl.origin)return fail("Collection changes must originate from Connect.",403);
 const user=actor(request);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const collectionId=await id(context),postId=request.nextUrl.searchParams.get("postId")||"";
 if(!UUID.test(collectionId)||!UUID.test(postId))return fail("Collection or post ID is invalid.",400);
 try{const r=await getConnectPool().query(
  `delete from connect.collection_items i using connect.content_collections c
   where i.collection_id=c.id and c.id=$1::uuid and c.owner_subject=$2 and i.post_id=$3::uuid returning i.post_id`,
  [collectionId,user.centralSubject,postId]);
  if(!r.rowCount)return fail("Saved post not found.",404);
  return new NextResponse(null,{status:204,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Saved post could not be removed.",503);}
}
