# Offline-first storage and Barkalmo ecosystem page

## Product requirement

Barkalmo Connect is offline-first. Each installation keeps the user's own drafts and queued work in storage on that device. When connectivity returns, Connect offers or performs safe synchronization after the user has authenticated. Offline work must never be silently lost or published without the user's intent.

The Barkalmo ecosystem's official social page is a first-class, prioritized destination in Connect. It is pinned/promoted consistently in discovery and follow suggestions for all users, while normal ranking, user controls, and notification preferences remain respected.

## Device storage and offline capability

- Store drafts, composer state, upload queue metadata, locally created text posts, saved content, and retry state on the device.
- Use IndexedDB for browser/PWA storage and a native persistent store (SQLite or Tauri Store plugin) for packaged apps. Do not treat an in-memory cache as durable storage.
- Store media files in app-private device storage; keep only metadata and content hashes in the sync queue. Apply quotas and show storage usage/cleanup controls.
- Encrypt sensitive locally cached data where supported; never store access tokens in plain localStorage.
- Mark each queued operation with a stable client-generated UUID, owner/account, entity type, created/updated timestamps, payload version, retry count, and status.
- Queue operations such as create draft, edit draft, prepare post, and attach media while offline. Publishing is a distinct explicit action and must require a valid authenticated session and network.
- On reconnect, refresh credentials, upload media first, then sync dependent records in dependency order. Use idempotency keys to prevent duplicate posts after retries.
- Resolve conflicts using server versions and updated timestamps; preserve both versions or ask the user when automatic merging could overwrite content.
- Expose states: Saved on this device, Waiting to sync, Syncing, Synced, Needs attention, and Failed. Never show "published" until the server confirms it.
- Provide manual Sync now, pause/resume, retry, and remove-from-queue controls.

## What works offline

- Create/edit/delete local drafts; compose captions and text; prepare post/story/reel metadata; crop/edit locally available media when the editor supports it; save locally available content; inspect the pending queue.
- AI generation, remote media processing, feeds refresh, search, comments, likes, follows, notifications, authentication refresh, third-party publishing, and final publishing require network access unless an explicitly available on-device model/feature is installed.
- A queued story/reel/post remains a draft until the user confirms publishing online. Expired stories are checked at sync time and must not be published after expiry.

## Official Barkalmo ecosystem page

Create a verified first-party page identity (not a normal user impersonation) connected to the Barkalmo Central Account and ecosystem page registry. Show a prominent "Barkalmo Ecosystem" page card/entry across Connect onboarding, search/discovery, suggested follows, and the social-media links area of the broader ecosystem.

Page capabilities:
- Follow/unfollow, view profile/about, feed posts, reels, stories, media, and page updates.
- Authorized page managers can create, schedule, edit, and publish posts, stories, and reels manually.
- The inbuilt Barkalmo AI can draft captions, post copy, campaign variants, story sequences, reel scripts, and media prompts. AI output always enters a preview/edit/approval step; it must not publish automatically.
- Page managers can see publishing history, drafts, queued media, basic reach/engagement metrics, and audit events.
- Permission levels: owner/superadmin, page admin, editor/publisher, analyst, and read-only. Grant/revoke access centrally; require explicit authorization and record actor, action, timestamp, and target page.
- The ecosystem page is prioritized for visibility, not granted access to private user data or permission to post as users. Managers may publish only as the page and only within their granted role.

## Social network integrations

Place the official ecosystem page under the ecosystem's social-media links and connect it to the first-party Barkalmo Connect page automatically using a verified internal page ID and signed service integration. Avoid manual URL-only linking where a trusted internal relationship can be used.

External networks (such as Facebook, Instagram, TikTok, YouTube, X, LinkedIn) are separate optional connections. Use each provider's official OAuth/API, scopes, review requirements, and publishing permissions. Do not promise automatic cross-posting or story/reel publishing until that provider explicitly supports the required API capability. Never collect social passwords or scrape private pages. Keep provider tokens encrypted server-side and disconnect/revoke cleanly.

