# Barkalmo Connect — Data Model

## Database boundary
The selected Supabase target is the **Shop with mose** account, project **Barkalmo shop** (`flmdzwstbjueowvkfhug`, `eu-central-1`). This project already contains Shop commerce structures and data, including customer profiles, products, carts, orders, payments, and related tables.

Connect uses a dedicated `connect` schema in this project. Migration `20261219150002_connect_initial_schema` is applied and created 26 Connect tables. All 26 tables have RLS enabled. The schema is not exposed to `anon` or `authenticated`; those roles have no schema usage or table privileges. `service_role` is the only role with schema/table access, and must remain server-side. No Connect tables are created in `public`. Do not alter, repurpose, or depend on Shop tables, Shop customer profiles, Shop orders, payment data, or Shop's existing Auth setup. Do not reuse or modify unrelated Cinema, HR, investor, family, or Barkalmo core tables.

A live security-advisor check found 26 `rls_enabled_no_policy` findings for Connect tables. This is currently fail-closed because client roles have no schema/table grants; it is not a complete RLS policy implementation. The next policy migration must be designed against the actual verified Central Account subject/session model before any client grants are added.

## Identity mapping
Every Connect account maps to one immutable identity subject issued by Barkalmo Central Account. The actual subject format and token verification method must be confirmed before migrations or authentication code are enabled. The existence of `auth.users` and Shop profile records does not establish that Shop Auth is Barkalmo Central Account. Do not trust a user-supplied profile field or editable user metadata as proof of identity or role.

## Core entities
### Profiles
- id: immutable Connect user identifier mapped to the verified central identity subject.
- handle: unique, normalized public handle.
- display_name, bio, avatar_object_key.
- profile_visibility: public or private.
- created_at, updated_at.

### Posts
- id, author_id, body, visibility, timestamps.
- Visibility: public, followers, or private.
- Media is stored separately; the post references validated media records rather than arbitrary external paths.

### Follows
- follower_id, followed_id, creation timestamp.
- Unique pair; self-follow prohibited.
- Private-profile follow requests can be added as a separate approval state before enabling private profiles.

### Communities and memberships
- Communities have a unique normalized slug, name, description, visibility and timestamps.
- Memberships bind a user to a community with owner, moderator or member role and active, pending, banned or left state. Private community membership and member lists are visible only to authorized participants/moderators.
- Community creation assigns the creator as owner in the same transaction; membership transitions must be idempotent.

### Comments, reactions, reposts, and bookmarks
- Comments reference a post and author; body length is bounded. Replies and moderation state should be explicit if threaded discussions are enabled.
- Reactions reference a post and actor, with one reaction per actor/post in the initial model. Reaction types should be constrained to an approved set.
- Reposts reference the original post and the actor who reposted it; original author and visibility rules remain authoritative.
- Bookmarks are private to the saving user and must never appear in public feed queries.

### Follows
- A directed follower/followed pair with a unique constraint and no self-follow.
- Private profiles require a pending request until accepted; public profiles can accept immediately.
- Blocking either direction prevents new follows and suppresses existing relationship visibility according to the safety policy.

### Reports and moderation
- Reports reference a reporter, target type/id, reason code, optional explanation, and review status. Current tables are only the initial case intake model; they do not yet implement manager assignment, automated analysis summaries or Superadmin approval gates.
- Report details and moderation actions are restricted to authorized moderation roles; never expose reporter identity publicly.
- Blocks and mutes are directional user relationships and must be enforced in feed, search, follow, and messaging queries.

### Media assets
- id, owner, object key, content type, byte size, scan status, created timestamp.
- Objects are private by default. Public delivery must be mediated by an approved policy or signed URL.
- Never trust file extensions alone; validate actual content type and scan state.

### Existing and planned trust entities
The initial schema already contains groups, memberships, conversations, messages, notifications, reports, moderation actions and appeals. It does not yet contain a complete case-assignment model, automated risk-signal evidence ledger, Superadmin approval/delegation records, sanction amendment history, account lifecycle requests, or immutable audit events. These require a reviewed follow-up migration.

## Authorization invariants
1. Every table reachable by an API has row-level security enabled.
2. Read policies distinguish public, follower-only, private, and owner access.
3. Write policies bind the actor to the verified identity; clients cannot set another author or owner.
4. UPDATE policies include both USING and WITH CHECK.
5. Provider tokens and sensitive moderation data are never exposed through client-readable tables.
6. Public data access is granted narrowly; table grants and RLS policies are both required.
7. No privileged SECURITY DEFINER function is introduced without a reviewed, narrowly scoped need.
8. Connect schema grants and policies must not broaden access to Shop's existing public schema or tables.

## Migration gate
The initial schema migration is applied. Before creating further migration files:
- Verify the Central Account subject and JWT contract.
- Confirm whether the dedicated `connect` schema can be safely exposed through the Supabase Data API, or keep access server-only.
- Confirm schema grants, default privileges, and RLS behavior without changing Shop's existing policies.
- Generate the migration using the installed Supabase CLI in the project workspace.
- Review grants and RLS policies and run database security advisors/tests.
- Apply only to a development target first; production changes require separate approval.
