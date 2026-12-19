# Barkalmo Connect mobile shell

Expo-managed Android/iOS application shell.

## Android build profiles

- `preview`: produces an installable APK for controlled device testing.
- `production`: produces an Android App Bundle (AAB) for a future Google Play release.

Both profiles use EAS remote credentials. The first authorized EAS build can create and retain the Android signing keystore remotely; never commit a keystore or signing password to this repository.

## One-time release setup

1. Create/link the app to the Barkalmo-owned Expo account with `eas init` from this directory.
2. Copy the resulting EAS project UUID.
3. Add GitHub Actions repository secrets:
   - `EXPO_TOKEN`: access token from the Barkalmo-owned Expo account.
   - `EAS_PROJECT_ID`: the exact project UUID returned by EAS.
4. Run **Build Barkalmo Connect Android** from GitHub Actions and select `preview` for a signed APK.
5. Verify the APK signature and install/update behavior on a test Android device before public release.

The workflow is manual-only. It does not submit to Google Play, incur an intentional paid build configuration, alter Render, or expose signing material. EAS account quotas and any potential charges must be checked by the owner before running builds.

## Not yet enabled

- Native Central Account sign-in and verified deep-link callback.
- Authenticated API token exchange and secure device token storage.
- Push notifications, native media capture/upload, background tasks and calling.
- Google Play / App Store signing declarations, privacy declarations and release submission.

Do not enable mobile sign-in until the central SSO broker deployment is live and the native redirect URI is registered and tested.
