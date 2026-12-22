import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
import {createS3PresignedUrl} from "@/lib/server/s3-presign";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{mediaId:string}>};
export async function POST(req:NextRequest,ctx:Ctx){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(req.headers.get("origin")!==req.nextUrl.origin)return fail("Transcoding requests must originate from Connect.",403);
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return fail("Sign in first.",401);
 const {mediaId}=await ctx.params;if(!/^[0-9a-f-]{36}$/i.test(mediaId))return fail("Media ID is invalid.",400);
 const b=await req.json().catch(()=>({})) as Record<string,unknown>,profile=typeof b.profile==="string"?b.profile:"adaptive-hls";
 if(!["adaptive-hls","mp4-720p","mp4-1080p","thumbnail"].includes(profile)||Object.keys(b).some(k=>k!=="profile"))return fail("Transcoding profile is invalid.",400);
 try{
  const media=await getConnectPool().query("select object_key as \"objectKey\",detected_content_type as \"contentType\" from connect.media_assets where id=$1::uuid and owner_subject=$2 and scan_status='clean'",[mediaId,u.centralSubject]);
  if(!media.rowCount)return fail("Only your scanner-cleared media can be transcoded.",404);
  if(!String(media.rows[0].contentType||"").startsWith("video/")&&profile!=="thumbnail")return fail("Video transcoding requires a video asset.",415);
  const job=await getConnectPool().query(`insert into connect.media_transcode_jobs(media_id,owner_subject,source_object_key,output_profile)
   values($1,$2,$3,$4) returning id,status,output_profile as "outputProfile",created_at as "createdAt"`,[mediaId,u.centralSubject,media.rows[0].objectKey,profile]);
  return NextResponse.json({job:job.rows[0],notice:"Transcoding is queued. The configured provider must process the signed source and pass the output through malware scanning before it is served."},{status:202,headers:{"Cache-Control":"no-store"}});
 }catch{return fail("Transcoding job could not be queued.",503);}
}

export async function GET(req:NextRequest,ctx:Ctx){
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return NextResponse.json({error:"Sign in first."},{status:401});
 const {mediaId}=await ctx.params;if(!/^[0-9a-f-]{36}$/i.test(mediaId))return NextResponse.json({error:"Media ID is invalid."},{status:400});
 try{
  const r=await getConnectPool().query("select id,status,output_profile as \\"outputProfile\\",output_object_key as \\"outputObjectKey\\",last_error as \\"lastError\\",created_at as \\"createdAt\\" from connect.media_transcode_jobs where media_id=$1 and owner_subject=$2 order by created_at desc limit 1",[mediaId,u.centralSubject]);
  if(!r.rowCount)return NextResponse.json({job:null});
  const job=r.rows[0];let outputUrl:string|null=null;
  if(job.status==="ready"&&job.outputObjectKey)outputUrl=createS3PresignedUrl({method:"GET",objectKey:job.outputObjectKey,expiresSeconds:120}).url;
  return NextResponse.json({job:{...job,outputUrl}},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Transcoding status is unavailable."},{status:503});}
}
