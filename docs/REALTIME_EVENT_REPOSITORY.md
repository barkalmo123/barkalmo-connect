# Realtime event SQL repository

## Implemented

`lib/persistence/realtime-event-repository.ts` implements the durable event-log repository port.

- Appends version-1 events to a recipient-scoped event log.
- Validates event type, ID, timestamp, optional conversation ID and JSON-serializable payload.
- Enforces a 16 KiB serialized payload ceiling.
- Uses the event ID as an idempotency key; duplicate appends do not create duplicate rows.
- Replays events only for the authenticated actor's Central Account subject.
- Supports ascending timestamp/ID cursor replay with a bounded batch size of 100.
- Maps persisted events back to the existing realtime event contract.

## Expected schema

The adapter expects `connect.realtime_events` with:
- `id` text primary key or globally unique text key (max 128 characters).
- `recipient_subject` text, indexed with `occurred_at` and `id`.
- `version` integer, currently constrained to 1.
- `event_type` text or enum constrained to the supported event names.
- `occurred_at` timestamptz.
- `conversation_id` nullable text.
- `payload` jsonb.

Recommended index: `(recipient_subject, occurred_at, id)`. Apply retention/partitioning according to an approved policy. This adapter does not create schema objects.

## Authorization and delivery rules

- `RealtimeEvent.subjectId` is interpreted as the recipient subject for this adapter. Producers must resolve recipients from trusted server-side relationships and authorize each recipient before appending. Never accept recipient subjects from browser payloads.
- Event payloads must be minimized and visibility-filtered before append. Do not put private message bodies, access tokens, secrets or unnecessary personal data into event payloads.
- RLS and minimum grants must enforce recipient-only reads. The repository predicate is not a substitute for database authorization.
- Event IDs must be globally unique. A duplicate ID is treated as an idempotent replay; producers must not reuse IDs for different event content.
- This is durable replay, not a realtime transport. WebSocket/SSE fan-out, reconnect orchestration, client acknowledgement, retention jobs and delivery monitoring remain separate work.
- Confirm exact schema, constraints and grants against the CLI-generated migration before wiring the adapter. No database migration has been created or applied.
- Activate only after Central Account authentication and the server-only database driver are verified.
