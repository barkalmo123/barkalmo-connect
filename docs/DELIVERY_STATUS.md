# Delivery status — 2026-12-19

This status distinguishes interactive prototypes and code contracts from production capabilities.

## Repository milestones completed as previews/contracts
- Responsive Next.js shell and prototype-aligned community feed.
- Local post composer, reactions, comments, reposts, bookmarks and follow toggles.
- Discover and local profile-editing previews.
- Local conversation inbox and message composer.
- Communities directory with local create/join/leave interactions.
- Notifications center with local read/unread controls.
- Notification preference, delivery-job, unread-count, mark-all-read, real-time event and reconnect cursor contracts.
- Dependency-injected authenticated application services for feed reads, post creation, comment reads/writes and conversation message sends.
- Safe HTTP error mapping and explicit fail-closed response helper for unconfigured identity/database adapters.
- Authenticated application services and persistence ports for profiles, follows, reactions, bookmarks, reposts and community creation/membership.
- Message idempotency, edit/delete and per-participant read cursor contracts.
- Server-side notification routing and real-time recipient safety policy helpers.
- Provider-neutral TypeScript adapter contract and official-provider review matrix.
- Applied isolated Connect schema migration `20261219150002_connect_initial_schema` in Barkalmo shop, with 35 dedicated tables and RLS enabled; client roles remain ungranted and the schema is server-only pending verified identity and policy design.
- Persistence-independent rate-limit and idempotency contracts, with conservative policy defaults and explicit production adapter requirements.
- Server-only persistence boundary contracts for parameterized queries, atomic transactions and Central Account subject mapping isolated from Shop identities.
- First SQL repository adapters for profiles and follows, including private-profile visibility, mutual-block checks and cursor-paginated relationship reads; adapters remain unwired until schema and identity are configured.
- SQL adapters for feed/posts, comments and reactions, including visibility checks, media ownership/scan checks, parent-comment validation and duplicate-reaction upserts; adapters remain unwired pending schema and identity.
- SQL adapters for bookmarks, reposts and communities, including private bookmark ownership, public-only reposting, private-community membership visibility, pending join requests and atomic owner membership creation; adapters remain unwired pending schema and identity.
- SQL messaging repository for participant-scoped conversation reads, idempotent sends, clean owned attachments, sender-only edit/delete and monotonic read cursors; adapter remains unwired pending schema and identity.
- SQL notification, preference and delivery repositories for recipient-scoped notification listing/read state, in-app preference protection, idempotent delivery enqueue and concurrency-safe worker claiming; adapters remain unwired pending schema and identity.
- Durable realtime event repository with recipient-scoped replay, version/type validation, bounded payloads, idempotent event IDs and ordered reconnect cursors; adapter remains unwired pending schema and identity.
- Framework-independent Server-Sent Events response primitive with server-derived actor boundary, recipient-scoped replay, opaque reconnect cursors, heartbeat frames, bounded polling and disconnect cancellation; deliberately not mounted as a route.\n- Safe, non-cached runtime readiness endpoint at `/api/v1/status`, reporting only whether Central Account, dedicated database, Supabase S3 and Bouncer configuration values are present; it fails closed with HTTP 503 while setup is incomplete.\n- Server environment template with placeholders only; no credentials or secrets committed.\n- Baseline HTTP security headers and release/deployment plan for `connect.barkalmo.co.ke`, preserving the existing apex website and requiring owner approval before Render or DNS changes.

## Still blocked on verification or external approval
- Central Account product SSO broker deployment and end-to-end browser acceptance; the Connect registration and exact callback allowlist are committed/applied, but the central API deployment is still blocked by exhausted Render pipeline minutes.
- Verified Central Account session adapter, concrete persistence adapters and mounted API routes for profiles, follows, reactions, bookmarks, reposts, communities, feeds, comments, messaging and notifications; SSE route activation, delivery workers and external email/push adapters.
- Connect RLS policy design and tests: 35 tables currently have RLS enabled but no policies; this is fail-closed because `anon` and `authenticated` have no schema usage or table grants. Do not grant client access until Central Account identity mapping and policies are verified.
- Distributed rate-limit and durable idempotency adapters, route enforcement, concurrency tests and operational monitoring.
- Concrete Supabase/PostgreSQL driver, Connect subject mapping implementation, API route wiring and database RLS; all SQL repository adapters remain disconnected from a live database.
- Runtime Supabase Storage S3 adapter and Bouncer integration, private bucket provisioning, scan webhook/API wiring, upload routes, and video processing. The S3/Bouncer adapter contracts and security lifecycle documentation are in the repository.
- Provider-specific OAuth apps, official API approvals, scopes, quotas and pricing.
- End-to-end, accessibility, performance, abuse and security verification.
- Latest verified CI run #210 passed ESLint, TypeScript typecheck and Next.js production build for commit 91a30b0b2c7b8e3a16ecf1d833a52acfc63ede2f. The follow-up platform foundation batch is being validated separately.
- Production data access and server APIs remain gated on verified Central Account identity, least-privilege server credentials, policy tests, and database adapter wiring.

