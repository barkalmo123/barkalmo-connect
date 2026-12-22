import {NextRequest,NextResponse} from "next/server";
import {createHash,createSign,timingSafeEqual} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
function authorized(req:NextRequest){const a=req.headers.get("authorization")||"",s=process.env.CONNECT_WORKER_SECRET||"";if(!s||!a.startsWith("Bearer "))return false;const x=Buffer.from(a.slice(7)),y=Buffer.from(s);return x.length===y.length&&timingSafeEqual(x,y);}
export async function POST(req:NextRequest){
 if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const privateKey=process.env.CONNECT_FEDERATION_PRIVATE_KEY,keyId=process.env.CONNECT_FEDERATION_KEY_ID;
 if(!privateKey||!keyId)return NextResponse.json({error:"Federation signing keys are not configured. Outbound delivery remains queued."},{status:503});
 const pool=getConnectPool();let delivered=0,failed=0;
 try{
  const jobs=await pool.query(`with picked as(select id from connect.federation_outbox where (status in ('queued','retry') and next_attempt_at<=now()) or (status='processing' and locked_at<now()-interval '5 minutes') order by created_at for update skip locked limit 10)
   update connect.federation_outbox f set status='processing',locked_at=now() from picked where f.id=picked.id returning f.id,f.activity_id,f.payload`);
  for(const job of jobs.rows){
   const actors=await pool.query(`select a.id,a.inbox_uri from connect.federation_remote_actors a where a.trust_state='trusted' and not exists(select 1 from connect.federation_delivery_log l where l.activity_id=$1 and l.remote_actor_id=a.id)`,[job.activity_id]);
   if(!actors.rowCount){await pool.query("update connect.federation_outbox set status='retry',locked_at=null,last_error='No trusted remote actors are configured',next_attempt_at=now()+interval '15 minutes' where id=$1",[job.id]);continue;}
   let errors=0;
   for(const actor of actors.rows){
    try{
     const url=new URL(actor.inbox_uri),body=JSON.stringify(job.payload),date=new Date().toUTCString(),digest="SHA-256="+createHash("sha256").update(body).digest("base64"),path=url.pathname+url.search;
     const canonical="(request-target): post "+path+"\nhost: "+url.host+"\ndate: "+date+"\ndigest: "+digest,signer=createSign("RSA-SHA256");signer.update(canonical);signer.end();const signature=signer.sign(privateKey,"base64");
     const response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/activity+json",Host:url.host,Date:date,Digest:digest,Signature:'keyId="'+keyId+'",algorithm="rsa-sha256",headers="(request-target) host date digest",signature="'+signature+'"'},body,signal:AbortSignal.timeout(10000)});
     if(!response.ok)throw new Error("Remote inbox rejected delivery");
     await pool.query("insert into connect.federation_delivery_log(activity_id,remote_actor_id) values($1,$2) on conflict do nothing",[job.activity_id,actor.id]);delivered++;
    }catch{errors++;failed++;}
   }
   const pending=await pool.query("select count(*)::int n from connect.federation_remote_actors a where a.trust_state='trusted' and not exists(select 1 from connect.federation_delivery_log l where l.activity_id=$1 and l.remote_actor_id=a.id)",[job.activity_id]);
   await pool.query("update connect.federation_outbox set status=$2,locked_at=null,attempts=attempts+1,next_attempt_at=now()+interval '15 minutes',last_error=$3 where id=$1",[job.id,pending.rows[0].n===0?"sent":"retry",errors?"One or more remote inboxes failed":null]);
  }
  return NextResponse.json({claimed:jobs.rowCount,delivered,failed});
 }catch{return NextResponse.json({error:"Federation delivery worker failed."},{status:503});}
}
