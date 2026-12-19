# Delivery Roadmap

This roadmap distinguishes local previews and code contracts from connected production functionality.

## Phase 0 — Repository foundation
- [x] Product vision, architecture, security baseline, and identity adapter contract.
- [x] Responsive Next.js shell and prototype-aligned social experience.
- [x] CI workflow for lint/build validation (execution still pending).
- [x] Dedicated Connect data model and database migration gate.
- [ ] Run CI and resolve build/lint findings.
- [ ] Verify Central Account issuer, JWT subject, callback, JWKS, audience, and session contract.
- [ ] Confirm isolated Connect schema exposure, grants, and RLS.
- [ ] Finalize environment variable and secret-management policy.

## Phase 1 — Identity and profiles
- [x] Local Discover and profile-editing previews.
- [ ] Verified Central Account sign-in, sign-out, and secure sessions.
- [ ] Persistent profiles, avatar upload, privacy, follow/block controls, and server authorization.\n- [ ] Server-enforced settings, blocks, mutes, report handling and moderation appeals.

## Phase 2 — Native social core
- [x] Local post composer, reactions, comments, reposts, bookmarks, and follow controls.
- [ ] Reviewed dedicated Connect schema and persistent social data APIs.
- [ ] Feed pagination, content visibility, object-level authorization, reporting, and moderation.

## Phase 3 — Communities and conversations
- [x] Local communities directory, create, join, and leave preview.
- [x] Local messaging inbox and conversation composer preview.
- [x] Local notifications center with read/unread controls.\n- [x] Local privacy and notification preference screen.\n- [x] Typed social domain contracts for profiles, posts, groups, messages, notifications, moderation and media.
- [ ] Persistent groups, membership roles, invitations, admin/moderation workflows.
- [ ] Secure direct/group messaging, delivery status, attachments, and abuse controls.
- [ ] Persist notification preferences and durable events; implement email/push delivery.

## Phase 4 — Media and creators
- [x] Media/creator requirements and provider-independent architecture documented.
- [ ] Secure media upload, validation, scanning, storage lifecycle, and signed delivery.
- [ ] Short video processing, creator publishing, and accessibility/performance reviews.

## Phase 5 — Official external integrations
- [x] Provider-neutral adapter contract and integration review matrix.
- [ ] Verify official API scopes, review requirements, quotas, pricing, and permitted actions per provider.
- [ ] Implement OAuth/token lifecycle for individually approved providers.
- [ ] Enable integrations only with explicit owner authorization.

## Release gate
No production deployment, Render service creation, paid infrastructure/API commitment, or remote database DDL until the owner explicitly approves the specific action.
