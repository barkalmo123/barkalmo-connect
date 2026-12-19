# Delivery status — 2026-12-19

This status distinguishes interactive prototypes and code contracts from production capabilities.

## Repository milestones completed as previews/contracts
- Responsive Next.js shell and prototype-aligned community feed.
- Local post composer, reactions, comments, reposts, bookmarks and follow toggles.
- Discover and local profile-editing previews.
- Local conversation inbox and message composer.
- Communities directory with local create/join/leave interactions.
- Notifications center with local read/unread controls.\n- Notification preference, delivery-job, unread-count, mark-all-read, real-time event and reconnect cursor contracts.\n- Dependency-injected authenticated application services for feed reads, post creation, comment reads/writes and conversation message sends.\n- Safe HTTP error mapping and explicit fail-closed response helper for unconfigured identity/database adapters.
- Authenticated application services and persistence ports for profiles, follows, reactions, bookmarks, reposts and community creation/membership.\n- Message idempotency, edit/delete and per-participant read cursor contracts.\n- Server-side notification routing and real-time recipient safety policy helpers.
- Provider-neutral TypeScript adapter contract and official-integration review matrix.
- Security, identity, data-model, product vision and architecture documentation.

## Still blocked on verification or external approval
- Central Account OIDC issuer/discovery/JWKS, audience, subject and callback contract.
- Verified Central Account session adapter, concrete persistence adapters and mounted API routes for profiles, follows, reactions, bookmarks, reposts, communities, feeds, comments, messaging and notifications; real-time transport, delivery workers and external email/push adapters.
- Dedicated Connect schema migration and RLS/grant review in the selected Shop Supabase project. Existing Shop commerce tables and Auth configuration must remain untouched.
- Runtime Supabase Storage S3 adapter and Bouncer integration, private bucket provisioning, scan webhook/API wiring, upload routes, and video processing. The S3/Bouncer adapter contracts and security lifecycle documentation are now in the repository.
- Provider-specific OAuth apps, official API approvals, scopes, quotas and pricing.
- End-to-end, accessibility, performance, abuse and security verification.
- CI/build verification.
- Production Render service creation and deployment.

## Release controls
- No production deployment or Render service creation without explicit owner approval.
- No paid service, API tier, credits, or hosting commitment without explicit owner approval.
- No remote database DDL until the migration has been created through the approved Supabase CLI workflow, reviewed, and explicitly approved.
- Preview-only interactions must never be described as persistent, delivered, or visible to other users.
