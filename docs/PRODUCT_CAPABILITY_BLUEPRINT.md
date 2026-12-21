# Barkalmo Connect — first-party capability blueprint

## Product commitment

Barkalmo Connect is an independent, first-party social network. It aims to combine the strongest interaction patterns people value across social media into one coherent product, rather than copying another network's branding or depending on external social accounts.

A Barkalmo Connect account owns its profile, social graph, content, communities, messages, media and creator identity. External social-account linking, scraping, automated cross-posting and third-party OAuth are not prerequisites and remain outside the core product unless separately approved and reviewed.

## Core experience

### Identity and social graph
- One Connect identity through the verified Barkalmo Central Account broker.
- Public/private profiles, unique handles, profile links, avatars, bios and privacy controls.
- Follow requests, followers/following, blocks, mutes, close connections and audience controls.
- Account security, sessions, device management, data export and account lifecycle controls.

### Publishing and discovery
- Text, image, multi-image, video, short-form vertical video, long-form video, audio and link posts.
- Drafts, scheduling, edit history, audience selection, content warnings and accessible alt text/captions.
- Reactions, threaded comments, replies, mentions, reposts/quotes, bookmarks and collections.
- Personalized home feeds, following feeds, chronological option, topic discovery, search, trending and recommendations with user controls.
- Hashtags, topics, creator pages, series/playlists and shareable public links.

### Communities and collaboration
- Public/private communities, membership requests, roles, community feeds, pinned resources, events and moderation.
- Group messaging, direct messaging, message requests, attachments, read states, reporting and block-aware delivery.
- Community guidelines, moderator queues, appeal paths, audit history and transparent enforcement.

### Creator and live experiences
- Creator dashboard, audience analytics, post performance, media library and publishing calendar.
- Live video/audio rooms, scheduled events, Q&A, polls, collaborative broadcasts and replay publishing.
- Monetization-ready architecture for subscriptions, tips, paid memberships and creator commerce, gated behind legal, payment, fraud and policy reviews.

### Trust, safety and accessibility
- Reporting, evidence preservation, human review, scoped moderation roles and independent appeals.
- Spam/abuse controls, rate limits, impersonation protections and privacy-by-default messaging.
- Screen-reader semantics, keyboard navigation, captions, reduced motion and low-bandwidth modes.

### Cross-device and offline
- Web, Android, iOS, Windows, macOS and Linux experiences sharing one first-party product identity.
- Local drafts and queued actions with clear pending/synced/failed states; never silently publish offline drafts.
- Resumable uploads, device-aware media handling, push notifications and conflict-safe synchronization.

## Delivery status — important distinction

The blueprint describes the intended product, not a claim that all listed capabilities are already implemented. Existing repository code includes interface previews and persistence contracts for profiles, follows, posts, comments, reactions, bookmarks, reposts, communities, messages, notifications, realtime events and trust/safety. Several SQL repositories remain unmounted. Live identity, persistent APIs, media processing, realtime delivery, monetization and actual native device acceptance remain release gates.

## Completion workstreams

1. **Identity and API security:** verify Central Account issuer, audience, JWKS, callback and session lifecycle; implement server-only subject mapping; mount authenticated routes; add least-privilege authorization and abuse limits.
2. **Persistent social graph and publishing:** wire repositories to the dedicated Connect database; test privacy, moderation, blocks, pagination, idempotency and transaction rollback.
3. **Messaging and realtime:** wire participant-scoped messaging, read cursors, delivery workers, realtime fan-out and push/email providers.
4. **Media platform:** provision private storage only after approval; implement signed upload/download, size/type validation, content hashing, malware scanning, quarantine, transcoding, thumbnails, captions and deletion lifecycle.
5. **Native and cross-device acceptance:** diagnose Android and Windows launch failures with actual device logs; validate WebView/runtime requirements, deep links, offline drafts, updates, signing and installation on supported OS versions.

## Release gates

- The new disposable PostgreSQL workflow validates the checked-in migrations against PostgreSQL 16, schema isolation, RLS state and reaction constraints. This is useful migration testing but does not replace Supabase-specific staging validation.
- The reaction-domain migration is committed in this PR and is not applied to the live Supabase project.
- Do not use production service-role credentials in CI.
- Do not enable browser database grants or policies until identity mapping and authorization tests are reviewed.
- Do not claim cross-device sync, live messaging, uploads, SSO or native runtime success until end-to-end tests prove them.
- Merge to main only after CI, disposable database integration and review pass. Production deployment, DNS, database migration application, external provider setup and paid services require separate owner approval.
