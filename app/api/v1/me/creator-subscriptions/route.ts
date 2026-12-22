import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return NextResponse.json({error:"Sign in first."},{status:401});
 try{const r=await getConnectPool().query(`select s.id,s.status,s.amount_minor as "amountMinor",s.currency,s.billing_interval as "billingInterval",s.provider_reference as "providerReference",s.created_at as "createdAt",c.public_name as "creatorName",p.handle as "creatorHandle"
  from connect.creator_subscriptions s join connect.creator_profiles c on c.creator_subject=s.creator_subject join connect.profiles p on p.central_subject=s.creator_subject
  where s.subscriber_subject=$1 order by s.created_at desc limit 100`,[u.centralSubject]);return NextResponse.json({subscriptions:r.rows},{headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({error:"Your creator subscriptions are unavailable."},{status:503});}
}
