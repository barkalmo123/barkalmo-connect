alter table connect.profile_settings
 add column if not exists presence_visibility text not null default 'everyone'
  check (presence_visibility in ('everyone','following','nobody')),
 add column if not exists anonymous_mode boolean not null default false,
 add column if not exists anonymous_display_name text not null default 'Anonymous member'
  check (char_length(btrim(anonymous_display_name)) between 3 and 40);

create table if not exists connect.agent_presence (
 agent_subject text primary key references connect.profiles(central_subject) on delete cascade,
 last_seen_at timestamptz not null default now(),
 expires_at timestamptz not null,
 updated_at timestamptz not null default now(),
 constraint connect_agent_presence_expiry_after_seen check (expires_at > last_seen_at)
);
create index if not exists connect_agent_presence_expiry_idx on connect.agent_presence(expires_at);
alter table connect.agent_presence enable row level security;
revoke all on connect.agent_presence from public, anon, authenticated;
grant select,insert,update,delete on connect.agent_presence to service_role;