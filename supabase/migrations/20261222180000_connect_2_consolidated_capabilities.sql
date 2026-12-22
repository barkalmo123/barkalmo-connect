-- Barkalmo Connect 2.0: consolidated capability data foundation.
-- This migration is intentionally server-only. It does not provision payment,
-- storage, streaming, push, OAuth or federation providers and does not expose
-- browser database access. Production application requires a separately
-- reviewed migration approval.
begin;

create table connect.stories (
  id uuid primary key default gen_random_uuid(),
  owner_subject text not null references connect.profiles on delete cascade,
  media_id uuid not null references connect.media_assets on delete restrict,
  caption text not null default '' check (length(caption) <= 1000),
  visibility text not null default 'followers' check (visibility in ('public','followers','close_friends')),
  moderation_state text not null default 'pending' check (moderation_state in ('pending','approved','hidden','removed')),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  created_at timestamptz not null default now(),
  check (expires_at > created_at)
);
create index stories_owner_expiry_idx on connect.stories(owner_subject, expires_at desc);
create index stories_discovery_idx on connect.stories(moderation_state, visibility, expires_at desc) where moderation_state='approved';

create table connect.story_views (
  story_id uuid not null references connect.stories on delete cascade,
  viewer_subject text not null references connect.profiles on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key(story_id, viewer_subject)
);

create table connect.content_collections (
  id uuid primary key default gen_random_uuid(),
  owner_subject text not null references connect.profiles on delete cascade,
  name text not null check(length(name) between 1 and 80),
  description text not null default '' check(length(description)<=500),
  visibility text not null default 'private' check(visibility in ('private','public')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(owner_subject, name)
);
create table connect.collection_items (
  collection_id uuid not null references connect.content_collections on delete cascade,
  post_id uuid not null references connect.posts on delete cascade,
  added_at timestamptz not null default now(),
  position integer not null default 0 check(position>=0),
  primary key(collection_id,post_id)
);
create index collection_items_order_idx on connect.collection_items(collection_id,position,added_at);

create table connect.topics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check(length(slug) between 2 and 64),
  display_name text not null check(length(display_name) between 2 and 80),
  description text not null default '' check(length(description)<=500),
  status text not null default 'active' check(status in ('active','restricted','archived')),
  created_at timestamptz not null default now()
);
create table connect.post_topics (
  post_id uuid not null references connect.posts on delete cascade,
  topic_id uuid not null references connect.topics on delete cascade,
  assigned_by_subject text references connect.profiles on delete set null,
  created_at timestamptz not null default now(),
  primary key(post_id,topic_id)
);
create index post_topics_topic_idx on connect.post_topics(topic_id,created_at desc);
create table connect.profile_interests (
  profile_subject text not null references connect.profiles on delete cascade,
  topic_id uuid not null references connect.topics on delete cascade,
  preference_weight numeric(4,3) not null default 0.5 check(preference_weight between 0 and 1),
  source text not null default 'user' check(source in ('user','imported','inferred')),
  updated_at timestamptz not null default now(),
  primary key(profile_subject,topic_id)
);
create table connect.recommendation_feedback (
  id uuid primary key default gen_random_uuid(),
  profile_subject text not null references connect.profiles on delete cascade,
  target_type text not null check(target_type in ('post','profile','community','page','topic','video','event')),
  target_id text not null check(length(target_id) between 1 and 255),
  feedback text not null check(feedback in ('interested','not_interested','hide','report')),
  created_at timestamptz not null default now(),
  unique(profile_subject,target_type,target_id)
);
create index recommendation_feedback_recent_idx on connect.recommendation_feedback(profile_subject,created_at desc);

