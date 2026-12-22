import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Ctx={params:Promise<{subscriptionId:string}>};
export async function DELETE(req:NextRequest,ctx:Ctx){
 const fail=(m:string,s:number)=>NextResponse.json({error:m},{status:s,headers:{"Cache-Control":"no-store",Vary:"Cookie, Origin"}});
 if(req.headers.get("origin")!==req.nextUrl.origin)return fail("Subscription changes must originate from Connect.",403);
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return fail("Sign in first.",401);
 const {subscriptionId}=await ctx.params;if(!/^[0-9a-f-]{36}$/i.test(subscriptionId))return fail("Subscription ID is invalid.",400);
 const base=process.env.BARKALMO_PAYMENT_API_URL,token=process.env.BARKALMO_PAYMENT_SERVICE_TOKEN;if(!base||!token)return fail("Central Barkalmo Payments is not configured. Your subscription was not changed.",503);
 try{
  const r=await getConnectPool().query("select id,provider_reference from connect.creator_subscriptions where id=$1::uuid and subscriber_subject=$2 and status='active'",[subscriptionId,u.centralSubject]);if(!r.rowCount)return fail("Active subscription not found.",404);
  const response=await fetch(new URL("/v1/connect/creator-subscriptions/cancel",base),{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({subscriptionId,subscriberSubject:u.centralSubject,providerReference:r.rows[0].provider_reference})});
  if(!response.ok)return fail("Central Payments could not cancel the recurring subscription.",503);
  await getConnectPool().query("update connect.creator_subscriptions set status='cancelled',updated_at=now() where id=$1::uuid and subscriber_subject=$2",[subscriptionId,u.centralSubject]);
  return NextResponse.json({cancelled:true});
 }catch{return fail("Subscription cancellation failed.",503);}
}
