-- Applied to Supabase project flmdzwstbjueowvkfhug (Barkalmo shop)
-- Isolated Barkalmo Connect schema only. No public or auth objects are modified.

create table connect.trust_cases (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references connect.moderation_reports(id) on delete set null,
  subject_type text not null check (subject_type in ('account','post','comment','message','media','community')),
  subject_id text not null,
  subject_account text references connect.profiles(central_subject) on delete restrict,
  status text not null default 'new' check (status in ('new','triaged','assigned','investigating','awaiting_superadmin','restricted','appealed','upheld','reversed','closed')),
  priority text not null default 'routine' check (priority in ('routine','priority','urgent')),
  risk_level text not null default 'unassessed' check (risk_level in ('unassessed','low','medium','high','critical')),
  automated_summary text not null default '',
  human_findings text not null default '',
  opened_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  closed_at timestamptz,
  created_by text references connect.profiles(central_subject) on delete set null
);

create table connect.trust_evidence (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references connect.trust_cases(id) on delete restrict,
  evidence_type text not null check (evidence_type in ('report','content_snapshot','message_reference','media_reference','security_signal','system_log','reviewer_note','external_reference')),
  source_reference text not null,
  content_sha256 text check (content_sha256 is null or content_sha256 ~ '^[0-9a-f]{64}$'),
  captured_at timestamptz not null default now(),
  captured_by text references connect.profiles(central_subject) on delete set null,
  access_class text not null default 'restricted' check (access_class in ('restricted','highly_restricted')),
  retention_until timestamptz,
  redacted_at timestamptz,
  metadata jsonb not null default '{}'::jsonb
);

create table connect.trust_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references connect.trust_cases(id) on delete restrict,
  manager_subject text not null references connect.profiles(central_subject) on delete restrict,
  assigned_by text not null references connect.profiles(central_subject) on delete restrict,
  permissions text[] not null check (cardinality(permissions) > 0 and permissions <@ array['triage','investigate','recommend','view_evidence']::text[]),
  assigned_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revocation_reason text,
  check (expires_at > assigned_at),
  check (manager_subject <> assigned_by)
);
create index trust_assignments_active_idx on connect.trust_assignments(manager_subject, expires_at) where revoked_at is null;

create table connect.trust_decisions (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references connect.trust_cases(id) on delete restrict,
  proposed_by text not null references connect.profiles(central_subject) on delete restrict,
  approved_by text references connect.profiles(central_subject) on delete restrict,
  action text not null check (action in ('no_action','warning','content_restriction','temporary_suspension','account_termination','account_deletion','restore_access')),
  reason_code text not null,
  rationale text not null check (length(rationale) between 10 and 4000),
  effective_at timestamptz,
  expires_at timestamptz,
  reversed_at timestamptz,
  reversal_reason text,
  created_at timestamptz not null default now(),
  check (expires_at is null or effective_at is null or expires_at > effective_at),
  check (approved_by is null or approved_by <> proposed_by)
);

create table connect.trust_appeals (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references connect.trust_cases(id) on delete restrict,
  decision_id uuid not null references connect.trust_decisions(id) on delete restrict,
  appellant_subject text not null references connect.profiles(central_subject) on delete restrict,
  appeal_text text not null check (length(appeal_text) between 10 and 5000),
  status text not null default 'submitted' check (status in ('submitted','assigned','reviewing','upheld','reversed','remanded')),
  reviewer_subject text references connect.profiles(central_subject) on delete restrict,
  reviewer_rationale text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check (reviewer_subject is null or reviewer_subject <> appellant_subject)
);
create index trust_appeals_open_idx on connect.trust_appeals(status, submitted_at);

create table connect.trust_role_grants (
  id uuid primary key default gen_random_uuid(),
  subject text not null references connect.profiles(central_subject) on delete restrict,
  role text not null check (role in ('trust_manager','trust_reviewer','trust_analyst')),
  granted_by text not null references connect.profiles(central_subject) on delete restrict,
  scope text[] not null default array[]::text[],
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  check (subject <> granted_by),
  check (expires_at > granted_at)
);
create index trust_role_grants_active_idx on connect.trust_role_grants(subject, expires_at) where revoked_at is null;

