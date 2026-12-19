# Privacy, safety and moderation

## User-facing controls
- Profile visibility: public or private.
- Post visibility: public, followers, or private.
- Search discoverability preference.
- Mention permissions and notification preferences.
- Block and mute controls, report flows, and moderation appeals.
- Community membership visibility and role disclosure.

## Server-side enforcement requirements
- UI preferences are not security boundaries. Every request must enforce visibility and relationship rules on the server.
- Private-profile follow requests must be approved before follower-only content is readable.
- Blocks are directional and must suppress profile discovery, follows, feed content, and message delivery in both relevant directions according to documented policy.
- Mutes affect the muting user's feed/notifications without notifying the muted user.
- Reports must be private to the reporter and authorized moderation staff. Do not reveal reporter identity to the reported account.
- Moderation actions require role checks, reason codes, timestamps, actor IDs, and an immutable audit trail.
- Group roles are scoped to the group; they do not grant global platform privileges.
- Provide a review/appeal path for account or content restrictions.

## Retention and privacy
- Collect only data required for service operation, safety, and user-requested features.
- Publish retention periods for messages, reports, deleted content, and account closure before production launch.
- Define export and deletion workflows, including backups and legal retention exceptions.
- Notification delivery must respect per-channel preferences and avoid leaking private content in email/push previews.

## Preview limitation
The settings screen is client-side demonstration state. It does not enforce profile visibility, suppress content, block accounts, or change delivery preferences. Those guarantees require authenticated server endpoints, database policies, and security tests.


## Relationship policy details

- A block is directional in storage but enforced as a two-way safety boundary: if A blocks B or B blocks A, neither account can discover the other's profile, follow, exchange direct messages, or receive the other's content through ordinary discovery/feed surfaces.
- A mute is directional: it changes only the muting user's feed and notification delivery. It does not notify the muted account and does not prevent profile visits or direct messages by itself.
- The server must resolve block and mute relationships from trusted persistence for every relevant request. Clients cannot submit flags such as \`isBlocked\`, \`isMuted\`, or \`isFollower\` as authority.
- Owners can always view and manage their own profile and content. For other viewers, a private profile requires an accepted follow. A followers-only post requires an accepted follow even when its author's profile is public.
- Direct-message delivery requires active conversation membership, recipient message permission, and no block in either direction.
- Moderation review actions must be performed by a verified moderator with scope-appropriate authority. Every action records the moderator, report, action, reason code, and timestamp in an append-only audit record. Group moderators do not receive platform-wide moderation rights.
- A report must not expose the reporter to the reported user. Any appeal must be reviewed by an authorized person who did not make the original decision where operationally possible.

## Implementation boundary

The \`lib/social/policies.ts\` predicates are reusable policy helpers, not a substitute for resolving relationships or enforcing authorization in a trusted server adapter. Repository interfaces define the required persistence operations; no live block, mute, moderation, or database behavior is enabled by these contracts alone.
