create or replace function connect.enqueue_external_notification_delivery()
returns trigger language plpgsql security definer set search_path=connect,pg_temp as $$
declare pref record; target_url text; preview text;
begin
 preview=coalesce(new.safe_preview,'You have a new Barkalmo Connect notification');
 target_url=case new.category when 'messages' then '/messages' when 'communities' then '/communities' when 'security' then '/settings' else '/community' end;
 for pref in
  select channel from connect.notification_preferences
  where central_subject=new.recipient_subject and category=new.category and channel in ('email','push') and frequency='immediate'
 loop
  insert into connect.notification_outbox(recipient_subject,channel,template_key,payload)
  values(new.recipient_subject,pref.channel,'connect_notification',
   case when pref.channel='email' then jsonb_build_object('subject','Barkalmo Connect: new update','text',preview||E'\n\nOpen Barkalmo Connect: '||target_url,'url',target_url)
        else jsonb_build_object('title','Barkalmo Connect','body',preview,'url',target_url) end);
 end loop;
 return new;
end $$;
drop trigger if exists connect_notification_delivery_enqueue on connect.notifications;
create trigger connect_notification_delivery_enqueue after insert on connect.notifications
for each row execute function connect.enqueue_external_notification_delivery();
revoke all on function connect.enqueue_external_notification_delivery() from public,anon,authenticated;
