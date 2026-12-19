# Barkalmo Connect — Security Baseline

## Identity and sessions
- Use the verified Barkalmo Central Account integration.
- Validate identity on the server for protected operations.
- Never use editable user profile metadata for authorization.
- Avoid shared mutable auth clients across server requests.
- Mark authenticated responses private and non-cacheable.

## Data access
- Enforce object-level authorization on every read and write.
- Enable RLS on every exposed table.
- Use least-privilege grants as well as RLS policies.
- Validate author, owner, membership, and destination on the server.
- Avoid privileged database functions unless separately reviewed.

## User content
- Validate and bound text, metadata, and upload size.
- Scan uploaded media before making it available.
- Rate-limit account creation, posting, messaging, reactions, and reports.
- Provide report, block, mute, and moderation controls.
- Prevent HTML/script injection and unsafe link rendering.

## External networks
- OAuth only; request minimum scopes.
- Encrypt provider tokens at rest and keep them server-side.
- Support disconnect and token revocation.
- Display exactly which provider operations are supported.
- No scraping, credential collection, or API policy bypass.

## Operations
- Keep secrets in environment/secret stores, never in Git.
- Use dependency lockfiles and automated vulnerability checks.
- CI may lint, test, and build but must not deploy.
- Production deployment and any paid service require explicit owner approval.


## Notifications and real-time security

- Notification records and delivery jobs are recipient-scoped; workers must derive recipients from trusted server events, not client payloads.
- In-app notifications remain available regardless of email/push preferences. External channel defaults are opt-in/off until a user explicitly configures them.
- Verify webhook signatures for delivery providers and make retries idempotent. Do not log tokens, signed URLs, message bodies or full provider payloads.
- Real-time subscriptions are authorized on the server for every recipient and active conversation participant. Re-check authorization after reconnect and membership changes; do not rely on client-supplied channel names.
- Persist event IDs and use cursors for replay protection and reconnect. Deduplicate event delivery.
- Do not place message text or private content in push/email previews. Mark message read cursors only after confirming the message belongs to the conversation and the actor is an active participant.
- Message mutation and delivery operations must be rate-limited and audited where appropriate.
