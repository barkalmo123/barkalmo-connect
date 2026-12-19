create schema connect;
comment on schema connect is 'Barkalmo Connect isolated application data; Central Account subjects only.';
revoke all on schema connect from public, anon, authenticated;
grant usage on schema connect to service_role;
revoke create on schema connect from service_role;

create table connect.profiles (
 central_subject text primary key check(length(central_subject) between 1 and 255),
 handle text not null check(length(handle) between 3 and 30),
 display_name text not null check(length(display_name) between 1 and 80),
 bio text not null default '' check(length(bio)<=500),
 avatar_media_id uuid,
 visibility text not null default 'public' check(visibility in ('public','private')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index profiles_handle_lower_uidx on connect.profiles(lower(handle));

create table connect.profile_settings (
 central_subject text primary key references connect.profiles on delete cascade,
 discoverable boolean not null default true,
 allow_mentions text not null default 'everyone' check(allow_mentions in ('everyone','following','none')),
 allow_message_requests boolean not null default true,
 show_activity_status boolean not null default true,
 notification_settings jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now()
);

create table connect.media_assets (
 id uuid primary key default gen_random_uuid(),
 owner_subject text not null references connect.profiles on delete cascade,
 object_key text not null unique check(length(object_key) between 1 and 1024),
 declared_content_type text not null, detected_content_type text,
 byte_size bigint not null check(byte_size between 1 and 262144000),
 sha256_hex text check(sha256_hex is null or sha256_hex ~ '^[0-9a-f]{64}$'),
 scan_status text not null default 'pending' check(scan_status in ('pending','clean','infected','error')),
 scanner_name text, scanner_version text, scan_completed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index media_assets_owner_created_idx on connect.media_assets(owner_subject,created_at desc);
create index media_assets_scan_idx on connect.media_assets(scan_status,created_at);
alter table connect.profiles add constraint profiles_avatar_media_fk foreign key(avatar_media_id) references connect.media_assets(id) on delete set null;

create table connect.follows (
 follower_subject text not null references connect.profiles on delete cascade,
 followed_subject text not null references connect.profiles on delete cascade,
 state text not null default 'accepted' check(state in ('pending','accepted','rejected')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(follower_subject,followed_subject), check(follower_subject<>followed_subject)
);
create index follows_followed_state_idx on connect.follows(followed_subject,state,created_at desc);
create index follows_follower_state_idx on connect.follows(follower_subject,state,created_at desc);

create table connect.blocks (
 blocker_subject text not null references connect.profiles on delete cascade,
 blocked_subject text not null references connect.profiles on delete cascade,
 created_at timestamptz not null default now(),
 primary key(blocker_subject,blocked_subject), check(blocker_subject<>blocked_subject)
);
create index blocks_blocked_idx on connect.blocks(blocked_subject,blocker_subject);

create table connect.mutes (
 muter_subject text not null references connect.profiles on delete cascade,
 muted_subject text not null references connect.profiles on delete cascade,
 created_at timestamptz not null default now(),
 primary key(muter_subject,muted_subject), check(muter_subject<>muted_subject)
);
create index mutes_muted_idx on connect.mutes(muted_subject,muter_subject);

create table connect.posts (
 id uuid primary key default gen_random_uuid(),
 author_subject text not null references connect.profiles on delete cascade,
 body text not null default '' check(length(body)<=5000),
 visibility text not null default 'public' check(visibility in ('public','followers','private')),
 moderation_state text not null default 'pending' check(moderation_state in ('pending','approved','hidden','removed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), edited_at timestamptz
);
create index posts_feed_idx on connect.posts(moderation_state,visibility,created_at desc,id desc);
create index posts_author_idx on connect.posts(author_subject,created_at desc,id desc);

create table connect.post_media (
 post_id uuid not null references connect.posts on delete cascade,
 media_id uuid not null references connect.media_assets on delete restrict,
 position smallint not null default 0 check(position between 0 and 19),
 created_at timestamptz not null default now(),
 primary key(post_id,media_id), unique(post_id,position)
);
create index post_media_media_idx on connect.post_media(media_id);

create table connect.comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references connect.posts on delete cascade,
 author_subject text not null references connect.profiles on delete cascade,
 parent_comment_id uuid references connect.comments on delete cascade,
 body text not null check(length(body) between 1 and 2000),
 moderation_state text not null default 'pending' check(moderation_state in ('pending','approved','hidden','removed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index comments_post_created_idx on connect.comments(post_id,created_at,id);
create index comments_author_idx on connect.comments(author_subject,created_at desc);

create table connect.reactions (
 post_id uuid not null references connect.posts on delete cascade,
 actor_subject text not null references connect.profiles on delete cascade,
 reaction_kind text not null default 'like' check(reaction_kind in ('like','love','care','laugh','wow','sad','angry')),
 created_at timestamptz not null default now(), primary key(post_id,actor_subject)
);
create index reactions_actor_idx on connect.reactions(actor_subject,created_at desc);

create table connect.bookmarks (
 actor_subject text not null references connect.profiles on delete cascade,
 post_id uuid not null references connect.posts on delete cascade,
 created_at timestamptz not null default now(), primary key(actor_subject,post_id)
);

create table connect.reposts (
 id uuid primary key default gen_random_uuid(),
 actor_subject text not null references connect.profiles on delete cascade,
 post_id uuid not null references connect.posts on delete cascade,
 commentary text not null default '' check(length(commentary)<=1000),
 created_at timestamptz not null default now(), unique(actor_subject,post_id)
);
create index reposts_post_created_idx on connect.reposts(post_id,created_at desc);

create table connect.groups (
 id uuid primary key default gen_random_uuid(),
 creator_subject text not null references connect.profiles on delete restrict,
 slug text not null check(length(slug) between 3 and 64),
 name text not null check(length(name) between 2 and 100),
 description text not null default '' check(length(description)<=2000),
 visibility text not null default 'public' check(visibility in ('public','private')),
 moderation_state text not null default 'pending' check(moderation_state in ('pending','approved','hidden','removed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index groups_slug_lower_uidx on connect.groups(lower(slug));
create index groups_discovery_idx on connect.groups(visibility,moderation_state,created_at desc);

create table connect.group_memberships (
 group_id uuid not null references connect.groups on delete cascade,
 member_subject text not null references connect.profiles on delete cascade,
 member_role text not null default 'member' check(member_role in ('owner','admin','moderator','member')),
 membership_state text not null default 'active' check(membership_state in ('pending','active','suspended','left')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 primary key(group_id,member_subject)
);
create index group_memberships_subject_idx on connect.group_memberships(member_subject,membership_state);

create table connect.conversations (
 id uuid primary key default gen_random_uuid(),
 conversation_type text not null default 'direct' check(conversation_type in ('direct','group')),
 created_by_subject text not null references connect.profiles on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table connect.conversation_participants (
 conversation_id uuid not null references connect.conversations on delete cascade,
 participant_subject text not null references connect.profiles on delete cascade,
 participant_role text not null default 'member' check(participant_role in ('owner','member')),
 participant_state text not null default 'active' check(participant_state in ('active','left','removed')),
 joined_at timestamptz not null default now(), left_at timestamptz,
 primary key(conversation_id,participant_subject)
);
create index conversation_participants_subject_idx on connect.conversation_participants(participant_subject,participant_state);

create table connect.messages (
 id uuid primary key default gen_random_uuid(),
 conversation_id uuid not null references connect.conversations on delete cascade,
 sender_subject text not null references connect.profiles on delete cascade,
 body text not null default '' check(length(body)<=10000),
 moderation_state text not null default 'pending' check(moderation_state in ('pending','approved','hidden','removed')),
 client_idempotency_key text not null check(length(client_idempotency_key) between 8 and 128),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 edited_at timestamptz, deleted_at timestamptz,
 unique(conversation_id,sender_subject,client_idempotency_key)
);
create index messages_conversation_created_idx on connect.messages(conversation_id,created_at desc,id desc);

create table connect.message_attachments (
 message_id uuid not null references connect.messages on delete cascade,
 media_id uuid not null references connect.media_assets on delete restrict,
 position smallint not null default 0 check(position between 0 and 9),
 created_at timestamptz not null default now(),
 primary key(message_id,media_id), unique(message_id,position)
);

create table connect.message_read_cursors (
 conversation_id uuid not null references connect.conversations on delete cascade,
 participant_subject text not null references connect.profiles on delete cascade,
 last_read_message_id uuid references connect.messages on delete set null,
 last_read_at timestamptz not null default now(),
 primary key(conversation_id,participant_subject)
);

create table connect.notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_subject text not null references connect.profiles on delete cascade,
 actor_subject text references connect.profiles on delete set null,
 category text not null check(length(category) between 1 and 64),
 safe_preview text not null default '' check(length(safe_preview)<=280),
 target_type text check(target_type is null or length(target_type)<=64),
 target_id text check(target_id is null or length(target_id)<=255),
 read_at timestamptz, created_at timestamptz not null default now()
);
create index notifications_recipient_created_idx on connect.notifications(recipient_subject,created_at desc,id desc);
create index notifications_unread_idx on connect.notifications(recipient_subject,created_at desc) where read_at is null;

create table connect.notification_preferences (
 central_subject text not null references connect.profiles on delete cascade,
 channel text not null check(channel in ('in_app','email','push')),
 category text not null check(length(category) between 1 and 64),
 frequency text not null default 'immediate' check(frequency in ('immediate','daily_digest','off')),
 updated_at timestamptz not null default now(),
 primary key(central_subject,channel,category),
 check(channel<>'in_app' or frequency<>'off')
);

create table connect.notification_deliveries (
 id uuid primary key default gen_random_uuid(),
 notification_id uuid not null references connect.notifications on delete cascade,
 recipient_subject text not null references connect.profiles on delete cascade,
 channel text not null check(channel in ('email','push')),
 delivery_state text not null default 'queued' check(delivery_state in ('queued','processing','sent','failed','cancelled')),
 attempt_count integer not null default 0 check(attempt_count>=0),
 next_attempt_at timestamptz not null default now(), locked_at timestamptz,
 provider_message_id text, last_error_code text, sent_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(notification_id,channel)
);
create index notification_deliveries_due_idx on connect.notification_deliveries(next_attempt_at,created_at) where delivery_state in ('queued','failed');

create table connect.realtime_events (
 id uuid primary key default gen_random_uuid(),
 recipient_subject text not null references connect.profiles on delete cascade,
 event_version smallint not null default 1 check(event_version>0),
 event_type text not null check(length(event_type) between 1 and 100),
 payload jsonb not null default '{}'::jsonb check(octet_length(payload::text)<=16384),
 occurred_at timestamptz not null default now()
);
create index realtime_events_recipient_cursor_idx on connect.realtime_events(recipient_subject,occurred_at,id);

create table connect.moderation_reports (
 id uuid primary key default gen_random_uuid(),
 reporter_subject text not null references connect.profiles on delete cascade,
 target_type text not null check(target_type in ('profile','post','comment','message','group','media')),
 target_id text not null check(length(target_id) between 1 and 255),
 reason_code text not null check(length(reason_code) between 1 and 64),
 explanation text not null default '' check(length(explanation)<=2000),
 review_state text not null default 'open' check(review_state in ('open','triaged','actioned','dismissed','appealed')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index moderation_reports_queue_idx on connect.moderation_reports(review_state,created_at);

create table connect.moderation_actions (
 id uuid primary key default gen_random_uuid(),
 report_id uuid references connect.moderation_reports on delete set null,
 moderator_subject text not null references connect.profiles on delete restrict,
 target_type text not null check(target_type in ('profile','post','comment','message','group','media')),
 target_id text not null check(length(target_id) between 1 and 255),
 action_type text not null check(action_type in ('warning','hide','remove','suspend','ban','restore')),
 reason_code text not null check(length(reason_code) between 1 and 64),
 notes text not null default '' check(length(notes)<=2000),
 created_at timestamptz not null default now()
);
create index moderation_actions_target_idx on connect.moderation_actions(target_type,target_id,created_at desc);

create table connect.moderation_appeals (
 id uuid primary key default gen_random_uuid(),
 appellant_subject text not null references connect.profiles on delete cascade,
 action_id uuid references connect.moderation_actions on delete set null,
 report_id uuid references connect.moderation_reports on delete set null,
 appeal_text text not null check(length(appeal_text) between 1 and 4000),
 review_state text not null default 'open' check(review_state in ('open','under_review','upheld','overturned','withdrawn')),
 reviewed_by_subject text references connect.profiles on delete set null,
 reviewed_at timestamptz, created_at timestamptz not null default now(),
 check(action_id is not null or report_id is not null)
);

alter table connect.profiles enable row level security;
alter table connect.profile_settings enable row level security;
alter table connect.media_assets enable row level security;
alter table connect.follows enable row level security;
alter table connect.blocks enable row level security;
alter table connect.mutes enable row level security;
alter table connect.posts enable row level security;
alter table connect.post_media enable row level security;
alter table connect.comments enable row level security;
alter table connect.reactions enable row level security;
alter table connect.bookmarks enable row level security;
alter table connect.reposts enable row level security;
alter table connect.groups enable row level security;
alter table connect.group_memberships enable row level security;
alter table connect.conversations enable row level security;
alter table connect.conversation_participants enable row level security;
alter table connect.messages enable row level security;
alter table connect.message_attachments enable row level security;
alter table connect.message_read_cursors enable row level security;
alter table connect.notifications enable row level security;
alter table connect.notification_preferences enable row level security;
alter table connect.notification_deliveries enable row level security;
alter table connect.realtime_events enable row level security;
alter table connect.moderation_reports enable row level security;
alter table connect.moderation_actions enable row level security;
alter table connect.moderation_appeals enable row level security;

revoke all on all tables in schema connect from public, anon, authenticated;
grant select,insert,update,delete on all tables in schema connect to service_role;
alter default privileges for role postgres in schema connect revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema connect grant select,insert,update,delete on tables to service_role;