create table connect.events (
  id uuid primary key default gen_random_uuid(),
  owner_subject text not null references connect.profiles on delete cascade,
  group_id uuid references connect.groups on delete set null,
  title text not null check(length(title) between 3 and 140),
  description text not null default '' check(length(description)<=8000),
  event_type text not null default 'community' check(event_type in ('community','professional','creator','business','personal')),
  event_mode text not null default 'online' check(event_mode in ('online','in_person','hybrid')),
  location_label text check(location_label is null or length(location_label)<=160),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  visibility text not null default 'public' check(visibility in ('public','followers','private')),
  moderation_state text not null default 'pending' check(moderation_state in ('pending','approved','hidden','removed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(ends_at>starts_at),
  check(event_mode<>'online' or location_label is null)
);
create index events_discovery_idx on connect.events(moderation_state,visibility,starts_at);
create index events_owner_idx on connect.events(owner_subject,starts_at desc);
create table connect.event_attendees (
  event_id uuid not null references connect.events on delete cascade,
  attendee_subject text not null references connect.profiles on delete cascade,
  response text not null default 'interested' check(response in ('interested','going','not_going')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(event_id,attendee_subject)
);

create table connect.live_rooms (
  id uuid primary key default gen_random_uuid(),
  host_subject text not null references connect.profiles on delete cascade,
  event_id uuid references connect.events on delete set null,
  title text not null check(length(title) between 3 and 140),
  room_type text not null default 'video' check(room_type in ('video','audio','discussion')),
  visibility text not null default 'public' check(visibility in ('public','followers','invite_only')),
  status text not null default 'scheduled' check(status in ('scheduled','live','ended','cancelled')),
  scheduled_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  provider_room_ref text,
  created_at timestamptz not null default now(),
  check(ended_at is null or started_at is not null),
  check(ended_at is null or ended_at>=started_at)
);
create index live_rooms_discovery_idx on connect.live_rooms(status,visibility,scheduled_at);
create table connect.live_room_participants (
  room_id uuid not null references connect.live_rooms on delete cascade,
  participant_subject text not null references connect.profiles on delete cascade,
  participant_role text not null default 'audience' check(participant_role in ('host','cohost','speaker','audience')),
  participant_state text not null default 'invited' check(participant_state in ('invited','joined','left','removed')),
  joined_at timestamptz,
  left_at timestamptz,
  primary key(room_id,participant_subject)
);

create table connect.creator_profiles (
  creator_subject text primary key references connect.profiles on delete cascade,
  public_name text not null check(length(public_name) between 1 and 100),
  biography text not null default '' check(length(biography)<=2000),
  monetization_state text not null default 'not_enabled' check(monetization_state in ('not_enabled','pending_review','enabled','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table connect.creator_subscriptions (
  id uuid primary key default gen_random_uuid(),
  creator_subject text not null references connect.creator_profiles(creator_subject) on delete cascade,
  subscriber_subject text not null references connect.profiles on delete cascade,
  status text not null default 'pending' check(status in ('pending','active','paused','cancelled','expired','refunded')),
  amount_minor bigint not null check(amount_minor>=0),
  currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
  billing_interval text not null default 'monthly' check(billing_interval in ('weekly','monthly','yearly')),
  provider_reference text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(creator_subject,subscriber_subject),
  check(creator_subject<>subscriber_subject)
);
create table connect.creator_ledger_entries (
  id uuid primary key default gen_random_uuid(),
  creator_subject text not null references connect.creator_profiles(creator_subject) on delete cascade,
  account_subject text references connect.profiles on delete set null,
  entry_type text not null check(entry_type in ('subscription','tip','sale','sponsorship','platform_fee','refund','payout','adjustment')),
  status text not null default 'pending' check(status in ('pending','confirmed','failed','reversed')),
  amount_minor bigint not null check(amount_minor>=0),
  currency char(3) not null check(currency ~ '^[A-Z]{3}$'),
  idempotency_key text not null unique check(length(idempotency_key) between 8 and 128),
  provider_reference text,
  metadata jsonb not null default '{}'::jsonb check(pg_column_size(metadata)<=4096),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index creator_ledger_account_idx on connect.creator_ledger_entries(creator_subject,created_at desc);

create table connect.business_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_subject text not null references connect.profiles on delete restrict,
  slug text not null unique check(length(slug) between 3 and 80),
  business_name text not null check(length(business_name) between 2 and 140),
  category text not null check(length(category) between 2 and 80),
  description text not null default '' check(length(description)<=4000),
  verification_state text not null default 'unverified' check(verification_state in ('unverified','pending','verified','rejected','suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table connect.business_staff (
  business_id uuid not null references connect.business_profiles on delete cascade,
  staff_subject text not null references connect.profiles on delete cascade,
  staff_role text not null check(staff_role in ('owner','admin','editor','analyst','support')),
  granted_by_subject text not null references connect.profiles on delete restrict,
  created_at timestamptz not null default now(),
  primary key(business_id,staff_subject)
);
create table connect.business_catalog_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references connect.business_profiles on delete cascade,
  name text not null check(length(name) between 2 and 160),
  description text not null default '' check(length(description)<=4000),
  currency char(3) check(currency is null or currency ~ '^[A-Z]{3}$'),
  price_minor bigint check(price_minor is null or price_minor>=0),
  availability text not null default 'available' check(availability in ('available','unavailable','discontinued')),
  destination_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index business_catalog_items_business_idx on connect.business_catalog_items(business_id,availability,updated_at desc);

create table connect.collaboration_projects (
  id uuid primary key default gen_random_uuid(),
  owner_subject text not null references connect.profiles on delete cascade,
  title text not null check(length(title) between 3 and 140),
  description text not null default '' check(length(description)<=4000),
  visibility text not null default 'invite_only' check(visibility in ('public','invite_only')),
  status text not null default 'active' check(status in ('active','paused','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table connect.collaboration_project_members (
  project_id uuid not null references connect.collaboration_projects on delete cascade,
  member_subject text not null references connect.profiles on delete cascade,
  member_role text not null default 'contributor' check(member_role in ('owner','manager','contributor','viewer')),
  membership_state text not null default 'invited' check(membership_state in ('invited','active','left','removed')),
  granted_by_subject text not null references connect.profiles on delete restrict,
  created_at timestamptz not null default now(),
  primary key(project_id,member_subject)
);
create table connect.collaboration_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references connect.collaboration_projects on delete cascade,
  created_by_subject text not null references connect.profiles on delete restrict,
  assigned_to_subject text references connect.profiles on delete set null,
  title text not null check(length(title) between 2 and 180),
  description text not null default '' check(length(description)<=4000),
  status text not null default 'todo' check(status in ('todo','in_progress','blocked','done','cancelled')),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index collaboration_tasks_project_idx on connect.collaboration_tasks(project_id,status,due_at);

-- This table stores provider identity metadata and a vault reference only.
-- Access tokens, refresh tokens and client secrets must never be stored here.
create table connect.external_identity_links (
  id uuid primary key default gen_random_uuid(),
  profile_subject text not null references connect.profiles on delete cascade,
  provider_key text not null check(length(provider_key) between 2 and 64),
  provider_subject text not null check(length(provider_subject) between 1 and 255),
  provider_handle text,
  profile_url text,
  granted_scopes text[] not null default '{}',
  credential_vault_ref text,
  connection_state text not null default 'pending' check(connection_state in ('pending','active','revoked','error')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider_key,provider_subject),
  unique(profile_subject,provider_key)
);

-- Aggregated metrics only. Raw message bodies and private content do not belong here.
create table connect.analytics_daily_rollups (
  id uuid primary key default gen_random_uuid(),
  scope_type text not null check(scope_type in ('platform','profile','creator','business','community','event')),
  scope_id text not null check(length(scope_id) between 1 and 255),
  metric_key text not null check(length(metric_key) between 2 and 80),
  metric_day date not null,
  metric_value numeric(20,4) not null check(metric_value>=0),
  sample_size integer not null default 0 check(sample_size>=0),
  privacy_threshold integer not null default 10 check(privacy_threshold>=10),
  created_at timestamptz not null default now(),
  unique(scope_type,scope_id,metric_key,metric_day)
);
create index analytics_rollup_lookup_idx on connect.analytics_daily_rollups(scope_type,scope_id,metric_day desc);

-- An AI agent may join a human conversation only after an explicit, auditable
-- invitation and acceptance. These rows do not themselves trigger agent calls.
create table connect.conversation_agent_participants (
  conversation_id uuid not null references connect.conversations on delete cascade,
  agent_id uuid not null references connect.ai_agents on delete cascade,
  invited_by_subject text not null references connect.profiles on delete restrict,
  approved_by_subject text references connect.profiles on delete set null,
  participation_state text not null default 'invited' check(participation_state in ('invited','active','paused','removed')),
  consented_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key(conversation_id,agent_id),
  check((participation_state='active' and consented_at is not null) or participation_state<>'active')
);
create table connect.conversation_agent_consents (
  conversation_id uuid not null,
  agent_id uuid not null,
  participant_subject text not null references connect.profiles on delete cascade,
  decision text not null check(decision in ('accepted','declined')),
  decided_at timestamptz not null default now(),
  primary key(conversation_id,agent_id,participant_subject),
  foreign key(conversation_id,agent_id) references connect.conversation_agent_participants(conversation_id,agent_id) on delete cascade,
  foreign key(conversation_id,participant_subject) references connect.conversation_participants(conversation_id,participant_subject) on delete cascade
);
create index conversation_agent_consents_participant_idx on connect.conversation_agent_consents(participant_subject,decided_at desc);

create or replace function connect.reset_agent_consent_on_new_member()
returns trigger
language plpgsql
set search_path = pg_catalog, connect
as 'begin
  if new.participant_state=''active'' then
    update connect.conversation_agent_participants
       set participation_state=''invited'',approved_by_subject=null,consented_at=null,updated_at=now()
     where conversation_id=new.conversation_id and participation_state=''active'';
  end if;
  return new;
end;';
create trigger connect_agent_new_member_consent
after insert or update of participant_state on connect.conversation_participants
for each row execute function connect.reset_agent_consent_on_new_member();
revoke all on function connect.reset_agent_consent_on_new_member() from public, anon, authenticated;

create table connect.conversation_agent_invocations (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null,
  agent_id uuid not null,
  requested_by_subject text not null references connect.profiles on delete restrict,
  status text not null default 'queued' check(status in ('queued','running','completed','failed','cancelled')),
  safe_result_preview text not null default '' check(length(safe_result_preview)<=280),
  provider_request_ref text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key(conversation_id,agent_id) references connect.conversation_agent_participants(conversation_id,agent_id) on delete cascade
);

create table connect.device_installations (
  id uuid primary key default gen_random_uuid(),
  profile_subject text not null references connect.profiles on delete cascade,
  platform text not null check(platform in ('web','android','ios','windows','macos','linux')),
  device_label text not null default '' check(length(device_label)<=100),
  push_token_ciphertext bytea,
  push_token_sha256 text check(push_token_sha256 is null or push_token_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'active' check(status in ('active','revoked')),
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check((push_token_ciphertext is null)=(push_token_sha256 is null))
);
create index device_installations_profile_idx on connect.device_installations(profile_subject,status,last_seen_at desc);

create table connect.data_export_requests (
  id uuid primary key default gen_random_uuid(),
  profile_subject text not null references connect.profiles on delete cascade,
  export_format text not null default 'json' check(export_format in ('json','csv','zip')),
  status text not null default 'requested' check(status in ('requested','processing','ready','failed','expired','cancelled')),
  private_object_key text,
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  expires_at timestamptz,
  check(status<>'ready' or (private_object_key is not null and completed_at is not null and expires_at is not null))
);

create table connect.content_review_audit (
  id uuid primary key default gen_random_uuid(),
  reviewer_subject text not null references connect.profiles on delete restrict,
  target_type text not null check(target_type in ('story','event','business')),
  target_id uuid not null,
  decision text not null check(decision in ('approved','rejected','verified','suspended')),
  previous_state text not null,
  new_state text not null,
  reason text not null check(length(reason) between 10 and 1000),
  created_at timestamptz not null default now()
);
create index content_review_audit_target_idx on connect.content_review_audit(target_type,target_id,created_at desc);

alter table connect.stories enable row level security;
revoke all on connect.stories from public, anon, authenticated;
grant select, insert, update, delete on connect.stories to service_role;
comment on table connect.stories is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.story_views enable row level security;
revoke all on connect.story_views from public, anon, authenticated;
grant select, insert, update, delete on connect.story_views to service_role;
comment on table connect.story_views is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.content_collections enable row level security;
revoke all on connect.content_collections from public, anon, authenticated;
grant select, insert, update, delete on connect.content_collections to service_role;
comment on table connect.content_collections is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.collection_items enable row level security;
revoke all on connect.collection_items from public, anon, authenticated;
grant select, insert, update, delete on connect.collection_items to service_role;
comment on table connect.collection_items is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.topics enable row level security;
revoke all on connect.topics from public, anon, authenticated;
grant select, insert, update, delete on connect.topics to service_role;
comment on table connect.topics is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.post_topics enable row level security;
revoke all on connect.post_topics from public, anon, authenticated;
grant select, insert, update, delete on connect.post_topics to service_role;
comment on table connect.post_topics is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.profile_interests enable row level security;
revoke all on connect.profile_interests from public, anon, authenticated;
grant select, insert, update, delete on connect.profile_interests to service_role;
comment on table connect.profile_interests is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.recommendation_feedback enable row level security;
revoke all on connect.recommendation_feedback from public, anon, authenticated;
grant select, insert, update, delete on connect.recommendation_feedback to service_role;
comment on table connect.recommendation_feedback is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.events enable row level security;
revoke all on connect.events from public, anon, authenticated;
grant select, insert, update, delete on connect.events to service_role;
comment on table connect.events is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.event_attendees enable row level security;
revoke all on connect.event_attendees from public, anon, authenticated;
grant select, insert, update, delete on connect.event_attendees to service_role;
comment on table connect.event_attendees is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.live_rooms enable row level security;
revoke all on connect.live_rooms from public, anon, authenticated;
grant select, insert, update, delete on connect.live_rooms to service_role;
comment on table connect.live_rooms is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.live_room_participants enable row level security;
revoke all on connect.live_room_participants from public, anon, authenticated;
grant select, insert, update, delete on connect.live_room_participants to service_role;
comment on table connect.live_room_participants is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.creator_profiles enable row level security;
revoke all on connect.creator_profiles from public, anon, authenticated;
grant select, insert, update, delete on connect.creator_profiles to service_role;
comment on table connect.creator_profiles is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.creator_subscriptions enable row level security;
revoke all on connect.creator_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on connect.creator_subscriptions to service_role;
comment on table connect.creator_subscriptions is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.creator_ledger_entries enable row level security;
revoke all on connect.creator_ledger_entries from public, anon, authenticated;
grant select, insert, update, delete on connect.creator_ledger_entries to service_role;
comment on table connect.creator_ledger_entries is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.business_profiles enable row level security;
revoke all on connect.business_profiles from public, anon, authenticated;
grant select, insert, update, delete on connect.business_profiles to service_role;
comment on table connect.business_profiles is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.business_staff enable row level security;
revoke all on connect.business_staff from public, anon, authenticated;
grant select, insert, update, delete on connect.business_staff to service_role;
comment on table connect.business_staff is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.business_catalog_items enable row level security;
revoke all on connect.business_catalog_items from public, anon, authenticated;
grant select, insert, update, delete on connect.business_catalog_items to service_role;
comment on table connect.business_catalog_items is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.collaboration_projects enable row level security;
revoke all on connect.collaboration_projects from public, anon, authenticated;
grant select, insert, update, delete on connect.collaboration_projects to service_role;
comment on table connect.collaboration_projects is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.collaboration_project_members enable row level security;
revoke all on connect.collaboration_project_members from public, anon, authenticated;
grant select, insert, update, delete on connect.collaboration_project_members to service_role;
comment on table connect.collaboration_project_members is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.collaboration_tasks enable row level security;
revoke all on connect.collaboration_tasks from public, anon, authenticated;
grant select, insert, update, delete on connect.collaboration_tasks to service_role;
comment on table connect.collaboration_tasks is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.external_identity_links enable row level security;
revoke all on connect.external_identity_links from public, anon, authenticated;
grant select, insert, update, delete on connect.external_identity_links to service_role;
comment on table connect.external_identity_links is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.analytics_daily_rollups enable row level security;
revoke all on connect.analytics_daily_rollups from public, anon, authenticated;
grant select, insert, update, delete on connect.analytics_daily_rollups to service_role;
comment on table connect.analytics_daily_rollups is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.conversation_agent_participants enable row level security;
revoke all on connect.conversation_agent_participants from public, anon, authenticated;
grant select, insert, update, delete on connect.conversation_agent_participants to service_role;
comment on table connect.conversation_agent_participants is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.conversation_agent_consents enable row level security;
revoke all on connect.conversation_agent_consents from public, anon, authenticated;
grant select, insert, update, delete on connect.conversation_agent_consents to service_role;
comment on table connect.conversation_agent_consents is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.conversation_agent_invocations enable row level security;
revoke all on connect.conversation_agent_invocations from public, anon, authenticated;
grant select, insert, update, delete on connect.conversation_agent_invocations to service_role;
comment on table connect.conversation_agent_invocations is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.device_installations enable row level security;
revoke all on connect.device_installations from public, anon, authenticated;
grant select, insert, update, delete on connect.device_installations to service_role;
comment on table connect.device_installations is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.data_export_requests enable row level security;
revoke all on connect.data_export_requests from public, anon, authenticated;
grant select, insert, update, delete on connect.data_export_requests to service_role;
comment on table connect.data_export_requests is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';
alter table connect.content_review_audit enable row level security;
revoke all on connect.content_review_audit from public, anon, authenticated;
grant select, insert, update, delete on connect.content_review_audit to service_role;
comment on table connect.content_review_audit is 'Barkalmo Connect 2.0 server-owned data. Access is enforced by authenticated Connect APIs; browser database roles have no direct grants.';

commit;
