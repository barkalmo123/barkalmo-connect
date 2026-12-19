# Bookmark, repost and community SQL repositories

## Implemented

`lib/persistence/community-content-repositories.ts` implements bookmark, repost and community persistence ports using parameterized SQL and the server-only `ConnectDatabase` contract.

### Bookmarks
- List only the authenticated user's bookmarks.
- Re-check source-post visibility and mutual blocks when listing or adding.
- Idempotent add behavior and owner-only removal.
- Cursor-paginated results.

### Reposts
- Restrict repost creation and listing to public source posts.
- Require the source author profile to be discoverable and enforce mutual-block exclusion.
- Idempotent creation and actor-only removal.
- Cursor-paginated results.

### Communities
- Discover public communities and private communities where the actor has an active or pending membership.
- Restrict private community details to active members.
- Create community and owner membership atomically.
- Public joins become active; private joins become pending.
- Preserve existing membership status on repeated join; a former member may rejoin.
- Owners cannot leave until ownership is transferred.
- Member lists require public visibility or active membership in a private community.

## Expected Connect schema shape

The adapters expect:
- `connect.bookmarks`: `post_id`, `owner_subject`, `created_at`, unique `(post_id, owner_subject)`.
- `connect.reposts`: `post_id`, `actor_subject`, `created_at`, unique `(post_id, actor_subject)`.
- `connect.communities`: UUID `id`, unique `slug`, `name`, `description`, `visibility`, `created_by_subject`, timestamps.
- `connect.community_members`: `group_id`, `user_subject`, `role`, `status`, nullable `joined_at`, unique `(group_id, user_subject)`.

These are adapter expectations, not a migration. Reconcile them with the CLI-generated migration before any runtime connection. No database objects have been created or changed.

## Required review and tests

- Confirm all column names, enum values, uniqueness constraints and foreign keys against the final schema.
- Add RLS/grant policies mirroring actor ownership and private community membership; repository predicates do not replace RLS.
- Test concurrent duplicate bookmarks/reposts, block races, deleted or hidden source posts, private-community pending requests, banned-member rejoin behavior, owner transfer and cursor boundaries.
- Decide whether community slug changes and membership audit history are supported.
- Connect only after Central Account validation and the reviewed database driver are implemented.
