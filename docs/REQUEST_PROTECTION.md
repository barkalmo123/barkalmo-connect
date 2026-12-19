# Request protection and idempotency

## Purpose

Barkalmo Connect must resist spam, automated abuse, accidental retries and duplicate financial- or social-impacting actions. The code in `lib/server/request-protection.ts` defines persistence-independent contracts only. It does not yet enforce limits at runtime.

## Rate limiting requirements

- Enforce limits on the server, after deriving a trusted identity or network scope.
- Use atomic, distributed counters or token buckets shared by all application instances. Per-process memory counters are not production-safe.
- Never trust a client-supplied actor ID, forwarded IP header, or arbitrary scope key. Configure trusted proxy handling explicitly.
- Apply per-user limits to authenticated social mutations, per-IP-prefix limits to unauthenticated login attempts, and separate provider-account limits to external integrations.
- Return standard rate-limit metadata and a bounded `Retry-After`; avoid exposing internal keys or abuse signals.
- Add stricter controls for account recovery, registration, media-ticket creation, messaging and report submission.
- Monitor false positives and provide a safe appeal/support path. Do not silently weaken protections during store outages.

## Idempotency requirements

- Scope keys by immutable authenticated subject and operation name.
- Bind each key to a canonical request fingerprint. Reuse with a different payload returns conflict.
- Reserve the key atomically before executing the mutation.
- A completed request replays the stored response; an in-progress request returns a conflict/retry response; a retryable failure can be retried under explicit adapter rules.
- Store only the minimum response needed for replay, with a documented expiry and privacy-conscious retention.
- Never use idempotency as a substitute for authorization, database uniqueness constraints or transaction boundaries.
- For messages, posts and other mutations, persist the idempotency record and domain mutation transactionally where the database supports it.

## Required production adapters

1. A distributed `RateLimitStore` with atomic consume semantics.
2. A durable `IdempotencyStore` with atomic reservation and completion.
3. Server middleware/route integration using validated Central Account identity.
4. Observability for throttling, collisions, retries and store failures.
5. Integration tests for concurrent requests, replay, payload mismatch, expiry and outage behavior.

Sensitive mutations must fail closed when the protection store is unavailable. Read-only public content may use a separately reviewed degraded policy.

## Current status

The interfaces and conservative starting policies are committed. No distributed store, route middleware, rate-limit enforcement or durable idempotency adapter is configured. Central Account identity and persistent Connect storage remain prerequisites. No Shop database objects have been changed.
