# Native Barkalmo Account authentication

## Current state

The mobile shell opens the Connect web application. It does not yet authenticate natively. The web product already has a server-mediated Account Centre authorization-code + PKCE flow, but its exchange uses a confidential web client secret. That secret must never be copied into an Android/iOS bundle.

The central broker currently accepts HTTPS callbacks and confidential clients. The mobile app's `barkalmoconnect://` scheme is configured in Expo, but it is not registered with the broker. Do not attempt native login by reusing the web callback or by placing a client secret in the app.

## Required native-client registration

Add a separate public OAuth client, `connect-mobile`, to the central SSO broker. It must be explicitly marked public and must not have a client secret. Keep the existing confidential `connect` client and web callback unchanged.

Proposed exact native callback:
- `barkalmoconnect://auth/callback`

The broker must allow this private-use URI scheme only for `connect-mobile`; all other products remain HTTPS-only. Require exact string equality against the registered callback. Never accept wildcard hosts, arbitrary schemes, or callback overrides.

## Native authorization protocol

1. Generate a cryptographically random PKCE verifier (43–128 URL-safe characters), S256 challenge and state inside the app.
2. Store the verifier and state in platform-protected storage with a short expiry. Do not log them.
3. Open the system browser to the Account Centre authorization page with `client_id=connect-mobile`, the exact registered callback, state, S256 challenge and `code_challenge_method=S256`.
4. The Account Centre authenticates the user using the existing central session and redirects to the exact app callback with a short-lived, single-use authorization code and state.
5. The app validates the callback scheme, host, path, state and code bounds. It immediately consumes and clears the pending transaction state.
6. The app exchanges the code over TLS at the central broker using `client_id=connect-mobile`, exact redirect URI and PKCE verifier. There is no embedded client secret. The broker atomically consumes the code and verifies the PKCE challenge.
7. The broker returns a short-lived, audience-restricted native access token or a one-time handoff ticket. Prefer a one-time ticket exchanged by Connect's server for a Connect session, so the app never receives a central refresh token.
8. Store only the minimum short-lived Connect credential using Android Keystore / iOS Keychain-backed secure storage. Never use AsyncStorage or URL query parameters for tokens.
9. Logout revokes the Connect session and clears secure storage. Account suspension, central revocation and expiry must invalidate app sessions.

## Broker requirements before enabling

- Separate public-client configuration for `connect-mobile`; no client secret.
- Exact native redirect allowlist and scheme-specific validation.
- Explicit `code_challenge_method=S256` validation on authorize.
- Authorization codes bound to client ID, callback, challenge and central subject; 90-second expiry and atomic one-time consumption.
- Rate limits, replay protection, bounded inputs, TLS, no-store responses and redacted logs.
- Native handoff must not return a central Supabase access/refresh token to the app.
- Central API deployment and real-device acceptance tests must pass before enabling the button.

## Release gate

Native sign-in remains disabled until the central API supports the public native client, the callback is registered, the broker is deployed, secure handoff is implemented, and Android/iOS device tests pass. The web sign-in remains available meanwhile. This milestone does not create a second password database or modify Shop Auth.
