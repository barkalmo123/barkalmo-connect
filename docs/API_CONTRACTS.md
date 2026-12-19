# Barkalmo Connect — API contracts

This document defines the first server API boundary. It is a contract, not a claim that the endpoints or persistence adapters are already implemented.

## Common rules

- All write operations require a validated Barkalmo Central Account session.
- The server derives the actor subject from that session. Never accept actor, owner, sender, or recipient identity from request JSON.
- JSON requests use bounded strings, enumerated values, and bounded pagination.
- Return 400 for invalid input, 401 for missing/invalid identity, 403 for a denied action, 404 when a resource is absent or intentionally undiscoverable, 409 for a state conflict, and 429 when rate limited.
- Use a consistent error envelope: { "error": { "code": "INVALID_INPUT", "message": "..." } }.
- Do not reveal private profile, post, group, or conversation existence through error differences.
- Cursor pagination is opaque to clients. Default page size is 20; maximum is 50.
- Mutations should be idempotent where practical and emit audit events for sensitive actions.

## Initial resource surface

| Resource | Read | Write | Authorization |
|---|---|---|---|
| Profiles | Discoverable profile and own profile | Update own profile | Private profiles require an accepted follow relationship or owner access |
| Feed posts | Visible feed and individual visible posts | Create and delete own posts | Enforce post visibility and block relationships server-side |
| Comments | Comments on a visible post | Create and delete own comments | Parent post visibility applies |
| Communities | Discoverable directory and community detail | Join, leave, create, moderate | Private membership requires approval |
| Messages | Conversations in which actor participates | Send, edit or delete own messages | Verify active membership for every request |
| Notifications | Own notifications | Mark own notifications read | Recipient-only |
| Reports | No public listing | Submit report | Reporter identity is session-derived; review is moderator-only |

## Request bounds

- Handles: 3–30 characters; lowercase letters, digits, and underscores.
- Display names: 1–80 characters.
- Bio: maximum 500 characters.
- Post body: 1–5,000 characters.
- Comment body: 1–2,000 characters.
- Message body: 1–5,000 characters.
- Community name: 2–80 characters; description maximum 1,000 characters.
- Page size: integer 1–50.
- IDs: opaque strings; validate format and length, then verify ownership/relationship in the repository.

## Media

The browser may request a signed upload only after identity and ownership checks. The server must enforce an allowlist of content types, maximum byte size, generated object keys, upload expiry, and malware scanning. A media object is not publishable until its scan state is clean. Never accept arbitrary storage URLs as trusted media.

## Provider integrations

External social providers are separate from the native social API. Each provider adapter must be disabled by default and enabled only after official API support, OAuth scopes, app review, user consent, quota, pricing, and revocation behavior are documented. Never request or store a user's third-party social password.

## Implementation status

The TypeScript repository ports, Supabase S3/Bouncer adapter contracts, and validation helpers establish boundaries only. No database adapter, route implementation, Central Account token validation, media upload, or production deployment is implied by this document.

## Secure media upload lifecycle

1. The authenticated client requests an upload ticket with media kind, declared content type, and byte size. The server derives the owner from the Central Account session.
2. The server checks the media allowlist and size limit, generates an opaque media ID and object key, stores a pending media record, and issues a short-lived upload ticket for that single object.
3. The client uploads directly to private object storage using only the ticket and required headers. No storage credentials are sent to the browser.
4. The client asks the server to finalize the upload. The server verifies object existence, actual byte size, file signature/detected content type, and checksum; client-provided MIME and filename are not trusted.
5. The server runs the configured malware/content scanner. The asset remains pending until a trusted scan result is received. Rejected or unverifiable objects remain unavailable and are deleted or quarantined according to retention policy.
6. Only an asset owned by the authenticated actor with scan status clean can be attached to a post, comment, or message. The server rechecks ownership and status at attachment time.

### Initial media limits

| Media kind | Accepted types | Maximum size |
|---|---|---:|
| Image | JPEG, PNG, WebP, GIF, AVIF | 20 MiB |
| Video | MP4, WebM, QuickTime | 250 MiB |
| Audio | MPEG, MP4, OGG, WAV, WebM | 50 MiB |

Limits are initial application policy and may be tightened by server configuration. Do not treat file extensions or browser-reported MIME as proof of content. Storage buckets must be private by default; delivery should use authorization-checked, short-lived URLs or a controlled media proxy. Barkalmo Connect uses the dedicated private Supabase Storage S3-compatible bucket in the selected Shop with mose / Barkalmo shop project, and the existing Bouncer scanner. See [MEDIA_STORAGE_AND_SCANNING.md](./MEDIA_STORAGE_AND_SCANNING.md) for the integration contract and fail-closed lifecycle. Supabase S3 access keys are server-only and must never be exposed to clients.

### Failure and abuse handling

- Upload tickets expire quickly and are bound to one generated object key, expected content type, and maximum size.
- Rate-limit ticket creation, finalization, and repeated scan failures per account and network.
- Enforce quotas for total pending uploads and stored bytes per account.
- Prevent path traversal by never accepting object keys from the client.
- Make finalization idempotent and prevent duplicate media attachment where the product policy requires it.
- Do not expose scanner internals, private object keys, or storage credentials in API responses or logs.

## Notifications and real-time events

- In-app notifications are the durable source of truth and remain enabled; email and push are optional per-category channels.
- Preferences are keyed by account, channel and category. Supported frequencies are immediate, daily digest and off. Missing external-channel preferences default to off.
- Delivery workers claim due jobs, use idempotent provider dispatch, record provider message IDs, and retry transient failures with bounded backoff. Permanent failures are terminal and observable to the account owner through delivery state without leaking provider secrets.
- Notification reads are recipient-only. The API supports unread counts, mark-one-read and mark-all-read.
- Push and email payloads contain generic titles and deep links only; never include private message bodies, sensitive content, or private resource details.
- Real-time events use a versioned envelope with a unique event ID, timestamp, authenticated subject, optional conversation ID and typed event name. Persist an event/cursor before fan-out so reconnecting clients can resume without treating the socket as the source of truth.
- Before subscribing or dispatching, the server must verify current Central Account identity and re-check notification ownership or active conversation membership. Filter events per recipient; never broadcast private conversation channels to arbitrary clients.
- Reconnect uses an opaque cursor (event timestamp plus unique event ID); clients deduplicate by event ID. Clients cannot choose another subject, recipient, or conversation membership.
- Message send uses a bounded idempotency key to prevent duplicate sends. Edit/delete is sender-only. Read receipts advance a per-participant cursor monotonically and disclose only the reader's permitted status.
- Enforce message rate limits, active participant checks, block rules, attachment ownership and clean Bouncer scan state on every send. Presence is ephemeral and must not disclose sensitive activity to blocked users.
- These contracts do not establish a live realtime provider, email sender, push provider, or worker. Those require implementation, credentials and security testing.
