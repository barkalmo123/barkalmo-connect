-- Auditable moderation review decisions for reported Connect content/accounts.
create table if not exists connect.moderation_review_audit (
 id bigint generated always as identity primary key,
 report_id uuid not null references connect.moderation_reports(id) on delete cascade,
 reviewer_subject text not null,
 previous_state text not null,
 new_state text not null check(new_state in ('reviewed','dismissed')),
 review_note text not null check(length(review_note) between 5 and 2000),
 created_at timestamptz not null default now()
);
create index if not exists connect_moderation_review_audit_report_idx
 on connect.moderation_review_audit(report_id,created_at desc);
alter table connect.moderation_review_audit enable row level security;
revoke all on connect.moderation_review_audit from public,anon,authenticated;
grant select,insert on connect.moderation_review_audit to service_role;
grant usage,select on sequence connect.moderation_review_audit_id_seq to service_role;
