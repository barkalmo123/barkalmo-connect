# First SQL repository adapters

## Implemented contracts

`lib/persistence/profile-follow-repositories.ts` now provides SQL-backed implementations of the profile and follow repository ports using the generic ConnectDatabase boundary.

- Profile lookup by Central Account subject and normalized handle.
- Profile reads honor public/private visibility and accepted-follow access.
- Mutual blocks suppress profile discovery and follow relationship listing.
- Profile updates are scoped to the authenticated actor's own Central Account subject.
- Follow requests become accepted for public profiles and pending for private profiles.
- Existing follow status is preserved on duplicate follow requests.
- Follow/unfollow and paginated follower/following queries use parameterized SQL.
- Follow creation and relationship listing reject relationships across a mutual block.
- Private profile and block predicates are applied in SQL for both handle and subject lookups.

## Required schema alignment

The adapter expects these Connect-only columns:
- `connect.profiles`: `central_subject`, `handle`, `display_name`, `bio`, `avatar_object_key`, `visibility`, `created_at`, `updated_at`.
- `connect.follows`: `follower_subject`, `followed_subject`, `status`, `created_at`, with a unique constraint on the subject pair.
- `connect.blocks`: `blocker_subject`, `blocked_subject`.

These are implementation assumptions to reconcile with the final CLI-generated migration. They are not proof that the tables exist.

## Important limitations and review items

- The adapter is not wired to a concrete Supabase/PostgreSQL driver or API route.
- The Connect schema has not been created; these queries will fail until the reviewed migration is applied.
- The identity adapter must validate Central Account sessions and provision/map Connect-owned subjects before repository calls.
- The SQL driver must use a server-only credential scoped to Connect and must not expose Shop Auth or commerce data.
- Database RLS and grants remain mandatory defense in depth; query predicates do not replace them.
- A concurrency test suite must verify duplicate follows, concurrent profile updates, private-follow requests, cursor boundaries, and block/follow races.
- The current follower-list cursor is a timestamp plus subject tuple; clients must treat it as opaque.

No remote database changes were made.
