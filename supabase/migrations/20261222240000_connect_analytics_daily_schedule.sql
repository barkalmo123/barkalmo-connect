create or replace function connect.aggregate_analytics_daily()
returns jsonb language plpgsql security definer set search_path=connect,pg_temp as $$
declare profile_count integer; resource_count integer; platform_count integer; removed_count integer;
begin
 insert into connect.analytics_daily_rollups(scope_type,scope_id,metric_key,metric_day,metric_value,sample_size,privacy_threshold)
 select 'profile',actor_subject,event_name,(now()-interval '1 day')::date,count(*)::numeric,count(*)::int,10
 from connect.analytics_events
 where actor_subject is not null and occurred_at>=date_trunc('day',now())-interval '1 day' and occurred_at<date_trunc('day',now())
 group by actor_subject,event_name
 on conflict(scope_type,scope_id,metric_key,metric_day) do update
 set metric_value=excluded.metric_value,sample_size=excluded.sample_size;
 get diagnostics profile_count=row_count;
 insert into connect.analytics_daily_rollups(scope_type,scope_id,metric_key,metric_day,metric_value,sample_size,privacy_threshold)
 select target_type,target_id,event_name,(now()-interval '1 day')::date,count(*)::numeric,count(distinct actor_subject)::int,10
 from connect.analytics_events
 where target_type in ('creator','business','community','event','profile') and target_id is not null
   and occurred_at>=date_trunc('day',now())-interval '1 day' and occurred_at<date_trunc('day',now())
 group by target_type,target_id,event_name
 on conflict(scope_type,scope_id,metric_key,metric_day) do update
 set metric_value=excluded.metric_value,sample_size=excluded.sample_size;
 get diagnostics resource_count=row_count;
 insert into connect.analytics_daily_rollups(scope_type,scope_id,metric_key,metric_day,metric_value,sample_size,privacy_threshold)
 select 'platform','platform',event_name,(now()-interval '1 day')::date,count(*)::numeric,count(distinct actor_subject)::int,10
 from connect.analytics_events
 where occurred_at>=date_trunc('day',now())-interval '1 day' and occurred_at<date_trunc('day',now())
 group by event_name
 on conflict(scope_type,scope_id,metric_key,metric_day) do update
 set metric_value=excluded.metric_value,sample_size=excluded.sample_size;
 get diagnostics platform_count=row_count;
 delete from connect.analytics_events where occurred_at<now()-interval '90 days';
 get diagnostics removed_count=row_count;
 return jsonb_build_object('profileMetrics',profile_count,'resourceMetrics',resource_count,'platformMetrics',platform_count,'prunedEvents',removed_count);
end $$;
revoke all on function connect.aggregate_analytics_daily() from public,anon,authenticated;
grant execute on function connect.aggregate_analytics_daily() to service_role;
do $do$ begin if to_regnamespace('cron') is not null then execute $job$select cron.schedule('connect-analytics-daily','15 0 * * *','select connect.aggregate_analytics_daily();')$job$; end if; end $do$;