## Release controls
- No production deployment or Render service creation without explicit owner approval.
- No paid service, API tier, credits, or hosting commitment without explicit owner approval.
- No remote database DDL until the migration has been created through the approved Supabase CLI workflow, reviewed, and explicitly approved.
- Preview-only interactions must never be described as persistent, delivered, or visible to other users.


## 2026-12-19 deployment and identity update
- Created the `barkalmo-connect` Render web service on the Free plan in Frankfurt, linked to `barkalmo123/barkalmo-connect` main.
- Added the Barkalmo Ecosystem Account Centre product client `connect`, its exact callback allowlist and central SSO registration migration. Connect uses the existing Account Centre for sign-in; it does not create its own password store.
- Added Connect's PKCE sign-in start/callback, single-use broker exchange, encrypted HttpOnly session cookie, session inspection and sign-out endpoints.
- Applied the isolated Connect schema migration to Barkalmo shop: 26 tables, all with RLS; browser API roles have no schema access.
- Production persistence, media storage and Bouncer scanning remain gated on server-side database/S3/Bouncer credentials and adapter wiring. The current feed interactions remain preview data. The Free-tier Render preview is live at https://barkalmo-connect.onrender.com. Account Centre sign-in is intentionally disabled until the central Ecosystem API deploy is restored; Render reports pipeline_minutes_exhausted for that existing API service. The custom domain has not been configured.


## Account and Trust Centre update
- Expanded Account & Trust Centre UI with Account, Privacy, Security, Notifications, Blocked Accounts, Terms, Privacy & Data, Account Status and Appeals sections.
- Added draft Terms and Privacy pages; both require legal/operator details and review before being treated as production contracts.
- Added pure trust-safety contracts for automated review findings, Superadmin alerts, manager assignments, high-impact sanction approvals, sanction amendments and independent appeal review.
- Added operational security and due-process documentation. These are not yet a live moderation engine or privileged admin console; the current schema lacks case assignments, evidence/risk summaries, explicit approval/delegation records, lifecycle requests and append-only audit amendments.
- The Account Settings controls remain preview-only until authenticated APIs and trusted persistence are wired. No account has been deactivated, suspended, terminated or deleted by this work.


## Privileged Trust & Safety console milestone
- Added `/admin/trust-safety` as a locked console entry. It exposes no case records or enforcement controls until verified Central Account identity, role resolution, MFA, persistence and audit adapters are active.
- Added `/api/v1/admin/trust-safety` GET/POST fail-closed boundary (HTTP 503 until those adapters are wired).
- Added case transition, manager assignment scope, high-impact approval, independent appeal, lifecycle separation, case visibility and immutable audit contracts in `lib/social/trust-safety-workflow.ts`.
- Added implementation and release gates in `docs/TRUST_SAFETY_CONSOLE_IMPLEMENTATION.md`.
- No production enforcement, suspension, termination, deletion or account change has been activated by this milestone.


## Trust & Safety database extension — applied
- Applied migration `20261219154530_connect_trust_safety_casework_and_audit` to the isolated `connect` schema in Supabase project `flmdzwstbjueowvkfhug` (Barkalmo shop / Shop with mose).
- Added trust cases, evidence references, scoped manager assignments, proposed/approved decisions, independent appeal records, time-bounded role grants, account lifecycle events, risk assessments and append-only audit events.
- All 35 Connect tables have RLS enabled. The `connect` schema and tables remain unavailable to `anon` and `authenticated`; no browser grants or policies were added. Server-side privileged adapters must verify Central Account identity and roles before using the service role.
- Audit event table has insert/select grants only for service_role and a trigger rejecting update/delete. Hash chaining fields are present, but application-side canonical hashing and external tamper-evident retention still need implementation.
- Verification confirmed 35 Connect tables and migration history entry. Security advisor continues to report RLS-enabled/no-policy notices by design because Connect is not browser-exposed; it also reports pre-existing Shop public-schema findings which were not changed.
- This migration creates data structures only. It does not activate automated account punishment, manager access, user account suspension or deletion.


