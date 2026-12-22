import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession,hasConnectCapability} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
import {createS3PresignedUrl} from "@/lib/server/s3-presign";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Context={params:Promise<{mediaId:string}>};
const fail=(message:string,status:number)=>NextResponse.json({error:message},{status,headers:{"Cache-Control":"no-store",Vary:"Cookie"}});
export async function GET(request:NextRequest,context:Context){
 const user=openConnectSession(request.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in with Barkalmo Account first.",401);
 const {mediaId}=await context.params;if(!/^[0-9a-f-]{36}$/i.test(mediaId))return fail("Media ID is invalid.",400);
 try{
  const canReview=hasConnectCapability(user,"connect:content:moderate");
  const r=await getConnectPool().query(`select distinct ma.object_key as "objectKey",ma.detected_content_type as "contentType"
   from connect.media_assets ma
   where ma.id=$1::uuid and ma.scan_status='clean' and (
    ma.owner_subject=$2
    or exists(select 1 from connect.post_media pm join connect.posts p on p.id=pm.post_id join connect.profiles author on author.central_subject=p.author_subject
      where pm.media_id=ma.id and p.moderation_state='approved' and p.visibility='public' and author.visibility='public'
      and not exists(select 1 from connect.blocks b where (b.blocker_subject=$2 and b.blocked_subject=p.author_subject) or (b.blocker_subject=p.author_subject and b.blocked_subject=$2)))
    or exists(select 1 from connect.message_attachments a join connect.messages m on m.id=a.message_id join connect.conversation_participants cp on cp.conversation_id=m.conversation_id
      where a.media_id=ma.id and cp.participant_subject=$2 and cp.participant_state='active' and (m.moderation_state='approved' or m.sender_subject=$2))
    or ($3::boolean and exists(select 1 from connect.stories story where story.media_id=ma.id and story.moderation_state='pending'))
   ) limit 1`,[mediaId,user.centralSubject,canReview]);
  if(!r.rowCount)return fail("Media is unavailable or not visible to this account.",404);
  const signed=createS3PresignedUrl({method:"GET",objectKey:String(r.rows[0].objectKey),expiresSeconds:120});
  return NextResponse.json({url:signed.url,expiresAt:signed.expiresAt,contentType:r.rows[0].contentType},{headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Media retrieval is not configured or unavailable.",503);}
}
