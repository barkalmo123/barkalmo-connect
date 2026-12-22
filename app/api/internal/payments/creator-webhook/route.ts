import {NextRequest,NextResponse} from "next/server";
import {createHmac,timingSafeEqual} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(req:NextRequest){
 const secret=process.env.CONNECT_CREATOR_PAYMENT_WEBHOOK_SECRET||"",signature=req.headers.get("x-barkalmo-signature")||"";
 const raw=await req.text();if(!secret||!signature)return NextResponse.json({error:"Unauthorized"},{status:401});
 const expected=createHmac("sha256",secret).update(raw).digest("hex");
 const a=Buffer.from(signature),b=Buffer.from(expected);if(a.length!==b.length||!timingSafeEqual(a,b))return NextResponse.json({error:"Invalid signature"},{status:401});
 const event=JSON.parse(raw) as {event?:string;subscriptionId?:string;paymentReference?:string;amountMinor?:number;currency?:string;payoutRequestId?:string};
 if(!["creator.subscription.paid","creator.subscription.failed","creator.subscription.refunded","creator.payout.paid","creator.payout.failed"].includes(event.event||""))return NextResponse.json({error:"Unsupported event"},{status:400});
 const pool=getConnectPool();
 try{
  if(event.subscriptionId){
   const status=event.event==="creator.subscription.paid"?"confirmed":event.event==="creator.subscription.refunded"?"reversed":"failed";
   await pool.query("update connect.creator_ledger_entries set status=$2,provider_reference=$3,settled_at=case when $2='confirmed' then now() else settled_at end where metadata->>'subscriptionId'=$1",[event.subscriptionId,status,event.paymentReference||null]);
   await pool.query("update connect.creator_subscriptions set status=$2,updated_at=now(),provider_reference=coalesce($3,provider_reference) where id=$1::uuid",[event.subscriptionId,event.event==="creator.subscription.paid"?"active":event.event==="creator.subscription.refunded"?"refunded":"cancelled",event.paymentReference||null]);
  }
  if(event.payoutRequestId)await pool.query("update connect.creator_payout_requests set status=$2,settled_at=case when $2='paid' then now() else settled_at end where id=$1::uuid",[event.payoutRequestId,event.event==="creator.payout.paid"?"paid":"failed"]);
  return NextResponse.json({received:true});
 }catch{return NextResponse.json({error:"Payment event could not be reconciled."},{status:503});}
}
