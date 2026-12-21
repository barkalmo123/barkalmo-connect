-- This additive audit table was activated in production as migration
-- 20261221113806_connect_group_ownership_admin_audit. Keep this filename
-- aligned with the production migration ledger to avoid CLI drift.
create table if not exists connect.group_ownership_admin_audit (
 id bigint generated always as identity primary key,
 group_id uuid not null references connect.groups(id) on delete cascade,
 actor_subject text not null,
 action text not null check(action in ('schedule','approve_appeal','cancel')),
 reason text not null check(length(reason) between 10 and 2000),
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists connect_group_ownership_admin_audit_idx
 on connect.group_ownership_admin_audit(group_id,created_at desc);
alter table connect.group_ownership_admin_audit enable row level security;
revoke all on connect.group_ownership_admin_audit from public,anon,authenticated;
grant select,insert on connect.group_ownership_admin_audit to service_role;
grant usage,select on sequence connect.group_ownership_admin_audit_id_seq to service_role;