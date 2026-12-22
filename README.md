# Barkalmo Connect

**One Account. One World. Connected.**

Barkalmo Connect is an independent, first-party social network with a responsive browser experience and a shared Tauri 2 application for Android, Windows, Linux and macOS.

## Independent social network

Barkalmo Connect runs its own social experience. Users do not need accounts on Facebook, Instagram, TikTok, X, WhatsApp, LinkedIn or any other external social platform.

The product is built around Connect-owned accounts and profiles, follow relationships, feeds, posts, comments, reactions, reposts, bookmarks, communities, private messaging, notifications, creator tools, media and trust-and-safety controls. Barkalmo Central Account may provide first-party sign-in when its integration is verified; it is not a dependency on another social network.

## Application targets

- **Browser:** Use the hosted Connect experience and download platform installers from Barkalmo's own download endpoint.
- **Android:** Tauri APK build for ARM64 devices.
- **Windows:** Tauri installer.
- **Linux:** Tauri AppImage and supported Linux bundles.
- **macOS:** Tauri DMG.

The Tauri application bundles its local interface so it can open without a network connection. Its local workspace currently supports device-local draft storage. Live feeds, account authentication, messaging, media delivery and server synchronisation still require the online Barkalmo Connect services. Local drafts are not automatically uploaded.

## Current repository status

The repository contains a responsive Next.js experience, product and architecture documentation, interactive local previews for the community feed, Discover, profiles, messaging, communities, notifications, creator workspace and privacy settings. It also contains first-party social domain contracts, authenticated service-layer foundations, persistence ports, security policies, durable realtime event storage contracts and an SSE transport primitive.

These are previews and foundations, not yet a complete production social network. The independent Connect web experience currently includes local previews and offline draft foundations. Persistent social graph, posts, comments/reactions, realtime delivery, media upload/scanning/transcoding and complete messaging persistence remain in progress. Central Account SSO code is present but must remain disabled until the central broker deployment is live. Connect data uses only a dedicated `connect` schema in the selected Supabase project; existing Shop commerce tables and Auth configuration must remain untouched.

## Run the browser application

Requirements: Node.js 22 or later and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Run the Tauri application

Requirements: Node.js 22 or later, Rust stable, and the platform prerequisites in the [Tauri documentation](https://v2.tauri.app/start/prerequisites/).

```bash
cd apps/tauri
npm install
npm run tauri -- dev
```

Build the local Tauri application:

```bash
npm run tauri -- build
```

Initialize and build Android:

```bash
npm run tauri -- android init
npm run tauri -- android build --apk
```

## Validate the browser project

```bash
npm run lint
npm run typecheck
npm run build
```

## Principles

- Build and operate a complete independent social network first.
- Do not require third-party social accounts, OAuth integrations or provider API approvals for core Connect features.
- Keep the Tauri local shell available offline and make network-dependent actions explicit.
- Store local drafts on the device; do not silently upload them.
- Integrate Barkalmo Central Account only through a verified first-party integration contract.
- Protect user data and provide clear privacy, moderation and account controls.
- Do not introduce paid APIs, subscriptions, credits or other spending without explicit approval.

## Documentation

- [Product vision](docs/PRODUCT_VISION.md)
- [Connect 2.0 consolidated advancements](docs/CONNECT_2_0_CONSOLIDATED_ADVANCEMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Delivery roadmap](docs/ROADMAP.md)
- [Data model](docs/DATA_MODEL.md)
- [Central Account integration](docs/IDENTITY_INTEGRATION.md)
- [Independent network policy](docs/PROVIDER_MATRIX.md)
- [Privacy and moderation](docs/PRIVACY_AND_MODERATION.md)
- [Connect database schema plan](docs/CONNECT_SCHEMA_PLAN.md)
- [Request protection and idempotency](docs/REQUEST_PROTECTION.md)
- [Persistence adapter boundary](docs/PERSISTENCE_ADAPTERS.md)
- [First SQL repository adapters](docs/FIRST_SQL_REPOSITORIES.md)
- [Content SQL repositories](docs/CONTENT_SQL_REPOSITORIES.md)
- [Bookmark, repost and community repositories](docs/BOOKMARK_REPOST_COMMUNITY_REPOSITORIES.md)
- [Messaging SQL repository](docs/MESSAGING_SQL_REPOSITORY.md)
- [Notification SQL repositories](docs/NOTIFICATION_SQL_REPOSITORIES.md)
- [Realtime event SQL repository](docs/REALTIME_EVENT_REPOSITORY.md)
- [Realtime SSE transport](docs/REALTIME_SSE_TRANSPORT.md)
- [Device installers and updates](docs/INSTALLERS_AND_UPDATES.md)
- [Offline-first storage and Barkalmo ecosystem page](docs/OFFLINE_AND_ECOSYSTEM_PAGE.md)
- [Barkalmo AI integration](docs/BARKALMO_AI_INTEGRATION.md)
- [Delivery status](docs/DELIVERY_STATUS.md)

## Deployment restriction

CI validates code and builds release candidates. No production deployment, Render service creation, or production service configuration change is authorized unless the owner explicitly approves it.
