import {NextRequest,NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{creatorSubject:string}>};
export async function POST(req:NextRequest,ctx:Ctx){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(req.headers.get("origin")!==req.nextUrl.origin)return fail("Subscription requests must originate from Connect.",403);
 const user=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!user)return fail("Sign in first.",401);
 const base=process.env.BARKALMO_PAYMENT_API_URL,token=process.env.BARKALMO_PAYMENT_SERVICE_TOKEN;
 if(!base||!token)return fail("Central Barkalmo Payments is not connected yet. No charge has been made.",503);
 const {creatorSubject}=await ctx.params;if(!creatorSubject||creatorSubject.length>255||creatorSubject===user.centralSubject)return fail("Creator account is invalid.",400);
 const b=await req.json().catch(()=>null) as Record<string,unknown>|null;
 const amount=Number(b?.amountMinor),currency=typeof b?.currency==="string"?b.currency.toUpperCase():"KES",interval=typeof b?.billingInterval==="string"?b.billingInterval:"monthly";
 if(!Number.isSafeInteger(amount)||amount<100||amount>100000000||! /^[A-Z]{3}$/.test(currency)||!["weekly","monthly","yearly"].includes(interval)||Object.keys(b||{}).some(k=>!["amountMinor","currency","billingInterval"].includes(k)))return fail("Subscription amount or billing terms are invalid.",400);
 const pool=getConnectPool(),proposedSubscriptionId=randomUUID(),idempotencyKey=randomUUID();let subscriptionId:string=proposedSubscriptionId,reused=false;
 try{
  const creator=await pool.query("select public_name from connect.creator_profiles where creator_subject=$1 and monetization_state='enabled'",[creatorSubject]);
  if(!creator.rowCount)return fail("Creator subscriptions are not enabled for this account.",404);
  const saved=await pool.query(`insert into connect.creator_subscriptions(id,creator_subject,subscriber_subject,status,amount_minor,currency,billing_interval)
   values($1,$2,$3,'pending',$4,$5,$6) on conflict(creator_subject,subscriber_subject) do update set status='pending',amount_minor=excluded.amount_minor,currency=excluded.currency,billing_interval=excluded.billing_interval,updated_at=now()
   where connect.creator_subscriptions.status in ('cancelled','expired','refunded') returning id`,[subscriptionId,creatorSubject,user.centralSubject,amount,currency,interval]);
  if(!saved.rowCount)return fail("You already have an active or pending subscription to this creator.",409);
  subscriptionId=String(saved.rows[0].id);reused=subscriptionId!==proposedSubscriptionId;
  await pool.query(`insert into connect.creator_ledger_entries(creator_subject,account_subject,entry_type,status,amount_minor,currency,idempotency_key,metadata)
   values($1,$2,'subscription','pending',$3,$4,$5,$6::jsonb)`,[creatorSubject,user.centralSubject,amount,currency,idempotencyKey,JSON.stringify({subscriptionId})]);
  const response=await fetch(new URL("/v1/connect/creator-subscriptions/checkout",base),{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json","Idempotency-Key":idempotencyKey},body:JSON.stringify({module:"connect",subscriptionId,creatorSubject,subscriberSubject:user.centralSubject,amountMinor:amount,currency,billingInterval:interval,returnUrl:new URL("/subscriptions?subscription=complete",req.nextUrl.origin).toString()})});
  const data=await response.json().catch(()=>({}));
  if(!response.ok||typeof data.checkoutUrl!=="string"||typeof data.reference!=="string"||new URL(data.checkoutUrl).protocol!=="https:")throw new Error("Central payment service did not return a valid secure checkout session.");
  await pool.query("update connect.creator_subscriptions set provider_reference=$2,updated_at=now() where id=$1",[subscriptionId,data.reference]);
  return NextResponse.json({subscriptionId,checkoutUrl:data.checkoutUrl,reference:data.reference},{status:201,headers:{"Cache-Control":"no-store"}});
 }catch(e){
  await pool.query("delete from connect.creator_ledger_entries where idempotency_key=$1",[idempotencyKey]).catch(()=>{});
  if(reused)await pool.query("update connect.creator_subscriptions set status='cancelled',provider_reference=null,updated_at=now() where id=$1 and status='pending'",[subscriptionId]).catch(()=>{});else await pool.query("delete from connect.creator_subscriptions where id=$1 and status='pending'",[subscriptionId]).catch(()=>{});
  return fail(e instanceof Error?e.message:"Central payment service is unavailable.",503);
 }
}
