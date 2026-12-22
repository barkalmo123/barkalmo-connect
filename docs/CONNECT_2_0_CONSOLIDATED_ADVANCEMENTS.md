# Barkalmo Connect 2.0 — consolidated advancement programme

**Delivery rule:** one coordinated product programme across all 13 capability areas. The implementation must preserve existing Connect routes and data boundaries. Central Ecosystem deployment, Central Account SSO acceptance and the Render build-capacity blocker are explicitly deferred to the final verification checkpoint requested by the owner.

## Product outcome

Barkalmo Connect remains an independent first-party social network. The 13 workstreams below converge on one identity, one social graph, one content model, one trust-and-safety system and one governance boundary. External social networks are optional integrations, never dependencies for core Connect use.

## 13 workstreams

| # | Capability | Scope |
|---|---|---|
| 1 | Social networking | Feed modes, profiles, follows, post formats, threaded discussions, reactions, collections, scheduling, collaboration and accessible publishing. |
| 2 | Media and Cinema | Stories, short/long video, audio, live rooms, events, captions, creator media library, scanning, transcoding and safe playback. |
| 3 | AI-native social | Personal agents, user-invited agents in posts and conversations, translation, summaries, discovery assistance, creator copilots and transparent AI labels. |
| 4 | Messaging | Direct/group messages, attachments, read state, calls, voice rooms, message requests, encryption design and abuse controls. |
| 5 | Communities | Forums, groups, channels, events, member governance, knowledge resources, appeals and delegated roles. |
| 6 | Creator economy | Creator profiles, subscriptions, tips, sponsorships, paid content, auditable earnings and payment-provider settlement. |
| 7 | Business/professional | Business identities, staff roles, catalogues, professional profiles, portfolios, jobs, service discovery and commerce hand-off. |
| 8 | Discovery | Search, topics, trends, user-controlled recommendations, creator discovery, language and voluntary location filters. |
| 9 | Trust and privacy | Security, privacy, blocking, reporting, appeals, impersonation/spam detection, retention, exports and deletion. |
| 10 | Interoperability | User-authorised external identity links, portability, provider-compliant publishing and future open-protocol federation. |
| 11 | Intelligence | Creator, community and business analytics, privacy-preserving rollups, explanations and exportable reports. |
| 12 | Cross-device | Web, Android, iOS, Windows, macOS and Linux; offline drafts, resumable sync, device sessions, push and accessibility. |
| 13 | Differentiators | Portable identity, interactive spaces, collaborative projects, user-controlled reputation and personal data ownership. |

## Consolidated schema foundation in this change

Migration `20261222180000_connect_2_consolidated_capabilities.sql` adds server-owned data contracts for:
- Stories and story views.
- Private/public content collections.
- Topics, post topics, profile interests and recommendation feedback.
- Events, attendance, live rooms and room participants.
- Creator profiles, subscription records and an idempotent creator ledger.
- Business profiles, staff grants and catalogue items.
- Collaborative projects, project membership and tasks.
- External identity metadata with a credential-vault reference only.
- Privacy-thresholded daily analytics rollups.
- Explicitly consented AI-agent conversation participation and invocation records.
- Device installations with encrypted push-token storage fields and token hashes.
- Data export requests.

All new tables have RLS enabled. Direct `anon` and `authenticated` grants remain revoked; server-side Connect APIs must enforce identity, object permissions, consent, audit and rate limits. No access token, refresh token, API secret or payment credential is stored in the external-identity table.

The migration does **not** activate payment processing, external OAuth, federation, live-stream infrastructure, calling, push delivery, media storage, malware scanning or transcoding. Those require separately configured providers and end-to-end verification. Creator ledger rows are records, not proof of settled funds.

## Existing foundations to extend

Connect already contains product code for profiles, follows, feed, posts, comments, reactions, bookmarks/reposts, groups, Page/Group governance, direct/group messaging routes, notifications, media upload/scan status contracts, personal AI agents, privacy/presence, moderation and the central Connect Control Centre. The repository also contains web and native-shell projects.

Some capabilities are still previews, contracts or unmounted adapters. A route or table is not considered a completed user-facing feature until authenticated persistence, object-level authorization, abuse controls, failure handling and end-to-end tests are in place.

## API integration included in this batch

