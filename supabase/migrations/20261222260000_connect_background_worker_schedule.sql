-- Background workers share the existing Connect Supabase pg_cron capacity.
-- The bearer secret must be added to Supabase Vault as connect_worker_secret and
-- match CONNECT_WORKER_SECRET in the Connect service environment.
create or replace function connect.dispatch_connect_workers()
returns void language plpgsql security definer set search_path=connect,pg_temp as $$
declare worker_secret text;
begin
 if to_regnamespace('vault') is null or to_regnamespace('net') is null then return; end if;
 select decrypted_secret into worker_secret from vault.decrypted_secrets where name='connect_worker_secret' limit 1;
 if worker_secret is null or length(worker_secret)<32 then return; end if;
 perform net.http_post(url:='https://barkalmo-connect.onrender.com/api/internal/workers/notifications',
  headers:=jsonb_build_object('Authorization','Bearer '||worker_secret,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=5000);
 perform net.http_post(url:='https://barkalmo-connect.onrender.com/api/internal/workers/exports',
  headers:=jsonb_build_object('Authorization','Bearer '||worker_secret,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=5000);
 perform net.http_post(url:='https://barkalmo-connect.onrender.com/api/internal/workers/transcoding',
  headers:=jsonb_build_object('Authorization','Bearer '||worker_secret,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=5000);
 perform net.http_post(url:='https://barkalmo-connect.onrender.com/api/internal/workers/federation',
  headers:=jsonb_build_object('Authorization','Bearer '||worker_secret,'Content-Type','application/json'),body:='{}'::jsonb,timeout_milliseconds:=5000);
end $$;
revoke all on function connect.dispatch_connect_workers() from public,anon,authenticated;
grant execute on function connect.dispatch_connect_workers() to service_role;
do $do$ begin if to_regnamespace('cron') is not null then execute $job$select cron.schedule('connect-background-workers','*/5 * * * *','select connect.dispatch_connect_workers();')$job$; end if; end $do$;
