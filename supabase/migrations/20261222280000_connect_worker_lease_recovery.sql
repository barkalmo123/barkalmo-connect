alter table connect.data_export_requests add column if not exists processing_started_at timestamptz;
alter table connect.media_transcode_jobs add column if not exists locked_at timestamptz;
alter table connect.federation_outbox add column if not exists locked_at timestamptz;