The Connect-side API layer now also includes:
- Story publishing and privacy-filtered story discovery. Publishing requires owner-owned, scanner-cleared media and remains pending moderation.
- Calendar event creation and discovery, plus privacy-aware event RSVP. New events remain pending moderation.
- Business directory reads, business profile registration and permission-checked catalogue creation. New businesses remain pending verification; owner staff membership is created transactionally.
- Creator profile management with monetisation explicitly disabled until verification and payment compliance.
- Collaboration project creation/listing and project task reads/creation, with active membership and owner/manager checks.
- Live-room scheduling/discovery and participant attendance records; device registration/revocation without collecting push tokens until an encryption and delivery provider is configured.
- User-facing Stories, Events Calendar, Business Network, Live Rooms, Topics, Collections and Collaboration Workspaces, linked from Connect navigation.
- Story media upload uses the existing signed private-storage flow, requires a clean scanner result, submits for moderation and records privacy-checked story views. Only public and follower audiences are exposed in the composer; close-friends visibility remains unavailable until its relationship model is implemented.
- Topic interests can be selected and saved; topic cards open filtered feed views, while the feed supports For You, Following and Latest modes and topic filtering.
- Collections support private/public visibility and permission-checked saving/removal of posts; inaccessible, blocked or private posts are not exposed through public collections.
- Collaboration workspaces support member invitations by Connect handle, invitation acceptance, owner/manager role governance, task creation and task-status updates.
- Settings now includes data-export request tracking, JSON/CSV/ZIP request creation, device registration and device revocation. Secure export generation/download and push delivery remain provider-worker dependencies.
- Conversation messaging UI exposes personal AI-agent invitations and per-member accept/decline controls. Agent participation remains blocked until every active human participant consents.
- Direct and group message APIs now accept up to ten owner-owned, scanner-cleared media attachments per message, persist message and attachment rows atomically, and expose private signed media retrieval to active conversation participants.
- A dedicated Superadmin Content Review console and audited review API now cover pending Stories and Events; business verification decisions are restricted to Central Superadmin. Review reasons and before/after states are recorded in a new server-only audit table. Authorized moderators can inspect scanner-cleared pending story media. The Connect Control Centre includes new 2.0 workspace counts and a link to the review console.
- A capability-protected Intelligence & Analytics workspace reads privacy-thresholded daily rollups for authorized profile, creator, business, community, event and platform scopes, with visual trend summaries and CSV export. It does not expose raw private-message content or cohorts below their stored threshold.
- User-controlled recommendation feedback and removal.
- Private data-export request listing, queueing and cancellation. A background export worker and secure download delivery are not yet configured.
- Conversation AI-agent invitations and consent decisions. An agent becomes active only after every active human participant accepts; a newly added participant pauses an active agent until consent is collected. A declined agent is removed from that conversation.

These routes are server-authenticated and use the isolated Connect database. They are not production-active until the Connect migration is applied through the approved workflow and the necessary authenticated storage configuration is present. Pending moderation/verification records intentionally remain unpublished.

## Delivery and acceptance gates

1. Keep all 13 workstreams in this consolidated programme, but implement and validate them in dependency order so the social identity, content, messaging and media foundations are safe before monetisation or federation.
2. Keep Connect database access server-only. Do not grant browser roles schema usage or table privileges as part of this work.
3. Apply migrations only through the approved Supabase CLI workflow after review; CI uses disposable PostgreSQL and never production credentials.
4. No provider secrets or payment credentials in source control. OAuth tokens are encrypted with AES-256-GCM and only server-side routes can access them.
5. Creator money movements require a verified payment provider, reconciliation, idempotency, refunds, fraud review, disclosures and legal approval. No actual money movement is enabled by the schema.
6. AI agents in conversations require explicit per-conversation invitation and consent, visible AI identity, user controls, moderation and auditable invocation. No autonomous agent participation is enabled by the schema.
7. Analytics must aggregate and enforce minimum cohort thresholds; never expose private message bodies or individual sensitive behaviour to general analytics viewers.
8. Native support is not accepted based on a shell existing: each target needs signed build artifacts and real-device/platform acceptance.
9. External social providers and federation are enabled only where official APIs, provider terms, permissions and user consent allow them.
10. Preserve existing Shop tables, shared Auth configuration and unrelated Barkalmo modules. Do not create paid services, upgrade plans, or change production deployment configuration without explicit approval.
11. Defer central API deployment, central SSO verification and Render build-capacity remediation until all Connect-side workstreams have been implemented and their code/database checks are ready.

## Workstream readiness at this checkpoint

