-- Connect live peer signaling and explainable recommendation ranking.
-- Media remains peer-to-peer; configure TURN for reliable cross-network calls.
create table connect.live_room_signals (
  id bigserial primary key,
  room_id uuid not null references connect.live_rooms on delete cascade,
  sender_subject text not null references connect.profiles on delete cascade,
  recipient_subject text not null references connect.profiles on delete cascade,
  signal_type text not null check(signal_type in ('offer','answer','ice-candidate','hangup')),
  payload jsonb not null default '{}'::jsonb check(pg_column_size(payload)<=65536),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '10 minutes',
  check(sender_subject<>recipient_subject)
);
create index live_room_signals_poll_idx on connect.live_room_signals(room_id,recipient_subject,id) where expires_at>now();
alter table connect.live_room_signals enable row level security;
revoke all on connect.live_room_signals from anon,authenticated;
grant select,insert,delete on connect.live_room_signals to service_role;
grant usage,select on sequence connect.live_room_signals_id_seq to service_role;

create table connect.recommendation_impressions (
  id bigserial primary key,
  profile_subject text not null references connect.profiles on delete cascade,
  target_type text not null check(target_type in ('post','profile','community','page','video','event')),
  target_id text not null check(length(target_id) between 1 and 255),
  surface text not null default 'for_you' check(surface in ('for_you','discover','topic','video')),
  rank_position integer not null check(rank_position between 1 and 500),
  score numeric(12,6) not null,
  model_version text not null default 'connect-rank-v1',
  created_at timestamptz not null default now()
);
create index recommendation_impressions_profile_recent_idx on connect.recommendation_impressions(profile_subject,created_at desc);
create index recommendation_impressions_target_recent_idx on connect.recommendation_impressions(target_type,target_id,created_at desc);
alter table connect.recommendation_impressions enable row level security;
revoke all on connect.recommendation_impressions from anon,authenticated;
grant select,insert on connect.recommendation_impressions to service_role;
grant usage,select on sequence connect.recommendation_impressions_id_seq to service_role;

create table connect.recommendation_rank_config (
  config_key text primary key,
  config_value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
alter table connect.recommendation_rank_config enable row level security;
revoke all on connect.recommendation_rank_config from anon,authenticated;
grant select,insert,update on connect.recommendation_rank_config to service_role;
insert into connect.recommendation_rank_config(config_key,config_value) values
 ('connect-rank-v1','{"freshness":0.30,"affinity":0.24,"engagement":0.20,"topic":0.16,"quality":0.10,"negative_feedback_penalty":1.0,"diversity_author_cap":3}')
on conflict(config_key) do nothing;

create or replace function connect.prune_live_room_signals()
returns integer language plpgsql security definer set search_path=connect,pg_temp as $$
declare removed integer;
begin
 delete from connect.live_room_signals where expires_at<now();
 get diagnostics removed=row_count;
 return removed;
end $$;
revoke all on function connect.prune_live_room_signals() from public,anon,authenticated;
grant execute on function connect.prune_live_room_signals() to service_role;
