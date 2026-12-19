# Barkalmo Connect mobile shell

This is the first Expo-managed Android/iOS application shell for Barkalmo Connect.

## Included
- Expo app identity and deep-link scheme: \`barkalmoconnect://\`.
- Android package: \`co.ke.barkalmo.connect\`.
- iOS bundle identifier: \`co.ke.barkalmo.connect\`.
- Native dark-theme launch shell with a link to the web application.
- Separate mobile package so the Next.js web build remains unaffected.

## Run locally
From this directory:

\`\`\`bash
npm install
npx expo start
\`\`\`

Use Expo Go for the first UI preview, or build native development clients when native modules are introduced.

## Not yet enabled
- Native Central Account sign-in and verified deep-link callback.
- Authenticated API token exchange and secure device token storage.
- Push notifications, native media capture/upload, background tasks and calling.
- App Store / Play Store signing, screenshots, privacy declarations and release submission.

The central product SSO broker registration exists, but the central Ecosystem API deployment is blocked by its current Render build-minute limit. Do not enable mobile sign-in until that deployment is live and the native redirect URI is registered and tested. No paid build or store submission is authorized by this scaffold.
