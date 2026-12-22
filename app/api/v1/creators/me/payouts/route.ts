import {NextRequest,NextResponse} from "next/server";
import {randomUUID} from "node:crypto";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return NextResponse.json({error:"Sign in first."},{status:401});
 try{const r=await getConnectPool().query("select id,amount_minor as \"amountMinor\",currency,status,requested_at as \"requestedAt\",settled_at as \"settledAt\" from connect.creator_payout_requests where creator_subject=$1 order by requested_at desc limit 50",[u.centralSubject]);return NextResponse.json({payouts:r.rows},{headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"Payout history unavailable."},{status:503});}
}
export async function POST(req:NextRequest){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(req.headers.get("origin")!==req.nextUrl.origin)return fail("Payout requests must originate from Connect.",403);
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return fail("Sign in first.",401);
 const base=process.env.BARKALMO_PAYMENT_API_URL,token=process.env.BARKALMO_PAYMENT_SERVICE_TOKEN;if(!base||!token)return fail("Central Barkalmo Payments is not configured. No payout has been initiated.",503);
 const b=await req.json().catch(()=>null) as Record<string,unknown>|null,amount=Number(b?.amountMinor),currency=typeof b?.currency==="string"?b.currency.toUpperCase():"KES";
 if(!Number.isSafeInteger(amount)||amount<100||! /^[A-Z]{3}$/.test(currency)||Object.keys(b||{}).some(k=>!["amountMinor","currency"].includes(k)))return fail("Payout amount is invalid.",400);
 const key=randomUUID(),pool=getConnectPool();
 try{
  const creator=await pool.query("select 1 from connect.creator_profiles where creator_subject=$1 and monetization_state='enabled'",[u.centralSubject]);if(!creator.rowCount)return fail("Creator payouts are not enabled for this account.",403);
  const bal=await pool.query(`select (coalesce(sum(case when status='confirmed' and entry_type in ('subscription','tip','sale','sponsorship','adjustment') then amount_minor when status='confirmed' and entry_type in ('platform_fee','refund','payout') then -amount_minor else 0 end),0)-coalesce((select sum(amount_minor) from connect.creator_payout_requests where creator_subject=$1 and currency=$2 and status in ('requested','review','processing')),0))::bigint available from connect.creator_ledger_entries where creator_subject=$1 and currency=$2`,[u.centralSubject,currency]);
  if(amount>Number(bal.rows[0].available))return fail("Requested payout exceeds the available settled creator balance.",409);
  const r=await pool.query("insert into connect.creator_payout_requests(creator_subject,amount_minor,currency,idempotency_key) values($1,$2,$3,$4) returning id",[u.centralSubject,amount,currency,key]);
  const id=r.rows[0].id;
  const response=await fetch(new URL("/v1/connect/creator-payouts",base),{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json","Idempotency-Key":key},body:JSON.stringify({module:"connect",payoutRequestId:id,creatorSubject:u.centralSubject,amountMinor:amount,currency})});
  const data=await response.json().catch(()=>({}));if(!response.ok||typeof data.reference!=="string")throw new Error("Central payment service did not accept the payout request.");
  await pool.query("update connect.creator_payout_requests set status='review',central_payment_reference=$2 where id=$1",[id,data.reference]);
  return NextResponse.json({payoutRequestId:id,status:"review",reference:data.reference},{status:202,headers:{"Cache-Control":"no-store"}});
 }catch(e){return fail(e instanceof Error?e.message:"Payout request could not be submitted.",503);}
}
