# Content SQL repositories: posts, comments and reactions

## Implemented

`lib/persistence/content-repositories.ts` implements the feed, comment and reaction repository ports using the parameterized `ConnectDatabase` interface.

- Feed reads apply author profile visibility, post visibility, accepted-follow and mutual-block predicates.
- Post creation validates body length and media count, and checks that every attached media item belongs to the actor and has a clean scan status inside the same transaction.
- Post deletion is restricted to the author.
- Comment reads and writes require access to the parent post; replies must reference a comment on the same post.
- Comment deletion is restricted to its author.
- Reaction writes are unique per (post, actor); changing reaction kind updates the existing row rather than duplicating it.
- Reaction reads/writes respect post visibility and mutual blocks.
- Feed and comment lists use bounded page sizes and opaque timestamp/ID cursors.

## Expected Connect schema shape

The adapter assumes:
- `connect.posts`: UUID `id`, `author_subject`, `body`, `visibility`, UUID[] `media_ids`, `created_at`, `updated_at`.
- `connect.comments`: UUID `id`, UUID `post_id`, `author_subject`, nullable UUID `parent_comment_id`, `body`, `created_at`.
- `connect.reactions`: UUID `post_id`, `actor_subject`, `kind`, `created_at`, unique `(post_id, actor_subject)`.
- `connect.media_assets`: UUID `id`, `owner_subject`, `scan_status`.

These are adapter expectations only and must be reconciled with the CLI-generated migration. No such database objects have been created.

## Review items before runtime use

- Confirm the exact schema and column types against the approved migration.
- Enforce equivalent RLS and grants; SQL predicates are not a replacement for database authorization.
- Verify post visibility policy with product decisions for public posts on private profiles.
- Add integration tests for concurrent reaction upserts, post deletion with comments, reply-parent validation, media ownership/scan races, block races and cursor boundaries.
- Decide and test deletion semantics (cascade, tombstone or retention) before applying foreign-key constraints.
- Connect only after Central Account session validation and the server-only database driver are implemented.

No live database, API route or UI integration was activated by this milestone.
