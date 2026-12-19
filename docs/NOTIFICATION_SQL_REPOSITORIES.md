# Notification SQL repositories

## Implemented

`lib/persistence/notification-repositories.ts` implements the notification, preference and delivery repository ports over the server-only `ConnectDatabase` abstraction.

- Notification listing is recipient-scoped, newest-first and cursor-paginated with a bounded page size.
- Unread count is computed server-side and checked for safe integer conversion.
- Mark-read and mark-all-read operations are scoped to the validated actor's own notifications.
- Preferences are scoped to the actor and upserted by channel/category.
- In-app notifications cannot be disabled; email and push can be configured as immediate, daily digest or off.
- Delivery enqueue verifies that the notification belongs to the supplied recipient and is idempotent on the notification/channel pair.
- Worker-only delivery claiming uses a transaction and `FOR UPDATE SKIP LOCKED` to avoid concurrent workers claiming the same row.
- Delivery state transitions require processing status; provider message IDs and error codes are bounded.

## Expected schema

The adapter expects:
- `connect.notifications`: `id`, `recipient_subject`, `actor_subject`, `kind`, `resource_type`, `resource_id`, `read_at`, `created_at`.
- `connect.notification_preferences`: `user_subject`, `channel`, `category`, `frequency`, `updated_at`, unique `(user_subject, channel, category)`.
- `connect.notification_deliveries`: `id`, `notification_id`, `recipient_subject`, `channel`, `status`, `attempts`, `next_attempt_at`, `provider_message_id`, `last_error_code`, `created_at`, `updated_at`, unique `(notification_id, channel)`.

These are adapter assumptions, not a live migration. No remote schema objects have been created.

## Operational and security requirements

- Only a trusted server-side worker may call `claimDue`, `markSent` or `markFailed`; never expose these methods through user-facing routes.
- Enforce RLS and minimum grants for recipient-scoped reads and writes. Repository predicates do not replace database authorization.
- A retry policy must cap attempts and apply backoff/dead-letter handling in the worker. `markFailed` records a retry time supplied by that worker; it does not calculate policy.
- Delivery providers, email/push credentials, digest batching, notification creation rules and transactional event outbox remain unconfigured.
- Confirm exact columns, enums, indexes and constraints against the CLI-generated Connect migration before wiring this adapter.
- Activate only after the Central Account issuer/session and server-only database driver are verified.
