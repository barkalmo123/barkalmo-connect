import {NextRequest,NextResponse} from "next/server";
import {createHash,timingSafeEqual} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
import {createS3PresignedUrl} from "@/lib/server/s3-presign";
export const runtime="nodejs";export const dynamic="force-dynamic";
function authorized(req:NextRequest){const a=req.headers.get("authorization")||"",s=process.env.CONNECT_WORKER_SECRET||"";if(!s||!a.startsWith("Bearer "))return false;const x=Buffer.from(a.slice(7)),y=Buffer.from(s);return x.length===y.length&&timingSafeEqual(x,y);}
function csv(value:unknown){const s=typeof value==="string"?value:JSON.stringify(value??"");return '"'+s.replace(/"/g,'""')+'"';}
export async function POST(req:NextRequest){
 if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const pool=getConnectPool();let completed=0,failed=0,expired=0;
 try{
  const expiring=await pool.query("select id,private_object_key from connect.data_export_requests where status='ready' and expires_at<=now() and private_object_key is not null limit 50");
  for(const item of expiring.rows){try{const signed=createS3PresignedUrl({method:"DELETE",objectKey:item.private_object_key,expiresSeconds:120});const response=await fetch(signed.url,{method:"DELETE"});if(response.ok||response.status===404){await pool.query("update connect.data_export_requests set status='expired',private_object_key=null,result_payload=null where id=$1",[item.id]);expired++;}}catch{}}
  const jobs=await pool.query(`with picked as(select id from connect.data_export_requests where status='requested' or (status='processing' and processing_started_at<now()-interval '10 minutes') order by requested_at for update skip locked limit 10)
   update connect.data_export_requests e set status='processing',processing_started_at=now(),last_error=null from picked where e.id=picked.id returning e.id,e.profile_subject,e.export_format`);
  for(const job of jobs.rows){
   try{
    const subject=job.profile_subject;
    const queries=[
     ["profile","select to_jsonb(p) data from connect.profiles p where central_subject=$1",[subject]],
     ["posts","select to_jsonb(p) data from connect.posts p where author_subject=$1 order by created_at desc limit 10000",[subject]],
     ["comments","select to_jsonb(c) data from connect.comments c where author_subject=$1 order by created_at desc limit 10000",[subject]],
     ["reactions","select to_jsonb(r) data from connect.reactions r where actor_subject=$1 order by created_at desc limit 20000",[subject]],
     ["messages","select to_jsonb(m) data from connect.messages m join connect.conversation_participants cp on cp.conversation_id=m.conversation_id where cp.participant_subject=$1 and cp.participant_state='active' order by m.created_at desc limit 20000",[subject]],
     ["notifications","select to_jsonb(n) data from connect.notifications n where recipient_subject=$1 order by created_at desc limit 20000",[subject]],
     ["follows","select to_jsonb(f) data from connect.follows f where follower_subject=$1 or followed_subject=$1 limit 20000",[subject]],
     ["stories","select to_jsonb(s) data from connect.stories s where owner_subject=$1 order by created_at desc limit 10000",[subject]],
     ["story_views","select to_jsonb(v) data from connect.story_views v where viewer_subject=$1 limit 20000",[subject]],
     ["collections","select to_jsonb(c) data from connect.content_collections c where owner_subject=$1",[subject]],
     ["creator","select to_jsonb(c) data from connect.creator_profiles c where creator_subject=$1",[subject]],
     ["creator_subscriptions","select to_jsonb(s) data from connect.creator_subscriptions s where subscriber_subject=$1 or creator_subject=$1 limit 10000",[subject]],
     ["creator_ledger","select to_jsonb(l) data from connect.creator_ledger_entries l where account_subject=$1 limit 20000",[subject]],
     ["devices","select to_jsonb(d)-'push_token_ciphertext' data from connect.device_installations d where profile_subject=$1",[subject]],
     ["external_accounts","select to_jsonb(x) data from connect.external_identity_links x where profile_subject=$1",[subject]],
     ["analytics_events","select to_jsonb(a) data from connect.analytics_events a where actor_subject=$1 and occurred_at>now()-interval '90 days' limit 20000",[subject]]
    ] as Array<[string,string,unknown[]]>;
    const bundle:Record<string,unknown[]>={};
    for(const [name,sql,params] of queries){const r=await pool.query(sql,params);bundle[name]=r.rows.map(x=>x.data);}
    if(!["json","csv"].includes(job.export_format))throw new Error("Unsupported export format.");
    const raw=job.export_format==="json"?Buffer.from(JSON.stringify({format:"barkalmo-connect-export-v1",generatedAt:new Date().toISOString(),data:bundle},null,2)):
     Buffer.from(["record_type,record_json",...Object.entries(bundle).flatMap(([name,rows])=>rows.map(row=>csv(name)+","+csv(row)))].join("\n"));
    if(raw.byteLength>20*1024*1024)throw new Error("Export exceeds the 20 MB secure download limit. Request a narrower export.");
    const checksum=createHash("sha256").update(raw).digest("hex"),mime=job.export_format==="json"?"application/json":"text/csv",filename="barkalmo-connect-export-"+job.id+"."+job.export_format,objectKey="exports/"+job.profile_subject+"/"+job.id+"."+job.export_format;
    const signed=createS3PresignedUrl({method:"PUT",objectKey,contentType:mime,expiresSeconds:300});
    const uploaded=await fetch(signed.url,{method:"PUT",headers:{"Content-Type":mime},body:raw});
    if(!uploaded.ok)throw new Error("Private export object upload failed");
    await pool.query(`update connect.data_export_requests set status='ready',private_object_key=$2,result_payload=null,result_mime=$3,result_filename=$4,result_checksum=$5,result_bytes=$6,completed_at=now(),expires_at=now()+interval '24 hours',processing_started_at=null,last_error=null where id=$1`,[job.id,objectKey,mime,filename,checksum,raw.byteLength]);
    completed++;
   }catch(e){await pool.query("update connect.data_export_requests set status='failed',processing_started_at=null,last_error=$2 where id=$1",[job.id,(e instanceof Error?e.message:"Export failed").slice(0,500)]);failed++;}
  }
  return NextResponse.json({claimed:jobs.rowCount,completed,failed,expired});
 }catch{return NextResponse.json({error:"Export worker could not run."},{status:503});}
}
