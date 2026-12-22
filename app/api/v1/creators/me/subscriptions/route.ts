import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return NextResponse.json({error:"Sign in first."},{status:401});
 try{
  const pool=getConnectPool(),creator=await pool.query("select 1 from connect.creator_profiles where creator_subject=$1",[u.centralSubject]);if(!creator.rowCount)return NextResponse.json({error:"Creator profile not found."},{status:404});
  const r=await pool.query(`select id,status,amount_minor as "amountMinor",currency,billing_interval as "billingInterval",created_at as "createdAt"
   from connect.creator_subscriptions where creator_subject=$1 order by created_at desc limit 100`,[u.centralSubject]);
  return NextResponse.json({subscriptions:r.rows,activeCount:r.rows.filter(x=>x.status==="active").length},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Creator subscription list unavailable."},{status:503});}
}
