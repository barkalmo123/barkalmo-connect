# Consolidated implementation: phases 1–5

This document records code delivered in the consolidated PR and separates implemented code from production activation. A route or adapter is not considered live until its environment, database migration, identity, provider and end-to-end checks pass.

## Phase 1 — first-party social identity and network
Implemented in this branch:
- Existing Barkalmo Account session boundary and account-owned profile/settings APIs.
- Persistent account discovery (GET /api/v1/people), follow/unfollow (GET/POST/DELETE /api/v1/follows), feed read/write, comments, reactions, bookmarks and reposts.
- Persistent profile editing now saves display name, bio and visibility to the account-backed profile API; avatar references can be attached only after owner and malware-scan checks.
- Existing profile privacy, anonymous display identity, presence visibility and block-aware feed visibility remain in place.
- The community feed now attempts the persistent feed API when signed in and retains local/offline draft behavior if storage is unavailable.

Still gated:
- Central Account broker redeployment and end-to-end SSO verification.
- Database connection, profile provisioning for all accounts, and full RLS/policy tests.
- Search indexing, recommendations, content scheduling, collections and export/delete lifecycle acceptance.

## Phase 2 — personal Barkalmo AI agents
Existing code retained:
- Agent/model creation, private-by-default settings, encrypted owner knowledge, explicit sharing, conversations, chat history and authorized access checks.
- Agent mention endpoints and privacy controls remain part of the existing codebase.

Still gated:
- Barkalmo AI provider credentials/model availability and live service verification.
- Agent mentions in all post/comment/message surfaces, advanced agent collaboration and knowledge import pipelines.
- Production concurrency, abuse and privacy tests.

## Phase 3 — persistent messaging and realtime
Implemented in this branch:
- Conversation list and idempotent direct-conversation creation (GET/POST /api/v1/conversations).
- Participant-scoped direct and group message history, send, read-cursor updates and rate limiting (GET/POST/PATCH /api/v1/conversations/[conversationId]/messages).
- Group conversation creation with named group metadata, 2–50 total participants, account discoverability/profile checks, block checks and explicit invitation selection; group chats appear in the inbox.
- Durable notifications (GET/PATCH /api/v1/notifications).
- Authenticated recipient-scoped SSE event stream (GET /api/v1/events) and browser event bridge.
- Database activity triggers for follows, approved comments, reactions, approved messages and community membership.

Still gated:
- Live deployment against the configured Connect database and database migration application.
- Provider delivery workers for email and push notifications.
- Voice/video calls, TURN/signalling, message attachment lifecycle and full abuse/report UI.
- Owner-authorized group member listing and add/remove operations are now available through `/api/v1/conversations/[conversationId]/members`; members can leave without removing the owner. Invite links, role controls and group rename flows remain to be completed.
- SSE scale testing and production monitoring.

## Phase 4 — creator and media
Implemented in this branch:
- Server-only S3-compatible SigV4 presigned upload helper.
- Authenticated upload initiation with type/size allowlist and pending quarantine records (POST /api/v1/media/uploads).
- Signed scanner callback (POST /api/v1/media/scan-webhook) that can transition only a matching pending asset to clean/infected/error.
- Owner scan-status lookup and access-checked short-lived media download URLs.
- Creator Studio now exposes secure upload, scan-status check, and publish-after-clean flow; local offline drafts remain supported.

Still gated:
- Connect private bucket, S3 endpoint/region/access credentials and bucket CORS.
- Bouncer scanner webhook adapter configuration. The callback contract expects HMAC-SHA256 in x-connect-scanner-signature; confirm the provider can deliver this exact signed contract before enabling it.
- Video transcoding, thumbnail generation, captions, media playback/streaming, content delivery and retention/deletion lifecycle.
- Creator analytics, scheduling, live streams and monetization.

## Phase 5 — communities, safety and cross-device experience
Implemented in this branch:
- Persistent community directory and creation (GET/POST /api/v1/groups) with moderation-pending creation.
- Join/leave membership API (POST /api/v1/groups/[groupId]/membership), including pending requests for private groups.
- Durable activity notification triggers and realtime delivery.
- Existing Trust & Safety console, reporting schema, moderation audit chain, anonymous identity and presence controls are retained. A superadmin-only moderation report queue API now lists pending/reviewed/dismissed reports and queue counts; review actions remain gated until the allowed audit/state transition contract is verified.
- Responsive navigation: nested sidebar on small screens/tablets and existing top navigation on larger screens; Appearance is grouped under Settings.

Still gated:
- Moderator workflow acceptance, private-group invitation/approval UI, roles and appeals end-to-end.
- Android/iOS native PKCE session handling, secure token storage, push, offline conflict resolution and device testing.
- Linux/macOS/Windows packaging, accessibility/performance testing and production monitoring.

## Production activation requirements

