-- Barkalmo Connect: offline sync, official page, page roles and provider connections.
-- Apply only to the dedicated Connect database. Never run against Shop schemas.
BEGIN;
CREATE SCHEMA IF NOT EXISTS connect;

CREATE TABLE IF NOT EXISTS connect.pages (
  id uuid PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  display_name text NOT NULL,
  page_type text NOT NULL CHECK (page_type IN ('official','community','creator')),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO connect.pages (id, slug, display_name, page_type, verified_at)
VALUES ('b4a7a100-0b4a-4b4a-9b4a-000000000001', 'barkalmo-ecosystem', 'Barkalmo Ecosystem', 'official', now())
ON CONFLICT (slug) DO UPDATE SET display_name = EXCLUDED.display_name, page_type = EXCLUDED.page_type;

CREATE TABLE IF NOT EXISTS connect.page_roles (
  page_id uuid NOT NULL REFERENCES connect.pages(id) ON DELETE CASCADE,
  central_subject text NOT NULL,
  role text NOT NULL CHECK (role IN ('owner','admin','editor_publisher','analyst','read_only')),
  granted_by text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  PRIMARY KEY (page_id, central_subject)
);

CREATE TABLE IF NOT EXISTS connect.page_follows (
  page_id uuid NOT NULL REFERENCES connect.pages(id) ON DELETE CASCADE,
  central_subject text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (page_id, central_subject)
);

CREATE TABLE IF NOT EXISTS connect.page_content (
  id uuid PRIMARY KEY,
  page_id uuid NOT NULL REFERENCES connect.pages(id) ON DELETE CASCADE,
  author_subject text NOT NULL,
  content_kind text NOT NULL CHECK (content_kind IN ('post','story','reel')),
  body text NOT NULL DEFAULT '',
  media_object_keys text[] NOT NULL DEFAULT '{}',
  status text NOT NULL CHECK (status IN ('draft','scheduled','published','expired','removed')),
  scheduled_at timestamptz,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'published' OR published_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS page_content_feed_idx
  ON connect.page_content (page_id, published_at DESC)
  WHERE status = 'published';

CREATE TABLE IF NOT EXISTS connect.device_drafts (
  central_subject text NOT NULL,
  client_item_id uuid NOT NULL,
  content_kind text NOT NULL CHECK (content_kind IN ('post','story','reel','comment','profile-update')),
  payload jsonb NOT NULL,
  client_created_at timestamptz NOT NULL,
  client_updated_at timestamptz NOT NULL,
  server_updated_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  PRIMARY KEY (central_subject, client_item_id)
);
CREATE INDEX IF NOT EXISTS device_drafts_account_updated_idx
  ON connect.device_drafts (central_subject, client_updated_at DESC)
  WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS connect.offline_sync_events (
  id uuid PRIMARY KEY,
  central_subject text NOT NULL,
  client_event_id uuid NOT NULL,
  event_kind text NOT NULL CHECK (event_kind IN ('draft_upsert','draft_delete','post_publish','story_publish','reel_publish','profile_update')),
  payload jsonb NOT NULL,
  state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','processing','synced','needs_attention','failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_code text,
  server_resource_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (central_subject, client_event_id)
);
CREATE INDEX IF NOT EXISTS offline_sync_queue_idx
  ON connect.offline_sync_events (state, created_at)
  WHERE state IN ('queued','needs_attention','failed');

CREATE TABLE IF NOT EXISTS connect.provider_connections (
  id uuid PRIMARY KEY,
  central_subject text NOT NULL,
  provider text NOT NULL CHECK (provider IN ('facebook','instagram','tiktok','youtube','x','linkedin')),
  provider_account_id text NOT NULL,
  display_name text NOT NULL,
  granted_scopes text[] NOT NULL DEFAULT '{}',
  token_ciphertext bytea NOT NULL,
  refresh_token_ciphertext bytea,
  expires_at timestamptz,
  connected_at timestamptz NOT NULL DEFAULT now(),
  disconnected_at timestamptz,
  UNIQUE (central_subject, provider, provider_account_id)
);

CREATE TABLE IF NOT EXISTS connect.page_audit_events (
  id uuid PRIMARY KEY,
  page_id uuid NOT NULL REFERENCES connect.pages(id) ON DELETE CASCADE,
  actor_subject text NOT NULL,
  action text NOT NULL,
  target_id uuid,
  details jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE connect.pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE connect.page_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE connect.page_follows ENABLE ROW LEVEL SECURITY;
ALTER TABLE connect.page_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE connect.offline_sync_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE connect.device_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE connect.provider_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE connect.page_audit_events ENABLE ROW LEVEL SECURITY;

-- Client roles receive no direct table access. Server routes must validate the
-- Barkalmo Central Account session and enforce page role checks before writes.
REVOKE ALL ON connect.pages, connect.page_roles, connect.page_follows, connect.page_content, connect.offline_sync_events, connect.device_drafts, connect.provider_connections, connect.page_audit_events FROM PUBLIC, anon, authenticated;
COMMIT;
