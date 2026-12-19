# Messaging SQL repository

## Implemented

`lib/persistence/message-repository.ts` implements the MessageRepository port over the server-only `ConnectDatabase` abstraction.

- Conversation message reads require active participant membership.
- Reads and sends are blocked when either direction of a block exists between the actor and another active participant.
- Message sends require a bounded body, a bounded idempotency key and no more than ten unique attachments.
- Attachment ownership and clean malware-scan status are checked before sending.
- Message and ordered attachment rows are inserted in one transaction.
- Repeated sends with the same conversation, sender and idempotency key return the original message.
- Message edits and soft deletion are sender-only and require active membership.
- Deletion removes attachment links atomically while preserving a deleted-message tombstone.
- Read cursors can only reference messages in the same conversation and cannot move backwards.
- Message history is cursor-paginated and bounded to 100 rows.

## Expected schema

The adapter expects the proposed `connect.conversations`, `connect.conversation_participants`, `connect.messages`, `connect.message_attachments`, `connect.message_read_cursors`, `connect.blocks` and `connect.media_assets` tables.

Specific adapter assumptions to verify against the CLI-generated migration:
- Participant status includes `active`.
- Messages include `idempotency_key`, `edited_at` and `deleted_at`.
- A unique constraint exists for `(conversation_id, sender_subject, idempotency_key)`.
- Message attachments have `message_id`, `media_id` and integer `position`, with a unique order per message.
- Read cursors are unique on `(conversation_id, user_subject)`.
- Media rows expose `owner_subject` and `scan_status`.

These are not live schema changes. The adapter is not connected to Supabase.

## Security and product decisions still required

- Confirm the schema columns and constraints before connecting this adapter.
- Decide the direct-message request/acceptance and recipient message-preference rules. This adapter only permits sending into an existing active conversation; it does not create conversations or bypass requests.
- Review group conversation block semantics. Current behavior deliberately fails closed if a block exists between the actor and any other active participant.
- Define edit windows, attachment retention, message-reporting, deletion retention and conversation archival policies.
- Add integration tests for simultaneous idempotent sends, duplicate keys, participant removal races, block races, attachment scan races, read-cursor concurrency and deleted-message rendering.
- Add RLS and minimum grants. Repository predicates do not replace database authorization.
- Activate only after the Central Account issuer/session and server-only database driver are verified.
