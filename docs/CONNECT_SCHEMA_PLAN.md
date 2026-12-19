# Barkalmo Connect database schema plan

Status: applied remotely on 2026-12-19 to Barkalmo shop (`flmdzwstbjueowvkfhug`). The dedicated `connect` schema contains 26 tables; RLS is enabled on all 26. `anon` and `authenticated` have no schema usage; `service_role` has server-only schema access.

## 1. Target and isolation

Target Supabase project: Barkalmo shop  
Project ref: flmdzwstbjueowvkfhug  
Region: eu-central-1  
Target schema: connect

Hard boundaries:
- Do not create Connect tables, functions, policies, triggers, or views in public.
- Do not alter Shop commerce tables, their data, grants, RLS policies, triggers, or indexes.
- Do not alter Shop Auth configuration, providers, templates, users, or identity records.
- Do not modify Cinema, HR, investor, family, or Barkalmo core schemas.
- Do not treat Shop Auth as Barkalmo Central Account.
- The initial schema migration was applied through the Supabase migration API after owner authorization. The exact applied SQL is recorded at `supabase/migrations/20261219150002_connect_initial_schema.sql`.

## 2. Identity boundary

All Connect records use an immutable Central Account subject (central_subject) as the external identity key. It is not a Shop profile ID and is not an Auth user ID unless the authoritative Central Account contract explicitly proves that mapping.

The server must validate the Central Account token/session before constructing a request actor. Client-supplied actor IDs are never authoritative.

The identity integration remains blocked until issuer/discovery URL, JWKS, audience, stable sub, PKCE client registration, redirect URIs, claims/scopes, expiry and logout/revocation semantics are confirmed.

## 3. Proposed tables

All tables below are to be created inside connect.

### Identity and profiles
- profiles: one row per Central Account subject; unique normalized handle; display name, bio, avatar media reference, visibility, timestamps.
- profile_settings: per-user discoverability, mention, notification and privacy preferences.

### Social graph and content
- follows: follower subject, followed subject, state, timestamps; unique pair; no self-follow.
- blocks: blocker subject, blocked subject; unique pair; no self-block.
- mutes: muter subject, muted subject; unique pair.
- posts: author subject, body, visibility, moderation state, timestamps, optional edit timestamp.
- post_media: ordered post-to-media attachment links.
- comments: post, author, optional parent comment, body, moderation state, timestamps.
- reactions: post, actor, reaction kind; one reaction per actor/post unless product policy later permits multiple.
- bookmarks: private actor-to-post relation.
- reposts: actor, original post, optional commentary, timestamps; unique actor/post.
- groups: creator, unique slug, name, description, visibility and moderation state.
- group_memberships: group, member subject, role, membership state, timestamps; unique group/member.

### Messaging and notifications
- conversations: conversation type, creator, timestamps.
- conversation_participants: conversation, Central Account subject, participant state.
- messages: conversation, sender subject, body, moderation state, client idempotency key, timestamps.
- message_attachments: ordered message-to-media references.
- message_read_cursors: per participant/conversation last-read message and timestamp.
- notifications: recipient, actor (nullable), category, safe preview, target reference, read state, timestamps.
- notification_preferences: subject, channel, category, frequency; unique subject/channel/category.
- notification_deliveries: notification, recipient, channel, delivery state, retry metadata, provider message ID; worker-only mutation.
- realtime_events: recipient-scoped event envelope, sequence/cursor, event type and safe payload; append-only to application roles.

### Media and moderation
- media_assets: owner subject, private object key, declared and detected content type, byte size, checksum, scan state, scanner version and timestamps.
- moderation_reports: reporter, target type/id, reason, explanation, review state and timestamps.
- moderation_actions: moderator, target, action, reason code and audit timestamp.
- moderation_appeals: appellant, action/report reference, appeal text, review state and timestamps.

## 4. RLS and privilege model

- Enable RLS on every user-data table.
- Revoke default broad access; grant only the minimum required schema/table privileges.
- Browser clients receive no direct write privileges to moderation, delivery, realtime append, media scan state, or worker-owned fields.
- Prefer server-side repository adapters using a narrowly scoped server credential. Never expose service-role credentials to browsers.
- Policies must derive ownership from a validated identity mapping, not request-body subject values.
- Private bookmarks, settings, read cursors and notifications are owner-only.
- Blocks are enforced in both directions for content visibility, discovery, follows and messaging.
- Mutes are directional and do not imply a block.
- Private profiles and followers-only posts require server-side relationship checks.
- Message reads/writes require active conversation participation and block/safety checks.
- Moderation access is restricted to explicitly authorized moderator roles, with auditable actions.
- Delivery workers may claim and update only eligible delivery rows; client roles cannot impersonate workers.
- Realtime reads are recipient-scoped and support cursor-based replay without leaking other recipients' events.

RLS policies must be reviewed against the final Central Account identity mapping before activation. Do not invent a JWT claim or SQL helper until the issuer contract is verified.

## 5. Data integrity and operational controls

- Use UUID primary keys for Connect-owned entities.
- Use UTC timestamps and database-generated creation/update timestamps.
- Add unique constraints for handles, membership pairs, follows, reactions, bookmarks, reposts and idempotency keys.
- Add foreign keys within the connect schema only.
- Index feed ordering, author timelines, comments by post, group memberships, conversation messages, recipient notifications, delivery due times and realtime cursors.
- Use bounded cursor pagination; avoid unbounded feed/message queries.
- Store media privately; publish only after server inspection and malware scan succeed.
- Never persist provider access tokens in ordinary profile or social tables. If external account linking is later approved, use a separately reviewed encrypted token vault design.
- Add retention and deletion workflows only after legal/product retention policy is approved.

## 6. Migration record (applied)

Applied migration: `20261219150002_connect_initial_schema`.

The migration created only objects in `connect`, enabled RLS on every table, revoked schema/table access from `public`, `anon`, and `authenticated`, and granted server-side table access to `service_role`. Verification returned 26 base tables, 26 RLS-enabled tables, no `anon` or `authenticated` schema usage, and no `connect_*` tables in `public`. The project migration history records the applied version. The SQL source is preserved in `supabase/migrations/20261219150002_connect_initial_schema.sql`.

## 7. Current implementation status

The Connect schema is live. The Barkalmo Ecosystem Account Centre SSO client `connect` is registered in the central SSO broker, and the Connect app now has a PKCE start/callback flow plus an encrypted HttpOnly session cookie. The Render service is created on the Free plan. The application database driver and repository wiring are still pending; until those are configured, feed, comments, follows and messages remain preview-only. The private S3 bucket and Bouncer runtime integration have not been provisioned.
