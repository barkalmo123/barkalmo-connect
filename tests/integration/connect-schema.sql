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
  if table_count <> 43 then
    raise exception 'Expected 43 Connect tables, found %', table_count;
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
     or has_table_privilege('authenticated', 'connect.profiles', 'select')
     or has_table_privilege('anon', 'connect.ai_agents', 'select')
     or has_table_privilege('authenticated', 'connect.ai_agent_knowledge', 'select') then
    raise exception 'Browser roles unexpectedly have Connect table access';
  end if;
  if not has_table_privilege('service_role', 'connect.ai_agents', 'select')
     or not has_table_privilege('service_role', 'connect.ai_agent_knowledge', 'insert') then
    raise exception 'Server role is missing expected AI agent privileges';
  end if;
end $$;

insert into connect.profiles (central_subject, handle, display_name)
values ('ci-subject-1', 'ci_user_1', 'CI User'),
       ('ci-subject-2', 'ci_user_2', 'Second CI User');
insert into connect.profile_settings(central_subject,anonymous_mode,anonymous_display_name,presence_visibility)
values ('ci-subject-1',true,'Private Builder','nobody');
insert into connect.ai_models(owner_subject,name,model_key,system_instructions)
values ('ci-subject-1','My CI model','barkalmo-balanced','Stay concise.')
returning id as ci_model_id \gset
insert into connect.ai_agents(owner_subject,model_id,name,visibility)
values ('ci-subject-1', :'ci_model_id','CI personal agent','private')
returning id as ci_agent_id \gset
insert into connect.ai_agent_shares(agent_id,owner_subject,recipient_subject,permission)
values (:'ci_agent_id','ci-subject-1','ci-subject-2','chat');


insert into connect.posts (author_subject, body, visibility, moderation_state)
values ('ci-subject-1', 'integration fixture', 'public', 'approved');

insert into connect.reactions (post_id, actor_subject, reaction_kind)
select id, 'ci-subject-1', 'like' from connect.posts where author_subject = 'ci-subject-1';
insert into connect.ai_agent_mentions(post_id,agent_id,mentioned_by_subject)
select p.id, :'ci_agent_id'::uuid, 'ci-subject-1'
from connect.posts p where p.author_subject='ci-subject-1';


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
