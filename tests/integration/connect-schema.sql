\set ON_ERROR_STOP on
begin;

do $$
declare
  table_count integer;
  unprotected_count integer;
  policy_count integer;
begin
  select count(*) into table_count
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'connect' and c.relkind = 'r';
  if table_count <> 35 then
    raise exception 'Expected 35 Connect tables, found %', table_count;
  end if;

  select count(*) into unprotected_count
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'connect' and c.relkind = 'r' and not c.relrowsecurity;
  if unprotected_count <> 0 then
    raise exception '% Connect tables do not have RLS enabled', unprotected_count;
  end if;

  select count(*) into policy_count
  from pg_policies where schemaname = 'connect';
  if policy_count <> 0 then
    raise exception 'Expected fail-closed zero browser RLS policies, found %', policy_count;
  end if;

  if has_schema_privilege('anon', 'connect', 'USAGE')
     or has_schema_privilege('authenticated', 'connect', 'USAGE') then
    raise exception 'Browser roles unexpectedly have Connect schema usage';
  end if;

  if has_table_privilege('anon', 'connect.profiles', 'select')
     or has_table_privilege('authenticated', 'connect.profiles', 'select') then
    raise exception 'Browser roles unexpectedly have Connect table access';
  end if;
end $$;

insert into connect.profiles (central_subject, handle, display_name)
values ('ci-subject-1', 'ci_user_1', 'CI User');

insert into connect.posts (author_subject, body, visibility, moderation_state)
values ('ci-subject-1', 'integration fixture', 'public', 'approved');

insert into connect.reactions (post_id, actor_subject, reaction_kind)
select id, 'ci-subject-1', 'like' from connect.posts where author_subject = 'ci-subject-1';

do $$
declare
  post_uuid uuid;
  kind text;
begin
  select id into post_uuid from connect.posts where author_subject = 'ci-subject-1';
  foreach kind in array array['like','celebrate','support','insightful'] loop
    update connect.reactions set reaction_kind = kind
    where post_id = post_uuid and actor_subject = 'ci-subject-1';
    if not found then raise exception 'Could not persist reaction kind %', kind; end if;
  end loop;
  begin
    update connect.reactions set reaction_kind = 'love'
    where post_id = post_uuid and actor_subject = 'ci-subject-1';
    raise exception 'Legacy reaction kind unexpectedly accepted';
  exception when check_violation then
    null;
  end;
end $$;

rollback;
