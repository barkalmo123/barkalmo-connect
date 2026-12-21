-- Durable notification and realtime fan-out for first-party Connect activity.
-- All writes are server/database mediated; no browser grants are added.
create or replace function connect.emit_activity_event(
  p_recipient text,
  p_actor text,
  p_category text,
  p_preview text,
  p_target_type text,
  p_target_id text,
  p_event_type text
) returns void
language plpgsql
security definer
set search_path = pg_catalog, connect
as $$
begin
  if p_recipient is null or p_actor is null or p_recipient = p_actor then
    return;
  end if;
  if exists (
    select 1 from connect.blocks b
    where (b.blocker_subject = p_recipient and b.blocked_subject = p_actor)
       or (b.blocker_subject = p_actor and b.blocked_subject = p_recipient)
  ) then
    return;
  end if;
  insert into connect.notifications(recipient_subject, actor_subject, category, safe_preview, target_type, target_id)
  values (p_recipient, p_actor, p_category, left(coalesce(p_preview,''),280), p_target_type, p_target_id);
  insert into connect.realtime_events(recipient_subject,event_version,event_type,payload)
  values (p_recipient,1,p_event_type,jsonb_build_object('category',p_category,'targetType',p_target_type,'targetId',p_target_id));
end;
$$;

create or replace function connect.notify_on_follow_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, connect
as $$
begin
  if tg_op='INSERT' and new.state in ('pending','accepted') then
    perform connect.emit_activity_event(
      new.followed_subject,new.follower_subject,'social',
      case when new.state='pending' then 'Someone requested to follow you.' else 'Someone followed you.' end,
      'profile',new.follower_subject,'follow.updated'
    );
  elsif tg_op='UPDATE' and old.state='pending' and new.state='accepted' then
    perform connect.emit_activity_event(
      new.follower_subject,new.followed_subject,'social',
      'Your follow request was accepted.','profile',new.followed_subject,'follow.accepted'
    );
  end if;
  return new;
end;
$$;
create trigger connect_follow_activity
after insert or update of state on connect.follows
for each row execute function connect.notify_on_follow_change();

create or replace function connect.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, connect
as $$
declare post_author text;
begin
  if new.moderation_state='approved' and (tg_op='INSERT' or old.moderation_state is distinct from new.moderation_state) then
    select author_subject into post_author from connect.posts where id=new.post_id;
    perform connect.emit_activity_event(post_author,new.author_subject,'social','Someone commented on your post.','post',new.post_id::text,'post.comment');
  end if;
  return new;
end;
$$;
create trigger connect_comment_activity
after insert or update of moderation_state on connect.comments
for each row execute function connect.notify_on_comment();

create or replace function connect.notify_on_reaction()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, connect
as $$
declare post_author text;
begin
  select author_subject into post_author from connect.posts where id=new.post_id;
  perform connect.emit_activity_event(post_author,new.actor_subject,'social','Someone reacted to your post.','post',new.post_id::text,'post.reaction');
  return new;
end;
$$;
create trigger connect_reaction_activity
after insert on connect.reactions
for each row execute function connect.notify_on_reaction();

create or replace function connect.notify_on_message_approval()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, connect
as $$
declare participant record;
begin
  if new.moderation_state='approved' and (tg_op='INSERT' or old.moderation_state is distinct from new.moderation_state) then
    update connect.conversations set updated_at=now() where id=new.conversation_id;
    for participant in
      select participant_subject from connect.conversation_participants
      where conversation_id=new.conversation_id and participant_state='active'
        and participant_subject<>new.sender_subject
    loop
      perform connect.emit_activity_event(participant.participant_subject,new.sender_subject,'messages','You received a new message.','conversation',new.conversation_id::text,'message.created');
    end loop;
  end if;
  return new;
end;
$$;
create trigger connect_message_activity
after insert or update of moderation_state on connect.messages
for each row execute function connect.notify_on_message_approval();

create or replace function connect.notify_on_group_membership()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, connect
as $$
declare owner_subject text;
begin
  if new.membership_state in ('active','pending') and (tg_op='INSERT' or old.membership_state is distinct from new.membership_state) then
    select creator_subject into owner_subject from connect.groups where id=new.group_id;
    perform connect.emit_activity_event(owner_subject,new.member_subject,'communities',
      case when new.membership_state='pending' then 'A member requested to join your community.' else 'A member joined your community.' end,
      'community',new.group_id::text,'community.membership');
  end if;
  return new;
end;
$$;
create trigger connect_group_membership_activity
after insert or update of membership_state on connect.group_memberships
for each row execute function connect.notify_on_group_membership();

-- Functions are callable only by the database owner/service context, not browser roles.
revoke all on function connect.emit_activity_event(text,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function connect.notify_on_follow_change() from public, anon, authenticated;
revoke all on function connect.notify_on_comment() from public, anon, authenticated;
revoke all on function connect.notify_on_reaction() from public, anon, authenticated;
revoke all on function connect.notify_on_message_approval() from public, anon, authenticated;
revoke all on function connect.notify_on_group_membership() from public, anon, authenticated;
