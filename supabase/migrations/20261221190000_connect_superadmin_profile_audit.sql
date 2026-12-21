-- Audited Connect-profile corrections by platform Superadmins.
-- This does not mutate Central Account credentials, MFA, email verification or sessions.
create table if not exists connect.superadmin_profile_audit (
  id bigint generated always as identity primary key,
  actor_subject text not null,
  target_subject text not null,
  action text not null check (action in ('profile_correction')),
  before_values jsonb not null,
  after_values jsonb not null,
  reason text not null check (length(reason) between 10 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists connect_superadmin_profile_audit_target_idx
  on connect.superadmin_profile_audit(target_subject,created_at desc);
alter table connect.superadmin_profile_audit enable row level security;
revoke all on connect.superadmin_profile_audit from public,anon,authenticated;
grant select,insert on connect.superadmin_profile_audit to service_role;

grant usage,select on sequence connect.superadmin_profile_audit_id_seq to service_role;
