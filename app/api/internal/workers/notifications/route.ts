import {NextRequest,NextResponse} from "next/server";
import {timingSafeEqual,createDecipheriv} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
function authorized(req:NextRequest){const a=req.headers.get("authorization")||"",secret=process.env.CONNECT_WORKER_SECRET||"";if(!secret||!a.startsWith("Bearer "))return false;const x=Buffer.from(a.slice(7)),y=Buffer.from(secret);return x.length===y.length&&timingSafeEqual(x,y);}
export async function POST(req:NextRequest){
 if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 const pool=getConnectPool();let sent=0,failed=0,skipped=0;
 try{
  const jobs=await pool.query(`with picked as (
   select id from connect.notification_outbox where ((status in ('queued','retry')) or (status='processing' and locked_at<now()-interval '5 minutes')) and scheduled_at<=now()
    and attempts<8
   order by scheduled_at,created_at for update skip locked limit 30
  ) update connect.notification_outbox n set status='processing',locked_at=now(),attempts=attempts+1
   from picked where n.id=picked.id returning n.*`);
  for(const job of jobs.rows){
   try{
    if(job.channel==="email"){
     const apiKey=process.env.RESEND_API_KEY,from=process.env.CONNECT_FROM_EMAIL||"Barkalmo Connect <no-reply@barkalmo.co.ke>";
     if(!apiKey)throw new Error("RESEND_API_KEY is not configured");
     const accountUrl=process.env.BARKALMO_ACCOUNT_API_URL,accountSecret=process.env.BARKALMO_ACCOUNT_SERVICE_TOKEN;
     if(!accountUrl||!accountSecret)throw new Error("Central Account email resolver is not configured");
     const recipientResponse=await fetch(new URL("/v1/internal/accounts/resolve-email",accountUrl),{method:"POST",headers:{Authorization:"Bearer "+accountSecret,"Content-Type":"application/json"},body:JSON.stringify({centralSubject:job.recipient_subject})});
     const recipient=await recipientResponse.json().catch(()=>({})),to=typeof recipient.email==="string"?recipient.email:"";if(!recipientResponse.ok||!to)throw new Error("Central Account could not resolve a verified email address");
     const p=job.payload||{},subject=String(p.subject||"Barkalmo Connect notification").slice(0,180),html=String(p.html||"").slice(0,12000),text=String(p.text||"").slice(0,12000);
     if(!html&&!text)throw new Error("Notification body is empty");
     const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({from,to,subject,html:html||undefined,text:text||undefined})});
     const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error("Resend rejected the message");
     await pool.query("update connect.notification_outbox set status='sent',sent_at=now(),locked_at=null,provider_reference=$2,last_error=null where id=$1",[job.id,data.id||null]);sent++;
    }else{
     const url=process.env.CONNECT_PUSH_GATEWAY_URL,key=process.env.CONNECT_PUSH_GATEWAY_SECRET;
     if(!url||!key){await pool.query("update connect.notification_outbox set status='retry',locked_at=null,last_error='Push gateway is not configured',scheduled_at=now()+interval '15 minutes' where id=$1",[job.id]);skipped++;continue;}
     const rawKey=process.env.CONNECT_DEVICE_DATA_KEY||"",deviceKey=/^[0-9a-f]{64}$/i.test(rawKey)?Buffer.from(rawKey,"hex"):Buffer.from(rawKey,"base64");if(deviceKey.length!==32)throw new Error("Device encryption key is not configured");
     const devices=await pool.query("select id,push_token_ciphertext from connect.device_installations where profile_subject=$1 and status='active' and push_token_ciphertext is not null",[job.recipient_subject]);
     if(!devices.rowCount)throw new Error("No active push endpoints");
     const subscriptions=devices.rows.map(x=>{const b=Buffer.from(x.push_token_ciphertext),dec=createDecipheriv("aes-256-gcm",deviceKey,b.subarray(0,12));dec.setAuthTag(b.subarray(12,28));return {id:x.id,subscription:JSON.parse(Buffer.concat([dec.update(b.subarray(28)),dec.final()]).toString("utf8"))};});
     const response=await fetch(url,{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({recipientSubject:job.recipient_subject,devices:subscriptions,payload:job.payload})});
     if(!response.ok)throw new Error("Push gateway rejected delivery");
     await pool.query("update connect.notification_outbox set status='sent',sent_at=now(),locked_at=null,last_error=null where id=$1",[job.id]);sent++;
    }
   }catch(e){const message=e instanceof Error?e.message:"Delivery failed";await pool.query("update connect.notification_outbox set status=case when attempts>=8 then 'failed' else 'retry' end,locked_at=null,last_error=$2,scheduled_at=now()+least(interval '6 hours',interval '2 minutes'*power(2,least(attempts,7))) where id=$1",[job.id,message.slice(0,500)]);failed++;}
  }
  return NextResponse.json({claimed:jobs.rowCount,sent,failed,skipped});
 }catch{return NextResponse.json({error:"Notification worker could not run."},{status:503});}
}
