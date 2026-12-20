# Delivery Roadmap — consolidated stages 1–8

This roadmap records the combined build as one coordinated delivery track. A checked foundation does not imply production activation.

## 1. Product architecture and technical foundations
- [x] Independent repository and Next.js responsive web foundation.
- [x] Product vision, architecture, domain contracts, security baseline and API contracts.
- [x] Provider-neutral adapter contract and fail-closed provider registry.
- [x] PWA manifest and installable web metadata.
- [ ] Production monitoring, full accessibility/performance testing and release hardening.

## 2. Backend, database and Central Account authentication
- [x] Dedicated connect schema in Barkalmo shop Supabase project; 35 tables, all with RLS enabled.
- [x] No anon/authenticated schema/table access; Shop public tables and Auth configuration remain untouched.
- [x] First-party Account Centre SSO start/callback, PKCE state binding, one-time code exchange and encrypted HttpOnly session cookie implemented in Connect.
- [x] Connect product registration and exact callback allowlist migration committed/applied in the Ecosystem repository.
- [x] Server-side session introspection endpoint and transactional Trust & Safety persistence contracts.
- [x] Canonical SHA-256 audit event hashing, chain verification and append-only transactional audit writes.
- [ ] Central Ecosystem API redeployment; currently blocked by exhausted Render pipeline minutes. Keep Connect SSO disabled until live broker verification.
- [ ] Configure server-only Connect database credentials, concrete driver and Central Account integration secrets.
- [ ] Wire authenticated API routes and enforce server-derived roles, CSRF, rate limits and object-level authorization.

## 3. Native social networking engine
- [x] Responsive feed, profile, discover, comments, reactions, bookmarks, reposts and community UI previews.
- [x] Typed social services and repository contracts for profiles, feed, comments, follows, reactions, bookmarks, reposts and communities.
- [x] SQL repository adapters for core social data.
- [ ] Connect repositories to the dedicated database and replace preview data with persistent account-owned data.
- [ ] Complete server-side reporting, search/discovery, content visibility and moderation enforcement.

## 4. Messaging and real-time communication
- [x] Messaging, conversation, notification and inbox UI previews.
- [x] Message repository contract and SQL adapter for participant-scoped reads, idempotent sends and read cursors.
- [x] Durable notification/event repository contracts and recipient-scoped SSE transport primitive.
- [ ] Mount authenticated SSE route after persistence is configured.
- [ ] Persist conversations/messages, delivery state, unread counts, notifications and notification preferences.
- [ ] Add push/email delivery workers, calling infrastructure and end-to-end abuse controls.

## 5. Video, media and creator systems
- [x] Creator Studio preview and media policy, S3/Bouncer adapter contracts.
- [ ] Provision the private Connect S3 bucket and configure server-only credentials.
- [ ] Verify Bouncer API/webhook contract and connect scan lifecycle.
- [ ] Implement signed uploads, media verification, transcode/thumbnail pipeline and safe publishing.
- [ ] Add accessible short-video playback and creator analytics.

## 6. Independent Barkalmo network (replaces external social integrations)
- [x] Product decision: Connect is a standalone social network; no third-party social account or API is required.
- [x] Replace the external-social connections page with a first-party network hub.
- [ ] Complete account/profile provisioning and unique handle lifecycle against verified Central Account identity.
- [ ] Persist follows, feed, posts, comments, reactions, reposts and bookmarks through authenticated Connect APIs.
- [ ] Persist conversations, participant-scoped messages, read receipts, notifications and realtime delivery.
- [ ] Provision private media storage; implement signed uploads, scanning, transcoding, thumbnails and safe playback.
- [ ] Complete community roles, reporting, moderation, blocking/muting, appeals and audit enforcement.
- [ ] Add offline queue conflict handling, background sync and device acceptance tests.
- [ ] End-to-end test all capabilities with real user accounts before production activation.

Third-party social OAuth, cross-posting and provider API review are out of scope unless the owner explicitly changes this decision.

## 7. Web application
- [x] Responsive Next.js application and social feature previews.
- [x] Account settings, privacy, security, terms, privacy and appeals preview sections.
- [x] Health/readiness endpoint, account session introspection and installable web manifest.
- [ ] Replace all local preview state with authenticated persistent APIs.
- [ ] Complete accessibility, browser compatibility, security and performance acceptance.

## 8. Android and iOS applications
- [x] Separate Expo-managed application shell, app identifiers and barkalmoconnect:// scheme.
- [ ] Native Central Account PKCE/deep-link callback and secure token/session storage.
- [ ] Native social feed, messages, media capture/upload, push and offline behavior.
- [ ] Device testing, app signing, store metadata, privacy declarations and release approval.

## Release and cost controls
- No production deployment, DNS change, paid infrastructure, paid API tier, developer credits or store submission without explicit owner approval.
- No external social integrations are required or planned under the independent-network decision.
- Keep database browser roles ungranted until identity mapping and row-level authorization have been reviewed and tested.
- Never describe a local preview, contract or unconfigured adapter as a live connected feature.
