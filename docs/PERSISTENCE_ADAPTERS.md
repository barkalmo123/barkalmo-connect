# Persistence adapter boundary

## Status

The repository now defines a minimal persistence boundary in `lib/persistence/contracts.ts`. This is an adapter contract, not a live database connection. No Supabase SDK client, credentials, remote SQL, schema, or migrations have been configured by this change.

## Boundary rules

- All Connect-owned records live in the dedicated `connect` schema.
- Never read or write Shop commerce tables, Shop profiles, or Shop Auth records as a shortcut.
- Resolve the immutable Central Account `sub` only after validating the upstream session. In the current initial migration, `connect.profiles.central_subject` is the Connect profile primary key; do not invent a separate UUID mapping or reuse a Shop/Supabase Auth identifier.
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

The SQL repositories have been reconciled against the checked-in Connect migrations for profile avatars, follow state, post media joins, reaction kinds, community/group membership fields, conversation participants and read cursors, notification preferences/delivery state, realtime event versioning, and Trust & Safety casework. The adapters remain unmounted and must not be treated as production-ready: repository-level SQL integration tests against an isolated test database, a concrete server-only SQL driver, verified Central Account issuer/client registration, and final authorization/RLS review are still required. No migration was applied and no live database connection was enabled by these code changes.


## Completion batch — integration and product gates

A disposable PostgreSQL 16 integration workflow now applies the checked-in Connect initial schema, Trust & Safety extension and reaction-domain correction in an isolated CI database. It asserts the expected 35-table schema, RLS enabled on every table, no browser policies or grants, and the supported reaction enum values. The test database is ephemeral and contains no production credentials or customer data.

The profile-by-handle adapter query was also corrected to qualify profile columns in its join with media assets, avoiding ambiguous column resolution.

The broader product capability blueprint is in `docs/PRODUCT_CAPABILITY_BLUEPRINT.md`. It covers first-party profiles and social graph, publishing and discovery, communities, messaging, creator/live experiences, trust and safety, accessibility, and cross-device/offline behavior. These are target capabilities; they are not represented as already live.

Still not activated: Central Account SSO, a concrete server-only SQL driver and mounted persistent APIs, private media storage and malware scanning, delivery providers, browser RLS policies, and native Android/Windows runtime. The PR is a code and test proposal only. Do not merge or deploy until the PR checks and review pass; do not apply migrations to the live Supabase project without a separate explicit approval.