## Consolidated platform stages 1–8 — foundation batch
- Added canonical SHA-256 audit event hashing, chain verification and transactional Trust & Safety repository operations for report-to-case promotion, scoped manager assignment, appeals, risk assessments and active role reads. The repository code is not mounted to public routes; identity and role resolution must be completed first.
- Added authenticated /api/v1/me session introspection with no-store responses and explicit capability readiness flags. It does not expose privileged role claims or pretend the social database is connected.
- Added a fail-closed external provider registry for WhatsApp Business, Facebook Pages, Instagram, TikTok, X, LinkedIn, YouTube, Reddit and Pinterest. All providers remain disabled pending official review and owner approval.
- Added a Next.js installable-web manifest and a separate Expo Android/iOS shell with app identifiers and deep-link scheme. Native sign-in, push, upload, store signing and release are not enabled.
- Updated architecture and delivery records to reflect the actual applied 35-table schema and the Account Centre broker deployment blocker.
- This batch does not create secrets, enable provider access, provision storage, grant browser database access, alter Shop/Auth data, or deploy the new commit.


## 2026-12-20 — independent social network decision and coordinated delivery plan
- Owner confirmed Barkalmo Connect must operate as its own independent social network, not as an external-social account aggregator.
- Replaced the Social Connections UI with a first-party network hub linking feed, Discover, Communities, Messages, Notifications and Creator Studio.
- Rewrote the provider policy and README: no third-party social OAuth/API credentials, provider reviews, external accounts or cross-posting are prerequisites for core Connect use.
- Consolidated the remaining work into one coordinated six-workstream delivery: identity/profiles; social graph and publishing; messaging/realtime; first-party media; communities and trust/safety; offline sync and cross-device acceptance.
- These UI and policy changes do not make backend foundations live. The existing social SQL repositories are not wired to a verified Central Account identity adapter or live Connect database driver. Connect RLS remains fail-closed with no browser grants; no new database policies, credentials, storage buckets, paid services or production deployments were created by this change.
- Next implementation gate: complete and verify the server-only identity/database adapter and least-privilege authorization before mounting persistent social APIs. Then implement the six workstreams against the dedicated `connect` schema and run end-to-end tests. Do not alter Shop commerce tables, public schema or shared Auth configuration.


## 2026-12-20 — identity boundary hardening
- Hardened encrypted session parsing with a maximum token size, strict base64url input checks, exact AES-GCM nonce/tag lengths, minimum ciphertext size and bounded identity claim lengths.
- Removed the global `isSuperAdmin` claim from the general `/api/v1/me` response. Connect-specific privileged roles must be resolved independently from trusted Connect role records after identity verification; a central account flag is not authorization for Connect moderation or administration.
- Added `Vary: Cookie` to unauthenticated session introspection responses as well as authenticated responses, while retaining no-store cache controls.
- These changes harden the boundary only. They do not enable SSO, provision users, connect the database, or activate persistent social APIs.


## 2026-12-20 — Connect persistence schema alignment
- Reconciled profile/follow, feed/comment/reaction, bookmark/repost/community, direct-message/read-cursor, notification-preference/delivery and realtime-event SQL adapters with the checked-in `connect` migrations.
- Corrected moderation visibility so pending posts, comments, messages and communities are limited to their authors/creators until approved; preserved block checks and membership checks in relevant reads and writes.
- Added scoped case-assignment enforcement before Trust & Safety risk assessments and bounded profile/follow pagination.
- CI has passed for the earlier schema-alignment commits; the newest commits are still being validated. SQL integration tests against an isolated database remain outstanding.
- This is code-only work. It does not apply migrations, grant browser access, connect the live database, enable SSO, or deploy production services.



## 2026-12-21 — reaction contract correction and latest CI
- The SQL schema's initial reaction constraint allowed `like/love/care/laugh/wow/sad/angry`, while the current TypeScript social contract accepts `like/celebrate/support/insightful`. This mismatch could reject valid domain reactions at the database boundary.
- Added `20261221110000_connect_reaction_domain_alignment.sql` to align the database constraint with the current domain contract. This migration is committed but has **not** been applied to Supabase; review and explicit approval are required before application.
- Latest CI for commit `8230cdc48b674183f55c2fbd0f1529a398358f3e` completed successfully: ESLint, TypeScript typecheck and Next.js production build all passed. Four installer workflow runs for that same commit also completed successfully.
- Installer workflow success verifies artifact builds only. Android and Windows native launch failures reported during device testing remain unresolved until tested and diagnosed on the actual target devices.
- Automated CI currently runs lint, typecheck and build; the repository tree has no committed test/spec files. SQL integration, transaction/authorization and device runtime acceptance remain outstanding.
- No database migration, production deployment, DNS change, or live identity/database activation was performed by this update.
