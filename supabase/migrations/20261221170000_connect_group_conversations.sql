create table connect.conversation_groups (
 conversation_id uuid primary key references connect.conversations on delete cascade,
 name text not null check(length(name) between 2 and 80),
 description text not null default '' check(length(description)<=500),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index conversation_groups_name_idx on connect.conversation_groups(lower(name));
alter table connect.conversation_groups enable row level security;
revoke all on connect.conversation_groups from public, anon, authenticated;
grant select,insert,update,delete on connect.conversation_groups to service_role;
comment on table connect.conversation_groups is 'Private metadata for first-party Barkalmo Connect group conversations; access is enforced by participant-scoped server routes.';
