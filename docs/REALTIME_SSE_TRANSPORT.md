# Realtime Server-Sent Events transport

## Implemented foundation

`lib/realtime/sse.ts` provides a framework-independent SSE response factory over the durable recipient-scoped event repository.

- Requires a server-derived `RequestActor`; the caller must authenticate the Central Account session before invoking it.
- Replays events using a validated, opaque `Last-Event-ID` cursor containing timestamp and event ID.
- Queries only the authenticated actor's event stream through `listForActor`.
- Emits typed SSE frames with opaque reconnect IDs and JSON event data.
- Sends periodic heartbeat comments and polls for newly appended events.
- Stops on request abort/disconnect, applies bounded batch and timing settings, and avoids exposing repository errors.
- Uses no-store/no-transform headers and disables common reverse-proxy buffering.

## Required integration boundary

This module is deliberately not mounted as an HTTP route. A future route must:
1. Validate the Barkalmo Central Account session server-side (issuer, audience, signature, expiry and stable subject).
2. Derive `RequestActor.subject` only from the validated session; never trust a subject from URL parameters or request JSON.
3. Construct the server-only Connect database adapter and repository.
4. Enforce per-user connection quotas and distributed rate limits before opening the stream.
5. Confirm database RLS/grants restrict event reads to the same recipient and apply retention policy.
6. Ensure event producers resolve recipients from trusted server-side relationships and minimize payloads.

## Operational notes

- Default polling interval is 2 seconds; heartbeat interval is 20 seconds; maximum batch size is 100.
- SSE is a one-way server-to-client transport. Client commands remain ordinary authenticated HTTP requests.
- Reconnect replay is at-least-once; clients must deduplicate by event ID.
- A failed stream closes without leaking database error details. Clients should reconnect with their last event ID and use bounded exponential backoff.
- Reverse proxies and hosting platforms must support long-lived streaming responses.
- No API route, identity adapter, database driver, schema migration, worker or production transport has been enabled. No deployment has occurred.
