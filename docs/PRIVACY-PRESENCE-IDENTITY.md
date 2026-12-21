# Connect privacy, anonymous identity and presence

## User controls

The unified Settings page exposes:
- Profile discovery on/off.
- Who can mention the account.
- Message requests on/off.
- Online/activity status on/off.
- Presence audience: everyone, people the user follows, or nobody.
- Anonymous public display mode and a user-selected anonymous display name.

## Presence lifecycle

The application-wide PresenceHeartbeat sends a same-origin heartbeat while the app is visible and online. The Connect API refreshes a 90-second presence lease. Expired leases are removed opportunistically during active heartbeats. When activity status is disabled or audience is set to nobody, the API deletes the account's presence record instead of refreshing it.

Feed and account-discovery responses only include an online indicator when the viewer is permitted by the profile's visibility setting. The API does not expose raw last-seen timestamps.

## Anonymous display

When anonymous mode is enabled, supported public feed and comment projections use the anonymous display name and suppress the public handle/subject. Account discovery and the following list use the anonymous alias. The real Central Account identity remains available to the account owner and authorized Trust & Safety personnel.

Anonymous mode is a public-display privacy feature, not an assurance of anonymity in direct messages, payments, legal requests or other contexts where identity is required. Do not expose central account identifiers in public UI.

## Data and security

- Preferences are stored in `connect.profile_settings`.
- Short-lived presence leases are stored in `connect.agent_presence`.
- The presence table is service-only; clients update it only through the authenticated same-origin API.
- Presence visibility defaults to everyone for backward compatibility; users can opt out or restrict it.
- No background GPS or continuous location tracking is performed.
