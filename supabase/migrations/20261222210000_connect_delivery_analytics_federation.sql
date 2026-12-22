-- Operational queues and provider integration contracts for Connect 2.0.
create table connect.analytics_events (
 id uuid primary key default gen_random_uuid(),
 actor_subject text references connect.profiles on delete set null,
 event_name text not null check(event_name in ('feed_impression','post_open','reaction','comment','share','follow','profile_open','story_view','video_view','event_rsvp','message_sent','live_room_join')),
 target_type text check(target_type is null or target_type in ('post','profile','story','video','event','live_room','community','page','creator','business')),
 target_id text check(target_id is null or length(target_id)<=255),
 event_data jsonb not null default '{}'::jsonb check(pg_column_size(event_data)<=2048),
 occurred_at timestamptz not null default now()
);
create index analytics_events_day_idx on connect.analytics_events(occurred_at,event_name);
create index analytics_events_actor_idx on connect.analytics_events(actor_subject,occurred_at desc);
alter table connect.analytics_events enable row level security;
revoke all on connect.analytics_events from public,anon,authenticated;
grant select,insert,delete on connect.analytics_events to service_role;

create table connect.notification_outbox (
 id uuid primary key default gen_random_uuid(),
 recipient_subject text not null references connect.profiles on delete cascade,
 channel text not null check(channel in ('email','push')),
 template_key text not null check(length(template_key) between 2 and 80),
 payload jsonb not null default '{}'::jsonb check(pg_column_size(payload)<=8192),
 status text not null default 'queued' check(status in ('queued','processing','sent','retry','failed','cancelled')),
 attempts integer not null default 0 check(attempts between 0 and 20),
 scheduled_at timestamptz not null default now(),
 locked_at timestamptz,
 last_error text,
 provider_reference text,
 created_at timestamptz not null default now(),
 sent_at timestamptz
);
create index notification_outbox_ready_idx on connect.notification_outbox(scheduled_at,created_at) where status in ('queued','retry');
alter table connect.notification_outbox enable row level security;
revoke all on connect.notification_outbox from public,anon,authenticated;
grant select,insert,update,delete on connect.notification_outbox to service_role;

create table connect.media_transcode_jobs (
 id uuid primary key default gen_random_uuid(),
 media_id text not null check(length(media_id) between 1 and 255),
 owner_subject text not null references connect.profiles on delete cascade,
 source_object_key text not null,
 output_profile text not null default 'adaptive-hls' check(output_profile in ('adaptive-hls','mp4-720p','mp4-1080p','thumbnail')),
 status text not null default 'queued' check(status in ('queued','processing','ready','failed','cancelled')),
 provider_job_id text,
 output_object_key text,
 attempts integer not null default 0 check(attempts between 0 and 10),
 last_error text,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index media_transcode_ready_idx on connect.media_transcode_jobs(created_at) where status in ('queued','failed');
alter table connect.media_transcode_jobs enable row level security;
revoke all on connect.media_transcode_jobs from public,anon,authenticated;
grant select,insert,update on connect.media_transcode_jobs to service_role;

create table connect.creator_payout_requests (
 id uuid primary key default gen_random_uuid(),
 creator_subject text not null references connect.creator_profiles(creator_subject) on delete cascade,
 amount_minor bigint not null check(amount_minor>0),
 currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
 status text not null default 'requested' check(status in ('requested','review','processing','paid','rejected','failed')),
 central_payment_reference text unique,
 idempotency_key text not null unique check(length(idempotency_key) between 8 and 128),
 requested_at timestamptz not null default now(),
 settled_at timestamptz,
 review_note text
);
create index creator_payout_requests_owner_idx on connect.creator_payout_requests(creator_subject,requested_at desc);
alter table connect.creator_payout_requests enable row level security;
revoke all on connect.creator_payout_requests from public,anon,authenticated;
grant select,insert,update on connect.creator_payout_requests to service_role;

create table connect.federation_remote_actors (
 id uuid primary key default gen_random_uuid(),
 actor_uri text not null unique,
 inbox_uri text not null,
 shared_inbox_uri text,
 display_name text,
 public_key_pem text,
 trust_state text not null default 'pending' check(trust_state in ('pending','trusted','blocked')),
 fetched_at timestamptz,
 created_at timestamptz not null default now()
);
create table connect.federation_inbox (
 id uuid primary key default gen_random_uuid(),
 remote_actor_id uuid references connect.federation_remote_actors on delete set null,
 activity_id text not null unique,
 activity_type text not null,
 payload jsonb not null check(pg_column_size(payload)<=65536),
 status text not null default 'received' check(status in ('received','processed','rejected')),
 received_at timestamptz not null default now(),
 processed_at timestamptz
);
create table connect.federation_outbox (
 id uuid primary key default gen_random_uuid(),
 activity_id text not null unique,
 actor_subject text not null references connect.profiles on delete cascade,
 activity_type text not null,
 payload jsonb not null check(pg_column_size(payload)<=65536),
 status text not null default 'queued' check(status in ('queued','processing','sent','retry','failed')),
 attempts integer not null default 0 check(attempts between 0 and 20),
 next_attempt_at timestamptz not null default now(),
 last_error text,
 created_at timestamptz not null default now()
);
create index federation_outbox_ready_idx on connect.federation_outbox(next_attempt_at) where status in ('queued','retry');
alter table connect.federation_remote_actors enable row level security;
alter table connect.federation_inbox enable row level security;
alter table connect.federation_outbox enable row level security;
revoke all on connect.federation_remote_actors,connect.federation_inbox,connect.federation_outbox from public,anon,authenticated;
grant select,insert,update,delete on connect.federation_remote_actors,connect.federation_inbox,connect.federation_outbox to service_role;

alter table connect.data_export_requests add column if not exists result_checksum text;
alter table connect.data_export_requests add column if not exists result_bytes bigint;
alter table connect.data_export_requests add column if not exists last_error text;
