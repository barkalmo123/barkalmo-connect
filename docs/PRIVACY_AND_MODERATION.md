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
