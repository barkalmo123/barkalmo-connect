create table connect.federation_delivery_log (
 activity_id text not null references connect.federation_outbox(activity_id) on delete cascade,
 remote_actor_id uuid not null references connect.federation_remote_actors on delete cascade,
 delivered_at timestamptz not null default now(),
 primary key(activity_id,remote_actor_id)
);
alter table connect.federation_delivery_log enable row level security;
revoke all on connect.federation_delivery_log from public,anon,authenticated;
grant select,insert,delete on connect.federation_delivery_log to service_role;
