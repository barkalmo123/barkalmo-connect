# Barkalmo Central Account Integration

## Goal
Barkalmo Connect should use the existing Barkalmo Central Account rather than create a separate password silo.

## Current status
The Central Account protocol and client configuration have not yet been verified from this repository. Authentication must remain unconnected until the authoritative issuer, discovery metadata, client registration, redirect URIs, subject format, and token validation requirements are confirmed.

## Required contract
The identity owner must provide or confirm:
- Issuer URL and OIDC discovery endpoint, if OpenID Connect is supported.
- Authorization, token, user-info, and logout endpoints.
- Client ID and approved redirect URIs.
- Supported grant: Authorization Code with PKCE for public clients.
- Signing keys/JWKS and accepted signing algorithms.
- Stable, immutable subject (sub) format.
- Audience and issuer validation requirements.
- Scopes/claims available for basic identity.
- Session expiry, refresh, logout, and revocation behavior.
- Whether Supabase Auth is the identity broker or whether Connect must validate Central Account tokens through a dedicated server-side adapter.

## Security rules
- Never request or store a user's Central Account password in Connect.
- Never place client secrets, signing keys, or service credentials in browser code or Git.
- Validate signature, issuer, audience, expiry, nonce, and PKCE state as applicable.
- Do not authorize roles from editable profile metadata.
- Do not create a local account until the central identity has been validated.
- Keep callback URLs environment-specific and use HTTPS outside local development.

## Implementation gate
The current codebase must not display a working sign-in claim or accept unverified tokens. Once the authoritative contract is available, implement a small server-side identity adapter and test login, callback, refresh, logout, account linking, and revoked-session behavior.
