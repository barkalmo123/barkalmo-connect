# Server API implementation boundary

## Application service layer

`lib/social/service.ts` contains server-side application operations for feed reads, post creation, comment reads/writes and message sends. Every operation obtains its actor from the injected Central Account session adapter; request JSON cannot set the actor. Input bounds and opaque IDs are validated before repository calls. Message sends require an idempotency key and cap attachment counts.

The services are dependency-injected. They do not create a fake session, local password store, database connection, or implicit Supabase Auth dependency. They can only be mounted in route handlers after a verified Central Account adapter and persistent repositories have been supplied.

## HTTP boundary

`lib/server/http.ts` maps authentication and validation errors to safe HTTP responses and provides a fail-closed 503 response for routes whose identity/database adapters are not configured. Unexpected errors do not expose internal details. Authenticated responses are non-cacheable.

## Remaining implementation gates

- Obtain and verify the Central Account OIDC issuer, audience, JWKS, subject and callback contract.
- Implement the identity adapter with secure server-side sessions.
- Implement repository adapters against the dedicated `connect` schema in the selected Supabase project, using the Supabase CLI migration workflow and explicit approval before remote DDL.
- Add route handlers that compose verified dependencies; do not ship routes that silently use demo data.
- Add integration tests for object-level access, privacy, blocks, rate limits, media scan status, idempotency and RLS.