create table connect.account_lifecycle (
  id uuid primary key default gen_random_uuid(),
  subject text not null references connect.profiles(central_subject) on delete restrict,
  state text not null default 'active' check (state in ('active','voluntarily_deactivated','reactivation_pending','deletion_pending','suspended','terminated')),
  requested_by text references connect.profiles(central_subject) on delete set null,
  approved_by text references connect.profiles(central_subject) on delete restrict,
  related_case_id uuid references connect.trust_cases(id) on delete restrict,
  reason_code text,
  reason_text text,
  effective_at timestamptz not null default now(),
  scheduled_deletion_at timestamptz,
  created_at timestamptz not null default now(),
  check (approved_by is null or approved_by <> requested_by)
);
create index account_lifecycle_subject_idx on connect.account_lifecycle(subject, effective_at desc);

create table connect.trust_risk_assessments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references connect.trust_cases(id) on delete restrict,
  model_name text not null,
  model_version text not null,
  signal_code text not null,
  risk_score numeric(6,5) not null check (risk_score >= 0 and risk_score <= 1),
  explanation jsonb not null default '{}'::jsonb,
  evaluated_at timestamptz not null default now(),
  expires_at timestamptz,
  human_reviewed_by text references connect.profiles(central_subject) on delete set null,
  human_reviewed_at timestamptz,
  human_outcome text check (human_outcome is null or human_outcome in ('confirmed','dismissed','inconclusive','needs_more_evidence'))
);
create index trust_risk_case_idx on connect.trust_risk_assessments(case_id, evaluated_at desc);

create table connect.trust_audit_events (
  id uuid primary key default gen_random_uuid(),
  aggregate_type text not null check (aggregate_type in ('case','decision','account','assignment','appeal','evidence','role_grant')),
  aggregate_id text not null,
  event_type text not null,
  actor_subject text references connect.profiles(central_subject) on delete set null,
  actor_role text not null,
  occurred_at timestamptz not null default now(),
  reason text not null,
  previous_event_hash text check (previous_event_hash is null or previous_event_hash ~ '^[0-9a-f]{64}$'),
  event_hash text not null check (event_hash ~ '^[0-9a-f]{64}$'),
  metadata jsonb not null default '{}'::jsonb
);
create index trust_audit_aggregate_idx on connect.trust_audit_events(aggregate_type, aggregate_id, occurred_at, id);

create or replace function connect.reject_trust_audit_mutation()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $$
begin
  raise exception 'Trust audit events are append-only';
end;
$$;
create trigger trust_audit_events_immutable
before update or delete on connect.trust_audit_events
for each row execute function connect.reject_trust_audit_mutation();

alter table connect.trust_cases enable row level security;
alter table connect.trust_evidence enable row level security;
alter table connect.trust_assignments enable row level security;
alter table connect.trust_decisions enable row level security;
alter table connect.trust_appeals enable row level security;
alter table connect.trust_role_grants enable row level security;
alter table connect.account_lifecycle enable row level security;
alter table connect.trust_risk_assessments enable row level security;
alter table connect.trust_audit_events enable row level security;

revoke all on schema connect from public, anon, authenticated;
grant usage on schema connect to service_role;
revoke all on all tables in schema connect from public, anon, authenticated;
grant select, insert, update, delete on
  connect.trust_cases, connect.trust_evidence, connect.trust_assignments,
  connect.trust_decisions, connect.trust_appeals, connect.trust_role_grants,
  connect.account_lifecycle, connect.trust_risk_assessments
to service_role;
grant select, insert on connect.trust_audit_events to service_role;
revoke update, delete, truncate, references, trigger on connect.trust_audit_events from service_role;
revoke all on function connect.reject_trust_audit_mutation() from public, anon, authenticated;