Do not enable production traffic until all applicable items are complete:
1. Apply reviewed migrations to the dedicated Connect schema only; do not touch Shop commerce/Auth tables.
2. Configure CONNECT_DATABASE_URL and CONNECT_SESSION_SECRET as server-only secrets.
3. Verify the Central Account broker, issuer/audience, callback allowlist and session lifecycle; keep SSO disabled until verified.
4. Configure CONNECT_S3_ENDPOINT, CONNECT_S3_REGION, CONNECT_S3_BUCKET, CONNECT_S3_ACCESS_KEY_ID, CONNECT_S3_SECRET_ACCESS_KEY, and bucket CORS.
5. Configure CONNECT_BOUNCER_WEBHOOK_SECRET and verify the scanner can send the signed callback described above.
6. Run CI, database integration, security, accessibility, mobile and end-to-end tests; verify all live providers before changing readiness to ready.

The current implementation deliberately fails closed when these dependencies are absent. No credentials or secrets belong in this repository.


## Additional governance and post-context batch

Added on the same PR branch:
- Additive Connect migration adds optional location, activity and feeling labels to posts, with bounded text lengths. Location is a user-entered display label only; no coordinates or background location collection are introduced.
- Group membership now records a stable `joined_at` timestamp for succession ordering.
- Group ownership succession records pending transfers and a separate ownership audit history.
- Current owners can submit an alternative active member as an appeal nominee with a reason. Superadmins can schedule succession, approve an appeal for immediate succession, or cancel a pending transfer.
- The trusted database function processes due scheduled transfers, choosing an approved nominee when still an active member; otherwise it chooses the earliest active non-owner member, ordered by `joined_at` and subject. It updates the group creator and owner/member roles and writes an audit row.\n- Added `POST /api/internal/cron/group-ownership`, protected by a constant-time Bearer secret check against the server-only `CONNECT_CRON_SECRET`. It invokes only the due-transfer database function and returns the processed count; unauthorized requests fail closed.

Activation and limitations:
- Apply migration `20261221180000_connect_ownership_and_post_context.sql` to the dedicated Connect database before enabling these routes.
- Automatic execution still requires a Render Cron Job (or equivalent trusted scheduler) to POST to `/api/internal/cron/group-ownership` on a short interval (for example, every 15 minutes), with `CONNECT_CRON_SECRET` configured identically on the web service and cron job. The cron job must use HTTPS and must never expose the secret to the browser. The endpoint is implemented, but the production scheduler and secret are not yet configured; one-month automatic execution is therefore not yet live.
- Group owners can now view eligible active members and submit an alternative-successor appeal from the Communities UI. Superadmins have `/superadmin/ownership` to review appeals, schedule/cancel one-month transfers and nominate an active successor. Every Superadmin decision requires a reason and is written to `connect.group_ownership_admin_audit`.
- The feed API and composer now support optional location labels, activity labels and feeling labels. Location is user-entered display text only; there is no background location tracking.
- The feed exposes the viewer's selected reaction and the composer offers the existing supported reaction types: like, celebrate, support and insightful.
- A Superadmin-only account directory and profile-correction API/UI are now available at `/superadmin/accounts`. It supports Connect display-name and profile-visibility corrections with a mandatory reason and immutable audit record.
- This profile console does not mutate Central Account credentials, MFA, verified email, sessions, account suspension or identity recovery. Those require the Central Account management contract and action-level authorization.
- Page ownership is not implemented: the current verified database schema does not expose a page ownership model. It must be inspected and added before ownership transfer can be safely supported.


## Next governance and composer implementation batch

- Added `20261221190000_connect_superadmin_profile_audit.sql` for service-role-only audit history of Superadmin profile corrections.
- Added `GET/PATCH /api/v1/superadmin/accounts` and `/superadmin/accounts` UI. Only Superadmins can access the API. The UI supports searching accounts and editing display name/profile visibility with a mandatory reason.
- Extended `GET/POST /api/v1/feed` for optional `locationLabel`, `activityLabel`, and `feelingLabel`; the community composer displays these fields on posts.
- Added feed reaction projection and selection for the existing allowed reaction kinds (`like`, `celebrate`, `support`, `insightful`).
- Apply both migrations `20261221180000_connect_ownership_and_post_context.sql` and `20261221190000_connect_superadmin_profile_audit.sql` before using these additions.


## Superadmin report review workflow

- The existing user report endpoint accepts reports for profiles, posts, comments, messages, groups and clean media.
- The Superadmin report queue now includes target profile handle/display name when the target is an account, plus reporter, reason, explanation, type, target identifier and submission time.
- Added a Superadmin-only review action: reports can be marked reviewed or dismissed. A review note (minimum five characters) is mandatory.
- Report state changes and their notes are written transactionally to `connect.moderation_review_audit`; only service_role can access this audit table.
- Added the responsive `/superadmin/reports` screen with pending/reviewed/dismissed filters and counts, plus navigation from the account console.
- Apply migration `20261221200000_connect_moderation_review_audit.sql` before enabling review actions.
- A report decision records moderation review; it does not automatically suspend an account or delete content. Enforcement actions need separate explicit policy, authorization and audit controls.
