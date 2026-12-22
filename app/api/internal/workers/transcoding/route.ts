import {NextRequest,NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
import {createS3PresignedUrl} from "@/lib/server/s3-presign";
export const runtime="nodejs";export const dynamic="force-dynamic";
function authorized(req:NextRequest){const a=req.headers.get("authorization")||"",s=process.env.CONNECT_WORKER_SECRET||"";if(!s||!a.startsWith("Bearer "))return false;const x=Buffer.from(a.slice(7)),y=Buffer.from(s);return x.length===y.length&&timingSafeEqual(x,y);}
export async function POST(req:NextRequest){
 if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const endpoint=process.env.CONNECT_TRANSCODE_PROVIDER_URL,secret=process.env.CONNECT_TRANSCODE_PROVIDER_SECRET;
 if(!endpoint||!secret)return NextResponse.json({error:"No transcoding provider is configured. Jobs remain queued; no media is marked ready."},{status:503});
 const pool=getConnectPool();let submitted=0,failed=0;
 try{
  const jobs=await pool.query(`with picked as(select id from connect.media_transcode_jobs where status='queued' or (status='failed' and attempts<5) or (status='processing' and locked_at<now()-interval '10 minutes') order by created_at for update skip locked limit 10)
   update connect.media_transcode_jobs j set status='processing',attempts=attempts+1,locked_at=now(),updated_at=now() from picked where j.id=picked.id returning j.*`);
  for(const job of jobs.rows){
   try{
    const response=await fetch(endpoint,{method:"POST",headers:{Authorization:"Bearer "+secret,"Content-Type":"application/json","Idempotency-Key":job.id},body:JSON.stringify({jobId:job.id,mediaId:job.media_id,sourceUrl:createS3PresignedUrl({method:"GET",objectKey:job.source_object_key,expiresSeconds:900}).url,outputProfile:job.output_profile,callbackUrl:new URL("/api/internal/media/transcode-callback",req.nextUrl.origin).toString()})});
    const data=await response.json().catch(()=>({}));if(!response.ok||typeof data.jobId!=="string")throw new Error("Transcoding provider did not accept the job.");
    await pool.query("update connect.media_transcode_jobs set provider_job_id=$2,updated_at=now() where id=$1",[job.id,data.jobId]);submitted++;
   }catch(e){await pool.query("update connect.media_transcode_jobs set status='failed',locked_at=null,last_error=$2,updated_at=now() where id=$1",[job.id,(e instanceof Error?e.message:"Provider error").slice(0,500)]);failed++;}
  }
  return NextResponse.json({claimed:jobs.rowCount,submitted,failed});
 }catch{return NextResponse.json({error:"Transcoding queue failed."},{status:503});}
}
