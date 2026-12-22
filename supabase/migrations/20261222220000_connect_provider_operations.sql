-- Provider-backed payment, OAuth, export and media-processing contracts.
alter table connect.data_export_requests add column if not exists result_payload bytea;
alter table connect.data_export_requests add column if not exists result_mime text;
alter table connect.data_export_requests add column if not exists result_filename text;
alter table connect.data_export_requests add column if not exists result_checksum text;
alter table connect.data_export_requests add column if not exists result_bytes bigint;
alter table connect.data_export_requests add column if not exists last_error text;

create table connect.external_oauth_states (
 id uuid primary key default gen_random_uuid(),
 profile_subject text not null references connect.profiles on delete cascade,
 provider_key text not null check(provider_key in ('google','meta','tiktok','x')),
 state_hash text not null unique,
 pkce_verifier text not null,
 redirect_uri text not null,
 expires_at timestamptz not null,
 consumed_at timestamptz,
 created_at timestamptz not null default now()
);
create index external_oauth_states_expiry_idx on connect.external_oauth_states(expires_at);
create table connect.external_oauth_credentials (
 external_identity_id uuid primary key references connect.external_identity_links on delete cascade,
 access_token_ciphertext bytea not null,
 refresh_token_ciphertext bytea,
 token_type text,
 expires_at timestamptz,
 updated_at timestamptz not null default now()
);
alter table connect.external_oauth_states enable row level security;
alter table connect.external_oauth_credentials enable row level security;
revoke all on connect.external_oauth_states,connect.external_oauth_credentials from public,anon,authenticated;
grant select,insert,update,delete on connect.external_oauth_states to service_role;
grant select,insert,update,delete on connect.external_oauth_credentials to service_role;

alter table connect.data_export_requests add constraint data_export_result_ready_check
 check(status<>'ready' or (private_object_key is not null and result_mime is not null and result_filename is not null and result_checksum is not null and result_bytes is not null));
