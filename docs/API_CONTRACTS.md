# Barkalmo Connect — API contracts

This document defines the first server API boundary. It is a contract, not a claim that the endpoints or persistence adapters are already implemented.

## Common rules

- All write operations require a validated Barkalmo Central Account session.
- The server derives the actor subject from that session. Never accept actor, owner, sender, or recipient identity from request JSON.
- JSON requests use bounded strings, enumerated values, and bounded pagination.
- Return 400 for invalid input, 401 for missing/invalid identity, 403 for a denied action, 404 when a resource is absent or intentionally undiscoverable, 409 for a state conflict, and 429 when rate limited.
- Use a consistent error envelope: { "error": { "code": "INVALID_INPUT", "message": "..." } }.
- Do not reveal private profile, post, group, or conversation existence through error differences.
- Cursor pagination is opaque to clients. Default page size is 20; maximum is 50.
- Mutations should be idempotent where practical and emit audit events for sensitive actions.

## Initial resource surface

| Resource | Read | Write | Authorization |
|---|---|---|---|
| Profiles | Discoverable profile and own profile | Update own profile | Private profiles require an accepted follow relationship or owner access |
| Feed posts | Visible feed and individual visible posts | Create and delete own posts | Enforce post visibility and block relationships server-side |
| Comments | Comments on a visible post | Create and delete own comments | Parent post visibility applies |
| Communities | Discoverable directory and community detail | Join, leave, create, moderate | Private membership requires approval |
| Messages | Conversations in which actor participates | Send, edit or delete own messages | Verify active membership for every request |
| Notifications | Own notifications | Mark own notifications read | Recipient-only |
| Reports | No public listing | Submit report | Reporter identity is session-derived; review is moderator-only |

## Request bounds

- Handles: 3–30 characters; lowercase letters, digits, and underscores.
- Display names: 1–80 characters.
- Bio: maximum 500 characters.
- Post body: 1–5,000 characters.
- Comment body: 1–2,000 characters.
- Message body: 1–5,000 characters.
- Community name: 2–80 characters; description maximum 1,000 characters.
- Page size: integer 1–50.
- IDs: opaque strings; validate format and length, then verify ownership/relationship in the repository.

## Media

The browser may request a signed upload only after identity and ownership checks. The server must enforce an allowlist of content types, maximum byte size, generated object keys, upload expiry, and malware scanning. A media object is not publishable until its scan state is clean. Never accept arbitrary storage URLs as trusted media.

## Provider integrations

External social providers are separate from the native social API. Each provider adapter must be disabled by default and enabled only after official API support, OAuth scopes, app review, user consent, quota, pricing, and revocation behavior are documented. Never request or store a user's third-party social password.

## Implementation status

The TypeScript repository ports and validation helpers establish boundaries only. No database adapter, route implementation, Central Account token validation, media upload, or production deployment is implied by this document.
