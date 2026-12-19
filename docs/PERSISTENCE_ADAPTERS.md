# Persistence adapter boundary

## Status

The repository now defines a minimal persistence boundary in `lib/persistence/contracts.ts`. This is an adapter contract, not a live database connection. No Supabase SDK client, credentials, remote SQL, schema, or migrations have been configured by this change.

## Boundary rules

- All Connect-owned records live in the dedicated `connect` schema.
- Never read or write Shop commerce tables, Shop profiles, or Shop Auth records as a shortcut.
- Resolve the immutable Central Account `sub` only after validating the upstream session. Map it to a Connect-owned user ID; do not assume it equals a Shop or Supabase Auth identifier.
- Use parameterized SQL statements. Never interpolate request data into SQL text.
- Keep multi-row operations in a database transaction; commit all related changes or roll them all back.
- Enforce ownership, visibility, block/mute, membership and moderation rules in server-side repositories and database policies.
- Do not expose service credentials or persistence adapters to browser bundles.
- Fail closed for protected mutations if identity mapping or persistence is unavailable.

## Adapter implementation sequence

1. Confirm Central Account issuer, JWKS, audience, stable subject and session lifecycle.
2. Generate the initial migration through the approved Supabase CLI workflow in the correct authenticated workspace.
3. Review the migration and RLS/grants for `connect` only; do not apply it yet.
4. Implement and test the database adapter against the reviewed schema using a server-only credential.
5. Implement Central Account subject mapping and ensure it cannot create duplicate Connect users under concurrency.
6. Add repository adapters incrementally, starting with profiles and follows, then posts/comments, communities, messaging and notifications.
7. Test authorization, transaction rollback, uniqueness races, pagination, deletion and cross-tenant isolation.
8. Only then mount API routes and connect the user interface to persistent services.

## Current limitations

The contracts do not provide a concrete SQL driver, Supabase implementation, migration, schema access, RLS policies or API routes. The Central Account issuer and client registration remain unverified. No database change was made.
