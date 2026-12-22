alter table connect.live_room_participants add column if not exists rtc_peer_id uuid not null default gen_random_uuid();
create unique index if not exists live_room_participants_peer_id_idx on connect.live_room_participants(rtc_peer_id);