| # | Workstream | Connect-side progress | Remaining release gate |
|---|---|---|---|
| 1 | Social networking | Feed modes, topic filters, collections, stories, profiles, follows, governance, configurable For You ranking and feedback. | Ranking experiments, richer post formats and end-to-end accessibility tests. |
| 2 | Media and Cinema | Secure story uploads, scan checks, moderation, browser WebRTC audio/video rooms and transcoding job adapters. | Production TURN/SFU, configured transcoding provider, CDN playback and live recording. |
| 3 | AI-native social | Personal agents and explicit consent workflow for conversation participation. | Translation/summaries/creator copilots, full invocation UX and safety evaluation. |
| 4 | Messaging | Direct/group text, read cursors, scanned attachments, agent consent and WebRTC calling/signaling. | Production TURN/SFU, voice notes/rooms and independently reviewed end-to-end encryption. |
| 5 | Communities | Group/Page governance, delegated rights, succession, events and collaboration. | Channel/forum enhancements and full community event lifecycle acceptance. |
| 6 | Creator economy | Creator identity, subscription checkout/cancellation, ledger and payout request APIs. | Central payment endpoints, verified settlement, compliance, refunds, reconciliation and payouts. |
| 7 | Business/professional | Business identity, verification queue, directory and permission-checked catalogue API. | Staff lifecycle/role UI, full business portal, jobs/portfolio and commerce hand-off. |
| 8 | Discovery | Topic interests, topic filters, Following/Latest modes, weighted ranking, author diversity and negative feedback. | Ranking experiments, search indexing, trends and quality evaluation. |
| 9 | Trust and privacy | Anonymous identity, presence, reporting, moderation audit, device revocation, private S3 exports/downloads and notification outbox. | Retention/deletion jobs, delivery-provider activation and broader abuse-detection evaluation. |
| 10 | Interoperability | PKCE OAuth connections for Google/Meta/TikTok/X and opt-in ActivityPub discovery/inbox/outbox. | Provider app approvals, secret configuration, trusted actor onboarding and federation interoperability acceptance. |
| 11 | Intelligence | Privacy-thresholded event ingestion, scheduled daily aggregation, charts, CSV export and ranking impressions. | Metric definitions, production cron activation and analyst end-to-end validation. |
| 12 | Cross-device | Responsive PWA, offline fallback, service-worker push handling, encrypted push subscriptions and device revocation. | Push gateway/VAPID activation, offline conflict handling and real-device acceptance evidence. |
| 13 | Differentiators | Collaborative workspaces, invitations, role governance, task boards and portable identity foundations. | Interactive spaces, reputation controls and cross-workspace collaboration acceptance. |

## Current change status

This PR establishes the consolidated data foundation and disposable-database contract tests. It is not a claim that all 13 workstreams are production-complete. Remaining route/service/UI integrations, provider operations and acceptance tests are tracked by the release gates above and must be closed before the final central verification checkpoint.


## Consolidated operational implementation addendum

The follow-on implementation adds concrete service code for the outstanding workstreams. It remains behind provider configuration and production acceptance gates.

### Implemented in the Connect branch

- **Live calling:** browser WebRTC audio/video peer transport, authenticated signaling, expiring TURN credentials using coturn REST HMAC, host start/end, invited-room admission, anonymous display masking and opaque room-scoped peer IDs. Mesh rooms are deliberately capped at four active participants until an SFU is configured.
- **Transcoding:** authenticated owner queue endpoint, short-lived private S3 source URL, provider job dispatcher, signed callback and a requirement that the provider attest its output passed malware scanning before Connect returns a private output URL.
- **Creator economy:** subscription checkout/cancellation and payout request APIs, creator ledger/balance view, pending payout reservation and signed central-payment webhook reconciliation. All checkout and payout requests are delegated to Central Barkalmo Payments; Connect does not collect or store card/M-Pesa credentials.
- **Data portability:** worker exports account profile, authored posts/comments/reactions, follows, stories/views, collections, conversations in which the account is an active participant, notifications, creator ledger, devices without push secrets, external account metadata and recent analytics. JSON/CSV output is uploaded to private S3, downloads are account-bound and signed for 120 seconds, and export records expire after 24 hours. Export size is capped at 20 MB.
- **Notifications:** database trigger queues opted-in immediate email/push deliveries. Resend email worker resolves verified recipient addresses through Central Account; push worker decrypts device subscriptions only in the worker and delegates Web Push delivery to the configured gateway. Supabase pg_cron dispatches the workers every five minutes when the Vault worker secret is present.
- **External accounts/federation:** PKCE OAuth start/callback for Google, Meta, TikTok and X; tokens are AES-256-GCM encrypted at rest. ActivityPub WebFinger, public actor/outbox, opt-in post federation, trusted-actor inbox signature verification and signed outbound delivery are implemented. Remote actors must be explicitly trusted before inbound or outbound exchange.
- **Analytics:** authenticated event ingestion for feed impressions and social actions plus privacy-thresholded daily aggregation scheduled in Supabase pg_cron. Ranking impressions are recorded.
- **Recommendation ranking:** configurable freshness, follow affinity, engagement, topic-interest and quality weights; negative-feedback suppression; author diversity cap; and per-impression model/version logging. Users can request fewer similar posts or hide a post.
- **Device readiness:** PWA offline fallback, push event/click handling, opt-in device push subscription, encrypted subscription storage and a real-device acceptance checklist.

