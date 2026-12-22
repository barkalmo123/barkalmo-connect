import {NextRequest,NextResponse} from "next/server";
import {getConnectSessionCookieName,openConnectSession} from "@/lib/identity/session";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function GET(req:NextRequest){
 const u=openConnectSession(req.cookies.get(getConnectSessionCookieName())?.value);if(!u)return NextResponse.json({error:"Sign in first."},{status:401});
 try{
  const pool=getConnectPool(),profile=await pool.query("select monetization_state as state from connect.creator_profiles where creator_subject=$1",[u.centralSubject]);if(!profile.rowCount)return NextResponse.json({error:"Creator profile not found."},{status:404});
  const [entries,balance]=await Promise.all([
   pool.query("select id,entry_type as \"entryType\",status,amount_minor as \"amountMinor\",currency,created_at as \"createdAt\",settled_at as \"settledAt\" from connect.creator_ledger_entries where creator_subject=$1 order by created_at desc limit 100",[u.centralSubject]),
   pool.query(`select currency,(coalesce(sum(case when status='confirmed' and entry_type in ('subscription','tip','sale','sponsorship','adjustment') then amount_minor when status='confirmed' and entry_type in ('platform_fee','refund','payout') then -amount_minor else 0 end),0)-coalesce((select sum(amount_minor) from connect.creator_payout_requests p where p.creator_subject=$1 and p.status in ('requested','review','processing') and p.currency=l.currency),0))::bigint available_minor from connect.creator_ledger_entries l where creator_subject=$1 group by currency`,[u.centralSubject])
  ]);
  return NextResponse.json({state:profile.rows[0].state,entries:entries.rows,balances:balance.rows},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Creator ledger is unavailable."},{status:503});}
}
