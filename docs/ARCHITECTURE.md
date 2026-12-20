# Barkalmo Connect — Architecture

## Client applications

- **Browser:** Responsive Next.js application hosted separately from the native clients.
- **Android, Windows, Linux and macOS:** One Tauri 2 application codebase in `apps/tauri`.
- **Offline entry:** Tauri packages its frontend assets locally, so the application window and local workspace can open without a network connection.
- **Local persistence:** Device-local drafts are stored locally. The current offline workspace is a foundation; full offline feed, messaging and queued server synchronisation are not yet implemented.
- **Online services:** Account, live feed, messaging, communities, media, notifications and provider integrations use the Barkalmo Connect service APIs when connected.

## Tauri application

The Tauri shell uses a shared web frontend and Rust host. The Android target is initialized with `tauri android init`; desktop builds use the standard Tauri bundler. Keep platform-specific permissions minimal and explicit. Do not expose arbitrary shell execution or filesystem access to the frontend.

## Supabase target

- Supabase account/connection: **Shop with mose**.
- Existing project: **Barkalmo shop** (project ID `flmdzwstbjueowvkfhug`), region `eu-central-1`.
- This is the selected Supabase project for Connect work unless the owner changes the instruction.
- The project already hosts Barkalmo Shop commerce data. Connect is isolated in a dedicated connect schema; do not add Connect objects to public, modify shop tables, reuse shop customer profiles, or alter the Shop Auth configuration. The initial 26-table migration and nine-table Trust & Safety extension are applied (35 tables total).
- Before enabling the `connect` schema through the Data API, verify its exposure settings, grants, and RLS policies. Keep private/internal tables out of exposed schemas.
- The Connect schema is deployed in the selected Supabase project. All 35 Connect tables have RLS enabled, and anon/authenticated have no schema usage or table grants. Server-side adapters remain unwired pending credentials and verified SSO.

## Proposed layers

- **Clients:** Next.js browser experience and Tauri 2 clients for Android and desktop operating systems.
- **Application API:** Authenticated server endpoints for profiles, feed, messaging, communities, media metadata, moderation, and notifications.
- **Identity:** Use the first-party Barkalmo Account Centre product SSO broker (short-lived, single-use authorization code + PKCE S256). Its Connect client registration and callback allowlist are applied in the Ecosystem repository, but the central API deployment is currently blocked by exhausted Render pipeline minutes. Keep CONNECT_SSO_ENABLED=false until the broker deployment is live and end-to-end tested. Never assume Shop Auth is Central Account.
- **Data:** Dedicated Connect schema and migrations, logically isolated from Shop commerce tables and other Barkalmo modules.
- **Offline data:** Keep local drafts and future offline queues in an isolated local persistence layer. Synchronise only after authentication, conflict handling and explicit server-side authorization are implemented.
- **Media:** S3-compatible storage using server-side signed uploads; validate file type, size, ownership, and malware-scan status.
- **Integrations:** Provider adapters behind a common interface. Each declares scopes, supported read/write operations, rate limits, approval status, and pricing constraints.
- **Operations:** CI, desktop/mobile build validation and release candidates. Production deployment remains subject to explicit owner approval.

## Security requirements

- Enforce authorization on the server, not only in the UI.
- Enforce RLS on every exposed Connect table and review grants independently of RLS.
- Encrypt provider tokens at rest and never expose them to clients.
- Use CSRF protection, secure sessions, input validation, rate limiting, and audit events.
- Apply object-level authorization to posts, messages, media, and communities.
- Provide reporting, blocking, moderation queues, and abuse response controls.
- Keep secrets out of source control and logs.
- Support account disconnect, export, and deletion workflows.
- Keep offline content private to the device and clearly distinguish unsynchronised drafts from published content.

## Provider adapter checklist

Document the official API reference, OAuth flow and scopes, supported operations, app review and business verification requirements, quota and pricing, token revocation, rate limits, and user-visible limitations. Keep an adapter disabled until authorization and policy requirements are satisfied. No scraping or unofficial account automation.

## Deployment boundary

Build and test configuration may be committed, but must not change production Render service configuration or trigger a production deployment without explicit owner approval. The existing approved Free-tier preview is already live.
