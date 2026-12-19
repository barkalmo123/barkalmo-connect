# Barkalmo Account Centre Integration

## Decision
Barkalmo Connect uses the existing **Barkalmo Ecosystem Account Centre**. It does not create a second password database, registration system, or independent recovery flow.

The integration uses the ecosystem's first-party product SSO broker:
- Account Centre: `https://barkalmo-ecosystem-preview.onrender.com/account.html`
- SSO API: `https://barkalmo-ecosystem-api.onrender.com`
- Product ID: `connect`
- Callback: `https://barkalmo-connect.onrender.com/api/auth/barkalmo/callback`

## Sign-in flow
1. Connect creates a cryptographically random state and PKCE verifier, stores them in short-lived HttpOnly cookies, and redirects to the Account Centre with the registered product ID, exact callback URL, state and S256 challenge.
2. The user signs in or registers through the existing Barkalmo Account Centre and its central Supabase Auth session.
3. The Account Centre calls the ecosystem API's `POST /api/sso/authorize` endpoint using the central access token. The broker verifies the session and issues a random, hashed, 90-second, single-use authorization code.
4. The Account Centre redirects only to Connect's exact registered HTTPS callback.
5. Connect's server exchanges the code at `POST /api/sso/exchange` using HTTP Basic client authentication and the PKCE verifier.
6. The broker returns the stable Barkalmo account ID and verified account profile. Connect encrypts a short-lived, HttpOnly, Secure, SameSite=Lax session cookie using its own server-only session key.

No Barkalmo password, central access token, refresh token, or provider secret is stored in Connect. The callback validates state, the broker consumes the code once, and Connect's session cookie is encrypted at rest in the browser.

## Environment configuration
Set only on the server:
- `CONNECT_ACCOUNT_CENTER_URL`
- `CONNECT_SSO_API_URL`
- `CONNECT_SSO_REDIRECT_URI`
- `CONNECT_SSO_CLIENT_SECRET` (must match the central API's `BARKALMO_SSO_CLIENT_SECRET__CONNECT`)
- `CONNECT_SESSION_SECRET` (unique high-entropy key used to encrypt the Connect session cookie)

The central Ecosystem API also requires `BARKALMO_SSO_REDIRECTS__CONNECT` containing the exact callback and `BARKALMO_SSO_CLIENT_SECRET__CONNECT`. Secrets must never be committed to Git or exposed as `NEXT_PUBLIC_` values.

## Identity and authorization boundary
The stable central account ID is stored as `central_subject` in Connect's dedicated schema. Email and display name are profile attributes, not identity keys. Existing product roles do not automatically grant Connect moderator or administrator permissions. Connect roles and resource authorization remain product-owned.

The Connect database is a separate `connect` schema in the Shop with mose Supabase project. It does not read or modify Shop profiles or Auth users. It also does not change the Account Centre's Auth configuration or account records.

## Current limitations
The SSO route and encrypted session are implemented, but the production login is only ready after the central API and Connect services have completed their deployments and their configured secrets have been loaded. Database repositories, profile provisioning, media storage, and Bouncer scanning still need their server-side runtime credentials and adapters before social actions persist or media can publish. The local feed remains a clearly labelled preview until those adapters are connected.