### Required configuration and external contracts

Never place values in source control. Configure secrets only in the relevant service secret manager.

| Capability | Required configuration / contract |
|---|---|
| WebRTC relay | CONNECT_TURN_URLS, CONNECT_TURN_SHARED_SECRET and a production coturn service supporting REST credentials. |
| Transcoding | CONNECT_TRANSCODE_PROVIDER_URL, CONNECT_TRANSCODE_PROVIDER_SECRET, CONNECT_TRANSCODE_CALLBACK_SECRET; provider must fetch signed source URL, write output under transcoded/, run the malware scanner and callback with outputScanStatus: clean. |
| Central payments | BARKALMO_PAYMENT_API_URL, BARKALMO_PAYMENT_SERVICE_TOKEN, CONNECT_CREATOR_PAYMENT_WEBHOOK_SECRET. Central API contract: /v1/connect/creator-subscriptions/checkout, /v1/connect/creator-subscriptions/cancel, /v1/connect/creator-payouts; signed callback requires x-barkalmo-timestamp (Unix seconds) and x-barkalmo-signature = HMAC-SHA256(timestamp + '.' + raw JSON body). These central endpoints must be implemented/verified before real settlement. |
| Export storage | Existing Connect CONNECT_S3_ENDPOINT, CONNECT_S3_REGION, CONNECT_S3_BUCKET, CONNECT_S3_ACCESS_KEY_ID, CONNECT_S3_SECRET_ACCESS_KEY. |
| Email | RESEND_API_KEY, CONNECT_FROM_EMAIL, BARKALMO_ACCOUNT_API_URL, BARKALMO_ACCOUNT_SERVICE_TOKEN; Central Account must expose POST /v1/internal/accounts/resolve-email and return only a verified address for the supplied central subject. |
| Push | NEXT_PUBLIC_CONNECT_VAPID_PUBLIC_KEY, CONNECT_DEVICE_DATA_KEY (32 bytes), CONNECT_PUSH_GATEWAY_URL, CONNECT_PUSH_GATEWAY_SECRET; gateway must accept decrypted Web Push subscription objects and send standards-compliant VAPID/Web Push. |
| Worker scheduler | CONNECT_WORKER_SECRET (at least 32 characters) in Connect service and matching connect_worker_secret in Supabase Vault. The existing Connect service is called by pg_cron; no separate paid Render Cron service is created. |
| OAuth | Per-provider CONNECT_OAUTH_GOOGLE_CLIENT_ID/CLIENT_SECRET, CONNECT_OAUTH_META_CLIENT_ID/CLIENT_SECRET, CONNECT_OAUTH_TIKTOK_CLIENT_ID/CLIENT_SECRET, CONNECT_OAUTH_X_CLIENT_ID/CLIENT_SECRET, plus a 32-byte CONNECT_OAUTH_ENCRYPTION_KEY. Provider app review and allowed scopes remain the provider's responsibility. |
| Federation | CONNECT_FEDERATION_PRIVATE_KEY, CONNECT_FEDERATION_PUBLIC_KEY, CONNECT_FEDERATION_KEY_ID; explicitly trusted remote actors with verified public keys/inboxes. |
| Native devices | Complete docs/CONNECT_NATIVE_DEVICE_ACCEPTANCE.md on real Android, iOS/iPadOS, tablet and desktop devices; automated CI alone does not certify these targets. |

### What is not claimed as live yet

- WebRTC peer calling is implemented, but dependable connectivity across carrier-grade NAT/firewalls requires a configured TURN relay. Four-person mesh is a small-room mode, not a scalable broadcast/SFU architecture.
- Transcoding, push delivery, creator settlement and payout, email resolution, external OAuth, federation delivery and background queues are provider-gated until secrets, provider apps and central endpoints are configured and tested.
- Creator monetisation remains disabled until Central Superadmin verification, legal/compliance policy and payment reconciliation are complete.
- OAuth providers may reject requested scopes until their developer apps pass review. Federation exchanges only with explicitly trusted remote actors.
- Real-device acceptance is pending physical test evidence. No deployment, production migration, central SSO activation or paid service change is included in this PR.
