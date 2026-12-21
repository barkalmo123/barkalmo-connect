-- Advanced first-party Page and Group governance.
-- One owner per resource; delegated administrators receive explicit capabilities only.
alter table connect.pages add column if not exists owner_subject text;
alter table connect.pages add column if not exists settings jsonb not null default '{}'::jsonb;
alter table connect.groups add column if not exists settings jsonb not null default '{}'::jsonb;

create table if not exists connect.resource_admin_grants (
  id uuid primary key default gen_random_uuid(),
  resource_type text not null check (resource_type in ('page','group')),
  resource_id uuid not null,
  central_subject text not null,
  permissions jsonb not null default '{}'::jsonb,
  granted_by_subject text not null,
  granted_at timestamptz not null default now(),
  expires_at timestamptz,
  revoked_at timestamptz,
  constraint resource_admin_grants_permissions_object check (jsonb_typeof(permissions)='object'),
  constraint resource_admin_grants_no_owner_permission check (coalesce((permissions->>'manage_ownership')::boolean,false)=false)
);
create unique index if not exists resource_admin_grants_one_active
 on connect.resource_admin_grants(resource_type,resource_id,central_subject)
 where revoked_at is null;
create index if not exists resource_admin_grants_subject_idx
 on connect.resource_admin_grants(central_subject) where revoked_at is null;

create table if not exists connect.resource_governance_audit (
 id bigint generated always as identity primary key,
 resource_type text not null check(resource_type in ('page','group')),
 resource_id uuid not null,
 actor_subject text not null,
 target_subject text,
 action text not null,
 reason text not null default '',
 details jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
create index if not exists resource_governance_audit_resource_idx
 on connect.resource_governance_audit(resource_type,resource_id,created_at desc);

create table if not exists connect.page_ownership_transfers (
 id uuid primary key default gen_random_uuid(),
 page_id uuid not null references connect.pages(id) on delete cascade,
 previous_owner_subject text not null,
 proposed_owner_subject text,
 transfer_after timestamptz not null,
 request_state text not null default 'scheduled'
   check(request_state in ('scheduled','appeal_pending','completed','cancelled')),
 requested_by_subject text not null,
 reason text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index if not exists connect_page_one_open_transfer
 on connect.page_ownership_transfers(page_id)
 where request_state in ('scheduled','appeal_pending');
create index if not exists connect_page_transfer_due_idx
 on connect.page_ownership_transfers(transfer_after)
 where request_state='scheduled';

alter table connect.resource_admin_grants enable row level security;
alter table connect.resource_governance_audit enable row level security;
alter table connect.page_ownership_transfers enable row level security;
revoke all on connect.resource_admin_grants,connect.resource_governance_audit,connect.page_ownership_transfers from public,anon,authenticated;
grant select,insert,update,delete on connect.resource_admin_grants to service_role;
grant select,insert on connect.resource_governance_audit to service_role;
grant select,insert,update,delete on connect.page_ownership_transfers to service_role;

create or replace function connect.process_due_page_ownership_transfers()
returns integer language plpgsql security definer set search_path=pg_catalog,connect
as $$
declare t record; next_owner text; n integer:=0;
begin
 for t in select * from connect.page_ownership_transfers
   where request_state='scheduled' and transfer_after<=now()
   order by transfer_after,created_at for update skip locked
 loop
  next_owner:=null;
  if t.proposed_owner_subject is not null then
    select central_subject into next_owner from connect.page_roles
    where page_id=t.page_id and central_subject=t.proposed_owner_subject and revoked_at is null limit 1;
  end if;
  if next_owner is null then
    select central_subject into next_owner from connect.page_roles
    where page_id=t.page_id and revoked_at is null and role<>'owner'
    order by granted_at asc,central_subject asc limit 1;
  end if;
  if next_owner is not null then
    update connect.pages set owner_subject=next_owner,updated_at=now()
      where id=t.page_id and owner_subject=t.previous_owner_subject;
    if found then
      update connect.page_roles set role='admin' where page_id=t.page_id and central_subject=t.previous_owner_subject and revoked_at is null;
      insert into connect.page_roles(page_id,central_subject,role,granted_by)
       values(t.page_id,next_owner,'owner',t.requested_by_subject)
       on conflict(page_id,central_subject) do update set role='owner',revoked_at=null,granted_by=excluded.granted_by,granted_at=now();
      insert into connect.resource_governance_audit(resource_type,resource_id,actor_subject,target_subject,action,reason)
       values('page',t.page_id,t.requested_by_subject,next_owner,'ownership_transferred','scheduled_succession');
    end if;
    update connect.page_ownership_transfers set request_state='completed',updated_at=now() where id=t.id;
    n:=n+1;
  end if;
 end loop;
 return n;
end; $$;
revoke all on function connect.process_due_page_ownership_transfers() from public,anon,authenticated;
grant execute on function connect.process_due_page_ownership_transfers() to service_role;

-- Reconcile legacy Page owner roles before enforcing one active owner per Page.
with ranked as (
 select pr.page_id,pr.central_subject,
 row_number() over(partition by pr.page_id order by
   (pr.central_subject=p.owner_subject) desc,pr.granted_at asc,pr.central_subject asc) as rn
 from connect.page_roles pr join connect.pages p on p.id=pr.page_id
 where pr.role='owner' and pr.revoked_at is null
)
update connect.page_roles pr set role='admin'
from ranked r where r.page_id=pr.page_id and r.central_subject=pr.central_subject and r.rn>1;

update connect.pages p set owner_subject=chosen.central_subject
from (
 select distinct on (pr.page_id) pr.page_id,pr.central_subject
 from connect.page_roles pr
 where pr.role='owner' and pr.revoked_at is null
 order by pr.page_id,pr.granted_at asc,pr.central_subject asc
) chosen
where p.id=chosen.page_id and p.owner_subject is null;

create unique index if not exists connect_page_roles_single_active_owner
 on connect.page_roles(page_id) where role='owner' and revoked_at is null;
