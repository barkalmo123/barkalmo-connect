-- Connect: ownership succession and richer post context.
-- Additive only; no grants are added to browser roles.
alter table connect.group_memberships
  add column if not exists joined_at timestamptz not null default now();

alter table connect.posts
  add column if not exists location_label text not null default '',
  add column if not exists activity_label text not null default '',
  add column if not exists feeling_label text not null default '';

alter table connect.posts
  add constraint connect_posts_location_label_length
  check (length(location_label) <= 160) not valid;
alter table connect.posts
  add constraint connect_posts_activity_label_length
  check (length(activity_label) <= 80) not valid;
alter table connect.posts
  add constraint connect_posts_feeling_label_length
  check (length(feeling_label) <= 80) not valid;

create table if not exists connect.group_ownership_transfers (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references connect.groups(id) on delete cascade,
  previous_owner_subject text not null,
  proposed_owner_subject text,
  transfer_after timestamptz not null,
  request_state text not null default 'scheduled'
    check (request_state in ('scheduled','appeal_pending','completed','cancelled')),
  requested_by_subject text not null,
  appeal_reason text not null default '' check (length(appeal_reason) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists connect_group_ownership_due_idx
  on connect.group_ownership_transfers(transfer_after)
  where request_state in ('scheduled','appeal_pending');
create unique index if not exists connect_group_one_open_ownership_transfer
  on connect.group_ownership_transfers(group_id)
  where request_state in ('scheduled','appeal_pending');

create table if not exists connect.group_ownership_audit (
  id bigint generated always as identity primary key,
  group_id uuid not null references connect.groups(id) on delete cascade,
  previous_owner_subject text not null,
  new_owner_subject text not null,
  changed_by_subject text not null,
  change_reason text not null,
  created_at timestamptz not null default now()
);
create index if not exists connect_group_ownership_audit_group_idx
  on connect.group_ownership_audit(group_id, created_at desc);

alter table connect.group_ownership_transfers enable row level security;
alter table connect.group_ownership_audit enable row level security;
revoke all on connect.group_ownership_transfers, connect.group_ownership_audit from public, anon, authenticated;
grant select, insert, update, delete on connect.group_ownership_transfers to service_role;
grant select, insert on connect.group_ownership_audit to service_role;

-- Called by a trusted scheduler/service-role process. Picks the earliest active
-- member (joined_at, then stable subject order) unless an approved appeal nominated
-- another active member. Rows are locked to make retries safe.
create or replace function connect.process_due_group_ownership_transfers()
returns integer
language plpgsql
security definer
set search_path = pg_catalog, connect
as $$
declare transfer_row record; next_owner text; processed integer := 0;
begin
  for transfer_row in
    select t.* from connect.group_ownership_transfers t
    where t.request_state='scheduled' and t.transfer_after <= now()
    order by t.transfer_after, t.created_at
    for update skip locked
  loop
    next_owner := null;
    if transfer_row.proposed_owner_subject is not null then
      select gm.member_subject into next_owner
      from connect.group_memberships gm
      where gm.group_id=transfer_row.group_id
        and gm.member_subject=transfer_row.proposed_owner_subject
        and gm.membership_state='active'
      limit 1;
    end if;
    if next_owner is null then
      select gm.member_subject into next_owner
      from connect.group_memberships gm
      where gm.group_id=transfer_row.group_id
        and gm.membership_state='active'
        and gm.member_role <> 'owner'
      order by gm.joined_at asc, gm.member_subject asc
      limit 1;
    end if;
    if next_owner is not null then
      update connect.groups set creator_subject=next_owner where id=transfer_row.group_id
        and creator_subject=transfer_row.previous_owner_subject;
      if found then
        update connect.group_memberships set member_role='member', updated_at=now()
          where group_id=transfer_row.group_id and member_subject=transfer_row.previous_owner_subject;
        update connect.group_memberships set member_role='owner', updated_at=now()
          where group_id=transfer_row.group_id and member_subject=next_owner;
        insert into connect.group_ownership_audit(group_id,previous_owner_subject,new_owner_subject,changed_by_subject,change_reason)
          values(transfer_row.group_id,transfer_row.previous_owner_subject,next_owner,transfer_row.requested_by_subject,'scheduled_succession');
      end if;
      update connect.group_ownership_transfers set request_state='completed',updated_at=now() where id=transfer_row.id;
      processed := processed + 1;
    end if;
  end loop;
  return processed;
end;
$$;
revoke all on function connect.process_due_group_ownership_transfers() from public, anon, authenticated;
grant execute on function connect.process_due_group_ownership_transfers() to service_role;
