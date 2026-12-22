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
  if table_count <> 71 then
    raise exception 'Expected 71 Connect tables after the consolidated expansion, found %', table_count;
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
     or has_table_privilege('authenticated', 'connect.ai_agent_knowledge', 'select')
     or has_table_privilege('anon', 'connect.creator_ledger_entries', 'select')
     or has_table_privilege('authenticated', 'connect.analytics_daily_rollups', 'select') then
    raise exception 'Browser roles unexpectedly have Connect table access';
  end if;
  if not has_table_privilege('service_role', 'connect.ai_agents', 'select')
     or not has_table_privilege('service_role', 'connect.ai_agent_knowledge', 'insert')
     or not has_table_privilege('service_role', 'connect.creator_ledger_entries', 'insert')
     or not has_table_privilege('service_role', 'connect.analytics_daily_rollups', 'select') then
    raise exception 'Server role is missing expected AI agent privileges';
  end if;
end $$;

insert into connect.profiles (central_subject, handle, display_name)
values ('ci-subject-1', 'ci_user_1', 'CI User'),
       ('ci-subject-2', 'ci_user_2', 'Second CI User'),
       ('ci-subject-3', 'ci_user_3', 'Third CI User');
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


-- Consolidated Connect 2.0 domain contract smoke tests.
insert into connect.conversations(conversation_type,created_by_subject)
values ('direct','ci-subject-1') returning id as ci_conversation_id \gset
insert into connect.conversation_participants(conversation_id,participant_subject,participant_role)
values (:'ci_conversation_id','ci-subject-1','owner'),(:'ci_conversation_id','ci-subject-2','member');
insert into connect.conversation_agent_participants(conversation_id,agent_id,invited_by_subject)
values (:'ci_conversation_id',:'ci_agent_id','ci-subject-1');
insert into connect.conversation_agent_consents(conversation_id,agent_id,participant_subject,decision)
values (:'ci_conversation_id',:'ci_agent_id','ci-subject-1','accepted'),
       (:'ci_conversation_id',:'ci_agent_id','ci-subject-2','accepted');
update connect.conversation_agent_participants
set participation_state='active',approved_by_subject='ci-subject-1',consented_at=now()
where conversation_id=:'ci_conversation_id' and agent_id=:'ci_agent_id';
insert into connect.conversation_participants(conversation_id,participant_subject,participant_role)
values (:'ci_conversation_id','ci-subject-3','member');
do $
begin
  if not exists(select 1 from connect.conversation_agent_participants
    where conversation_id=(select id from connect.conversations where created_by_subject='ci-subject-1' order by created_at asc limit 1)
      and participation_state='invited' and consented_at is null) then
    raise exception 'A new chat participant did not pause the existing AI agent pending consent';
  end if;
end $;

insert into connect.creator_profiles(creator_subject,public_name)
values ('ci-subject-1','CI Creator');
insert into connect.creator_ledger_entries(creator_subject,account_subject,entry_type,status,amount_minor,currency,idempotency_key)
values ('ci-subject-1','ci-subject-2','tip','confirmed',250,'KES','ci-tip-000001');
insert into connect.business_profiles(owner_subject,slug,business_name,category)
values ('ci-subject-1','ci-business','CI Business','technology')
returning id as ci_business_id \gset
insert into connect.business_staff(business_id,staff_subject,staff_role,granted_by_subject)
values (:'ci_business_id','ci-subject-2','analyst','ci-subject-1');
insert into connect.business_catalog_items(business_id,name,currency,price_minor)
values (:'ci_business_id','CI service','KES',5000);
insert into connect.collaboration_projects(owner_subject,title)
values ('ci-subject-1','CI collaboration')
returning id as ci_project_id \gset
insert into connect.collaboration_project_members(project_id,member_subject,member_role,granted_by_subject)
values (:'ci_project_id','ci-subject-1','owner','ci-subject-1'),(:'ci_project_id','ci-subject-2','contributor','ci-subject-1');
insert into connect.collaboration_tasks(project_id,created_by_subject,assigned_to_subject,title)
values (:'ci_project_id','ci-subject-1','ci-subject-2','Review release checklist');
insert into connect.topics(slug,display_name) values ('ci-topic','CI Topic') returning id as ci_topic_id \gset
insert into connect.profile_interests(profile_subject,topic_id,source)
values ('ci-subject-1',:'ci_topic_id','user');
insert into connect.recommendation_feedback(profile_subject,target_type,target_id,feedback)
values ('ci-subject-1','post','ci-post-1','not_interested');
insert into connect.events(owner_subject,title,event_mode,starts_at,ends_at,moderation_state)
values ('ci-subject-1','CI online event','online',now()+interval '1 day',now()+interval '2 days','approved')
returning id as ci_event_id \gset
insert into connect.event_attendees(event_id,attendee_subject,response)
values (:'ci_event_id','ci-subject-2','going');
insert into connect.live_rooms(host_subject,event_id,title,status)
values ('ci-subject-1',:'ci_event_id','CI live room','scheduled')
returning id as ci_room_id \gset
insert into connect.live_room_participants(room_id,participant_subject,participant_role)
values (:'ci_room_id','ci-subject-2','audience');
insert into connect.external_identity_links(profile_subject,provider_key,provider_subject,provider_handle,connection_state)
values ('ci-subject-1','example-social','external-subject-1','ci_handle','pending');
insert into connect.analytics_daily_rollups(scope_type,scope_id,metric_key,metric_day,metric_value,sample_size)
values ('creator','ci-subject-1','post_views',current_date,12,12);
insert into connect.device_installations(profile_subject,platform,device_label)
values ('ci-subject-1','android','CI device');
insert into connect.data_export_requests(profile_subject,export_format,status)
values ('ci-subject-1','json','requested');


do $$
declare
  test_conversation_id uuid;
  test_agent_id uuid;
begin
  insert into connect.conversations(conversation_type,created_by_subject)
  values ('direct','ci-subject-1') returning id into test_conversation_id;
  select id into test_agent_id from connect.ai_agents where name='CI personal agent' and owner_subject='ci-subject-1';
  begin
    insert into connect.conversation_agent_participants(conversation_id,agent_id,invited_by_subject,participation_state)
    values (test_conversation_id,test_agent_id,'ci-subject-1','active');
    raise exception 'Agent participation unexpectedly activated without explicit consent timestamp';
  exception when check_violation then null;
  end;
  begin
    insert into connect.creator_ledger_entries(creator_subject,entry_type,amount_minor,currency,idempotency_key)
    values ('ci-subject-1','tip',100,'KES','ci-tip-000001');
    raise exception 'Duplicate creator ledger idempotency key unexpectedly accepted';
  exception when unique_violation then null;
  end;
end $$;

rollback;
