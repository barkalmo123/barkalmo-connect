import {NextRequest,NextResponse} from "next/server";
import {createHmac,timingSafeEqual} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 const secret=process.env.CONNECT_CREATOR_PAYMENT_WEBHOOK_SECRET||"",signature=req.headers.get("x-barkalmo-signature")||"",timestamp=req.headers.get("x-barkalmo-timestamp")||"";
 const raw=await req.text();if(!secret||!signature||!/^\d{10}$/.test(timestamp)||Math.abs(Date.now()/1000-Number(timestamp))>300)return NextResponse.json({error:"Unauthorized"},{status:401});
 const expected=createHmac("sha256",secret).update(timestamp+"."+raw).digest("hex");
 const a=Buffer.from(signature),b=Buffer.from(expected);if(a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:"Invalid signature"},{status:401});
 let event:{event?:string;subscriptionId?:string;paymentReference?:string;amountMinor?:number;currency?:string;payoutRequestId?:string};try{event=JSON.parse(raw);}catch{return NextResponse.json({error:"Invalid event body"},{status:400});}
 if(!["creator.subscription.paid","creator.subscription.failed","creator.subscription.refunded","creator.payout.paid","creator.payout.failed"].includes(event.event||""))return NextResponse.json({error:"Unsupported event"},{status:400});
 const pool=getConnectPool();
 try{
  if(event.subscriptionId){
   const status=event.event==="creator.subscription.paid"?"confirmed":event.event==="creator.subscription.refunded"?"reversed":"failed";
   if(event.event==="creator.subscription.paid"&&event.paymentReference){
    const key="subscription-payment:"+event.paymentReference;
    const pending=await pool.query("update connect.creator_ledger_entries set status='confirmed',provider_reference=$2,idempotency_key=$3,settled_at=now() where metadata->>'subscriptionId'=$1 and status='pending' returning id",[event.subscriptionId,event.paymentReference,key]);
    if(!pending.rowCount){
     const sub=await pool.query("select creator_subject,amount_minor,currency,subscriber_subject from connect.creator_subscriptions where id=$1::uuid",[event.subscriptionId]);
     if(sub.rowCount)await pool.query("insert into connect.creator_ledger_entries(creator_subject,account_subject,entry_type,status,amount_minor,currency,idempotency_key,provider_reference,settled_at,metadata) values($1,$2,'subscription','confirmed',$3,$4,$5,$6,now(),$7::jsonb) on conflict(idempotency_key) do nothing",[sub.rows[0].creator_subject,sub.rows[0].subscriber_subject,Number(event.amountMinor||sub.rows[0].amount_minor),event.currency||sub.rows[0].currency,key,event.paymentReference,JSON.stringify({subscriptionId:event.subscriptionId,recurring:true})]);
    }
   }else if(event.event==="creator.subscription.refunded"&&event.paymentReference){
    await pool.query("update connect.creator_ledger_entries set status='reversed' where metadata->>'subscriptionId'=$1 and provider_reference=$2 and status='confirmed'",[event.subscriptionId,event.paymentReference]);
   }else{
    await pool.query("update connect.creator_ledger_entries set status=$2,provider_reference=$3 where metadata->>'subscriptionId'=$1 and status='pending'",[event.subscriptionId,status,event.paymentReference||null]);
   }
   await pool.query("update connect.creator_subscriptions set status=$2,updated_at=now(),provider_reference=coalesce($3,provider_reference) where id=$1::uuid",[event.subscriptionId,event.event==="creator.subscription.paid"?"active":event.event==="creator.subscription.refunded"?"refunded":"cancelled",event.paymentReference||null]);
  }
  if(event.payoutRequestId){
   const payout=await pool.query("update connect.creator_payout_requests set status=$2,settled_at=case when $2='paid' then now() else settled_at end where id=$1::uuid returning creator_subject,amount_minor,currency",[event.payoutRequestId,event.event==="creator.payout.paid"?"paid":"failed"]);
   if(payout.rowCount&&event.event==="creator.payout.paid"){
    const row=payout.rows[0];
    await pool.query(`insert into connect.creator_ledger_entries(creator_subject,entry_type,status,amount_minor,currency,idempotency_key,provider_reference,metadata)
     values($1,'payout','confirmed',$2,$3,$4,$5,$6::jsonb) on conflict(idempotency_key) do nothing`,[row.creator_subject,row.amount_minor,row.currency,"payout-"+event.payoutRequestId,event.paymentReference||null,JSON.stringify({payoutRequestId:event.payoutRequestId})]);
   }
  }
  return NextResponse.json({received:true});
 }catch{return NextResponse.json({error:"Payment event could not be reconciled."},{status:503});}
}
