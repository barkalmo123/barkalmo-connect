# Barkalmo Connect mobile shell

Expo-managed Android/iOS application shell.

## Android build profiles

- `preview`: produces an installable APK for controlled device testing.
- `production`: produces an Android App Bundle (AAB) for a future Google Play release.

Both profiles use EAS remote credentials. The first authorized EAS build can create and retain the Android signing keystore remotely; never commit a keystore or signing password to this repository.

## One-time release setup

1. Link the app to the Barkalmo-owned Expo account with `eas init` from this directory.
2. Copy the exact EAS project UUID.
3. Add GitHub Actions repository secrets:
   - `EXPO_TOKEN`: access token from the Barkalmo-owned Expo account.
   - `EAS_PROJECT_ID`: the exact project UUID returned by EAS.
4. Check the Expo account's build quota and any possible charges before running a build.
5. Run **Build Barkalmo Connect Android** from GitHub Actions and select `preview` for a signed APK.
6. Verify the APK signature, install and update behavior on a test Android device before public release.

The workflow is manual-only. It does not submit to Google Play, change Render, or expose signing material. No paid plan or build has been authorized.

## Barkalmo Central Account

The mobile shell must use the existing Barkalmo Account Centre, not a separate password or registration system.

- Account Centre: `https://barkalmo-ecosystem-preview.onrender.com/account.html`
- Central SSO API: `https://barkalmo-ecosystem-api.onrender.com`
- Product ID: `connect`
- Existing web callback: `https://barkalmo-connect.onrender.com/api/auth/barkalmo/callback`

The central API's Connect product registration and callback configuration are prepared, but the central API deployment is currently blocked by exhausted Render pipeline minutes. Do not enable native or web SSO until the central broker deployment is live and verified.

The existing web callback is not a native deep-link callback. Native app sign-in requires an explicit, exact callback registration and a tested secure handoff to the app. Do not assume that the web callback automatically authenticates the native app.

## Not yet enabled

- Native Central Account sign-in and verified app deep-link callback.
- Authenticated API token exchange and secure device token storage.
- Push notifications, native media capture/upload, background tasks and calling.
- Google Play / App Store signing declarations, privacy declarations and release submission.

Keep the app's web handoff available while native authentication is being completed. The exact public-client, deep-link, PKCE and secure handoff requirements are specified in [Native Account Authentication](../../docs/NATIVE_ACCOUNT_AUTH.md). The dependent CI workflow validates this feature branch against the device-installer branch before either change is considered for the main branch.
