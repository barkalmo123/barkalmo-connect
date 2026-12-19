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
- Dedicated Connect database schema plan defining proposed tables, isolation, RLS boundaries and the controlled migration sequence.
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
- Central Account OIDC issuer/discovery/JWKS, audience, subject and callback contract.
- Verified Central Account session adapter, concrete persistence adapters and mounted API routes for profiles, follows, reactions, bookmarks, reposts, communities, feeds, comments, messaging and notifications; SSE route activation, delivery workers and external email/push adapters.
- Dedicated Connect schema migration and RLS/grant review in the selected Shop Supabase project. The schema plan is documentation only; no remote database objects have been created.
- Distributed rate-limit and durable idempotency adapters, route enforcement, concurrency tests and operational monitoring.
- Concrete Supabase/PostgreSQL driver, Connect subject mapping implementation, API route wiring and database RLS; all SQL repository adapters remain disconnected from a live database.
- Runtime Supabase Storage S3 adapter and Bouncer integration, private bucket provisioning, scan webhook/API wiring, upload routes, and video processing. The S3/Bouncer adapter contracts and security lifecycle documentation are in the repository.
- Provider-specific OAuth apps, official API approvals, scopes, quotas and pricing.
- End-to-end, accessibility, performance, abuse and security verification.
- Latest verified CI run #149 passed ESLint, TypeScript typecheck and Next.js production build for commit `d686abcea9d6fede8ec7cc3c1a1ac1eac47fb960`; subsequent readiness, security-header and deployment-documentation commits still require a fresh run.
- Production Render service creation and deployment.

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