## Synchronization and data safety

- Server is authoritative for published content; device is authoritative only for its unsynced local drafts.
- Use an outbox table/API with idempotency keys, ownership checks, retries with backoff, and dead-letter/error reporting.
- Sync only the signed-in user's records. A shared device must not expose one account's drafts to another account.
- Handle logout/account switching by retaining or securely clearing local drafts according to the user's explicit choice.
- Do not sync large media over metered mobile data unless the user has allowed it; provide Wi-Fi-only preference.
- Enforce server-side authorization for page roles and every publish/edit/delete operation. Hiding UI controls is not authorization.

## Delivery order

1. Fix and verify the Tauri shell build on Android, Windows, Linux, and macOS.
2. Replace the single-draft proof of concept with durable device storage and a typed offline outbox.
3. Implement authenticated sync APIs and server idempotency/conflict handling.
4. Register the verified Barkalmo ecosystem page and make it a first-class Connect destination.
5. Implement page follow/feed/story/reel views and role-based page manager workspace.
6. Add AI-assisted draft generation with human approval.
7. Add external social providers one by one after checking official API capability and access approval.

## Acceptance criteria

- Drafts survive app restart and device offline/online transitions.
- Offline-created items appear in a pending queue and do not publish by themselves.
- Reconnection syncs eligible items once, with visible status and no duplicate posts.
- A failed upload can be retried without losing the local source file.
- A user without page permissions cannot publish or manage the official page, including by direct API calls.
- The official page is easy to discover and follow, and its posts/reels/stories appear in the Connect feed.
- AI-created content always requires a manager's explicit review and publish action.
- External network capabilities are labeled accurately according to each provider's official API.

## Implemented code foundations

The repository now includes:
- IndexedDB-backed device outbox records for text post/story/reel drafts and account-scoped local retrieval.
- A reconnect sync client and authenticated POST /api/v1/sync endpoint. Text-only drafts are stored in connect.device_drafts with account ownership and client item IDs for idempotent upserts.
- Official page read/feed endpoint at GET /api/v1/pages/barkalmo-ecosystem and follow/unfollow endpoints under /follow.
- Page-role checked content draft and text-post publishing endpoint under /content. Central superadmin status from the trusted SSO exchange bootstraps the official page owner; owner/admin roles can grant and revoke page managers, with audit events.
- An official page workspace in Connect, prioritized in feed navigation, plus a Social Connections readiness page.
- A signed Connect-to-Ecosystem AI gateway route that uses the existing Barkalmo AI shared engine, checks ai:assistant:use and ai.chat.message entitlement, and returns drafts for human review.
- An Ecosystem social-links migration and API allowlist entry for Barkalmo Connect.

## Activation requirements and current limits

These code changes do not apply migrations or deploy services automatically. Before live use:
1. Apply the Connect migration in db/migrations/20261220130000_offline_page_and_provider_foundation.sql to the dedicated Connect database and configure CONNECT_DATABASE_URL on the Connect server.
2. Apply the Ecosystem migration database/migrations/035_company_social_links_barkalmo_connect.sql to the central Ecosystem database.
3. Set the same high-entropy HMAC secret in Connect as CONNECT_AI_SHARED_SECRET and in Ecosystem API as BARKALMO_CONNECT_AI_SHARED_SECRET.
4. Deploy the Ecosystem API change that adds POST /api/ai/connect/chat, and ensure the existing Barkalmo AI Engine and entitlement catalogue are configured.
5. Enable Connect SSO only after the central SSO broker deployment is live.

The current sync endpoint stores text-only drafts. Media blobs remain on the device until secure upload, malware scanning and storage adapters are enabled. Text posts can be published by authorized page managers. Story/reel drafts can be prepared and saved, but publishing them requires the media pipeline. External networks remain disconnected until each official OAuth/API review and owner approval is complete. Ecosystem source modules still need an event publisher to mirror their newly created posts/stories/reels into the Connect page automatically; the Connect page already supports native published content and followers.
