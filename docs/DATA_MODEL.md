# Barkalmo Connect — Data Model

## Database boundary
Connect must own a clearly isolated data boundary. The existing Barkalmo Supabase project currently contains other modules, so this project must not create or modify tables in that database until the owner confirms the target and isolation plan. The first proposal uses a dedicated connect schema or a dedicated Connect database; the choice depends on the verified deployment and Data API configuration.

Do not put Connect tables in public by default. Do not reuse or modify unrelated Cinema, HR, investor, family, or Barkalmo core tables.

## Identity mapping
Every Connect account maps to one immutable identity subject issued by Barkalmo Central Account. The actual subject format and token verification method must be confirmed before migrations or authentication code are enabled. Do not trust a user-supplied profile field or editable user metadata as proof of identity or role.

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

### Comments and reactions
- Comments reference a post and author; body length is bounded.
- Reactions reference a post and actor, with one reaction per actor/post in the initial model.

### Media assets
- id, owner, object key, content type, byte size, scan status, created timestamp.
- Objects are private by default. Public delivery must be mediated by an approved policy or signed URL.
- Never trust file extensions alone; validate actual content type and scan state.

### Future entities
Groups, memberships, conversations, messages, notifications, reports, moderation actions, external provider connections, publishing jobs, and provider webhook events are separate phases and must receive their own access policies.

## Authorization invariants
1. Every table reachable by an API has row-level security enabled.
2. Read policies distinguish public, follower-only, private, and owner access.
3. Write policies bind the actor to the verified identity; clients cannot set another author or owner.
4. UPDATE policies include both USING and WITH CHECK.
5. Provider tokens and sensitive moderation data are never exposed through client-readable tables.
6. Public data access is granted narrowly; table grants and RLS policies are both required.
7. No privileged SECURITY DEFINER function is introduced without a reviewed, narrowly scoped need.

## Migration gate
This is a design specification, not an applied migration. Before creating migration files:
- Verify the Central Account subject and JWT contract.
- Select and approve the Connect database/schema boundary.
- Generate the migration using the installed Supabase CLI in the project workspace.
- Review grants and RLS policies and run database security advisors/tests.
- Apply only to a development target first; production changes require separate approval.
