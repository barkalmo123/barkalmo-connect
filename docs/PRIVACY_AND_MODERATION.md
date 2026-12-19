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


## Account lifecycle and platform enforcement

- Voluntary deactivation, reactivation and deletion are authenticated user requests with separate states, notices and audit events. A deactivated account is not a sanctioned account.
- Account suspension and termination are platform enforcement actions. Permanent deletion is a separate data lifecycle operation and must never be an automatic consequence of a report or risk score.
- Reports and automated signals create or enrich a case; report volume is not proof. Preserve provenance, signal/rule version, confidence, evidence references and timestamps. Minimize sensitive evidence and restrict access.
- Automation may prioritize cases and apply narrowly scoped, expiring protective controls for credible urgent risk. It cannot authorize permanent suspension, termination or deletion.
- A reviewer may investigate and recommend within their assigned scope. A Superadmin must explicitly authorize high-impact account sanctions unless a specific, time-limited delegation is recorded.
- Superadmins can amend or reverse active sanctions. Amendments are new append-only events referencing the prior decision; never overwrite or erase the original audit record.
- Appeals are assigned to the Superadmin or a manager with explicit case assignment. Where practical, the appeal reviewer must be independent from the original decision-maker. Record evidence, reasons, outcome and notice delivery.
- Reporter identity remains hidden from the reported user. Case evidence and private messages are accessible only to specifically authorized staff for a documented purpose.
- Manager assignment, permissions, expiry and revocation are audited. Managers cannot self-assign, expand their own scope or delegate authority onward.

## Account and activity security

- Require server-verified Central Account identity, issuer/audience/JWKS validation, secure sessions, MFA/step-up checks for sensitive actions, session inventory and revocation.
- Protect sign-in, recovery, messaging, posting, search, reports, uploads and exports with rate limits, idempotency, anomaly monitoring and abuse-resistant verification.
- Enforce least privilege, RLS, parameterized queries, object-level authorization, CSRF protection, input/output validation, private media quarantine and malware scanning.
- Keep secrets and provider tokens server-side; never log passwords, tokens, private message bodies, signed URLs or full sensitive payloads.
- Use append-only security and moderation audit events, alert on anomalous privileged activity, rotate secrets and test backups and incident response.

## Implementation status

The settings UI, legal drafts and pure trust-safety policy contracts are preview/design work. They do not yet constitute an active moderation engine, live account lifecycle workflow, admin console, or production security guarantee. Those require verified Central Account sessions, trusted database adapters and RLS, server APIs, case assignment and approval workflows, notification delivery, operational monitoring and independent security testing.
