import {NextRequest,NextResponse} from "next/server";
import {timingSafeEqual} from "node:crypto";
import {getConnectPool} from "@/lib/server/connect-database";
export const runtime="nodejs";export const dynamic="force-dynamic";
function authorized(req:NextRequest){const a=req.headers.get("authorization")||"",secret=process.env.CONNECT_WORKER_SECRET||"";if(!secret||!a.startsWith("Bearer "))return false;const x=Buffer.from(a.slice(7)),y=Buffer.from(secret);return x.length===y.length&&timingSafeEqual(x,y);}
export async function POST(req:NextRequest){
 if(!authorized(req))return NextResponse.json({error:"Unauthorized"},{status:401});
 try{
  const client=await getConnectPool().connect();
  try{
   await client.query("begin");
   const result=await client.query(`with daily as (
    select actor_subject,event_name,count(*)::numeric value,count(distinct actor_subject)::int sample
    from connect.analytics_events where occurred_at>=current_date-interval '1 day' and occurred_at<current_date
    group by actor_subject,event_name
   ), profile_rows as (
    insert into connect.analytics_daily_rollups(scope_type,scope_id,metric_key,metric_day,metric_value,sample_size,privacy_threshold)
    select 'profile',actor_subject,event_name,current_date-1,value,sample,10 from daily where actor_subject is not null
    on conflict(scope_type,scope_id,metric_key,metric_day) do update set metric_value=excluded.metric_value,sample_size=excluded.sample_size
    returning 1
   ), platform_daily as (
    select event_name,count(*)::numeric value,count(distinct actor_subject)::int sample
    from connect.analytics_events where occurred_at>=current_date-interval '1 day' and occurred_at<current_date group by event_name
   ), platform_rows as (
    insert into connect.analytics_daily_rollups(scope_type,scope_id,metric_key,metric_day,metric_value,sample_size,privacy_threshold)
    select 'platform','platform',event_name,current_date-1,value,sample,10 from platform_daily
    on conflict(scope_type,scope_id,metric_key,metric_day) do update set metric_value=excluded.metric_value,sample_size=excluded.sample_size
    returning 1
   )
   select (select count(*) from profile_rows)::int profile_rows,(select count(*) from platform_rows)::int platform_rows`);
   await client.query("delete from connect.analytics_events where occurred_at<now()-interval '90 days'");
   await client.query("commit");
   return NextResponse.json({ok:true,...result.rows[0]});
  }catch(e){await client.query("rollback");throw e;}finally{client.release();}
 }catch{return NextResponse.json({error:"Analytics aggregation failed."},{status:503});}
}
