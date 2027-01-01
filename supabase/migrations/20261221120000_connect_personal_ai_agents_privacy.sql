-- Personal AI agents, owner-controlled knowledge, sharing, mentions and privacy.
-- All access remains server-mediated through the Connect service role. No browser grants are added.

alter table connect.profile_settings
  add column if not exists presence_visibility text not null default 'everyone'
    check (presence_visibility in ('everyone','following','nobody')),
  add column if not exists anonymous_mode boolean not null default false,
  add column if not exists anonymous_display_name text not null default 'Anonymous member'
    check (length(anonymous_display_name) between 3 and 40);

create table connect.ai_models (
  id uuid primary key default gen_random_uuid(),
  owner_subject text not null references connect.profiles on delete cascade,
  name text not null check (length(name) between 2 and 80),
  model_key text not null check (model_key in ('barkalmo-balanced','barkalmo-creative','barkalmo-reasoning')),
  system_instructions text not null default '' check (length(system_instructions) <= 6000),
  temperature numeric(3,2) not null default 0.70 check (temperature between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(id, owner_subject)
);
create index ai_models_owner_idx on connect.ai_models(owner_subject, updated_at desc);

create table connect.ai_agents (
  id uuid primary key default gen_random_uuid(),
  owner_subject text not null references connect.profiles on delete cascade,
  model_id uuid not null,
  name text not null check (length(name) between 2 and 60),
  description text not null default '' check (length(description) <= 500),
  instructions text not null default '' check (length(instructions) <= 6000),
  visibility text not null default 'private' check (visibility in ('private','shared','public')),
  status text not null default 'active' check (status in ('active','paused','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(model_id, owner_subject) references connect.ai_models(id, owner_subject) on delete restrict,
  unique(id, owner_subject)
);
create index ai_agents_owner_idx on connect.ai_agents(owner_subject, updated_at desc);
create index ai_agents_discovery_idx on connect.ai_agents(visibility, status, updated_at desc)
  where visibility = 'public' and status = 'active';

create table connect.ai_agent_shares (
  agent_id uuid not null,
  owner_subject text not null,
  recipient_subject text not null references connect.profiles on delete cascade,
  permission text not null default 'chat' check (permission in ('chat','edit')),
  created_at timestamptz not null default now(),
  primary key(agent_id, recipient_subject),
  foreign key(agent_id, owner_subject) references connect.ai_agents(id, owner_subject) on delete cascade,
  check(owner_subject <> recipient_subject)
);
create index ai_agent_shares_recipient_idx on connect.ai_agent_shares(recipient_subject, created_at desc);

create table connect.ai_agent_knowledge (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null,
  owner_subject text not null,
  title text not null check (length(title) between 1 and 120),
  source_type text not null default 'text' check (source_type in ('text','url','file')),
  encrypted_payload bytea not null,
  encryption_version smallint not null default 1 check (encryption_version = 1),
  visibility text not null default 'owner_only' check (visibility in ('owner_only','shared')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(agent_id, owner_subject) references connect.ai_agents(id, owner_subject) on delete cascade
);
create index ai_agent_knowledge_agent_idx on connect.ai_agent_knowledge(agent_id, visibility, created_at);

create table connect.ai_agent_conversations (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references connect.ai_agents(id) on delete cascade,
  owner_subject text not null references connect.profiles on delete cascade,
  participant_subject text not null references connect.profiles on delete cascade,
  title text not null default 'New conversation' check (length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(agent_id, participant_subject, id)
);
create index ai_agent_conversations_participant_idx
  on connect.ai_agent_conversations(participant_subject, updated_at desc);

create table connect.ai_agent_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references connect.ai_agent_conversations(id) on delete cascade,
  sender_role text not null check (sender_role in ('user','assistant')),
  sender_subject text references connect.profiles on delete set null,
  body text not null check (length(body) between 1 and 12000),
  created_at timestamptz not null default now(),
  check ((sender_role = 'user' and sender_subject is not null) or
         (sender_role = 'assistant' and sender_subject is null))
);
create index ai_agent_messages_conversation_idx
  on connect.ai_agent_messages(conversation_id, created_at, id);

create table connect.ai_agent_mentions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references connect.messages on delete cascade,
  post_id uuid references connect.posts on delete cascade,
  comment_id uuid references connect.comments on delete cascade,
  agent_id uuid not null references connect.ai_agents on delete cascade,
  mentioned_by_subject text not null references connect.profiles on delete cascade,
  created_at timestamptz not null default now(),
  check (num_nonnulls(message_id, post_id, comment_id) = 1),
  unique(message_id, agent_id),
  unique(post_id, agent_id),
  unique(comment_id, agent_id)
);
create index ai_agent_mentions_agent_idx on connect.ai_agent_mentions(agent_id, created_at desc);
create index ai_agent_mentions_post_idx on connect.ai_agent_mentions(post_id) where post_id is not null;
create index ai_agent_mentions_comment_idx on connect.ai_agent_mentions(comment_id) where comment_id is not null;

create table if not exists connect.agent_presence (
  agent_subject text primary key references connect.profiles on delete cascade,
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
create index if not exists connect_agent_presence_expiry_idx on connect.agent_presence(expires_at);

alter table connect.ai_models enable row level security;
alter table connect.ai_agents enable row level security;
alter table connect.ai_agent_shares enable row level security;
alter table connect.ai_agent_knowledge enable row level security;
alter table connect.ai_agent_conversations enable row level security;
alter table connect.ai_agent_messages enable row level security;
alter table connect.ai_agent_mentions enable row level security;
alter table connect.agent_presence enable row level security;

revoke all on connect.ai_models, connect.ai_agents, connect.ai_agent_shares,
  connect.ai_agent_knowledge, connect.ai_agent_conversations, connect.ai_agent_messages,
  connect.ai_agent_mentions, connect.agent_presence from public, anon, authenticated;
grant select, insert, update, delete on connect.ai_models, connect.ai_agents,
  connect.ai_agent_shares, connect.ai_agent_knowledge, connect.ai_agent_conversations,
  connect.ai_agent_messages, connect.ai_agent_mentions, connect.agent_presence to service_role;
