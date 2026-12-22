# Barkalmo Connect native-device acceptance

This checklist is the release gate for Android, iOS, tablet and desktop acceptance. It is not marked passed by browser CI: each target requires a real device/browser run against a deployed HTTPS build.

## Automated release checks
- [ ] Lint, TypeScript and production build pass.
- [ ] PWA manifest resolves and service worker activates/updates.
- [ ] No private API response, account page, message, export or signed media URL is cached.
- [ ] Push payloads render only after permission; notification links remain same-origin.
- [ ] Responsive navigation, settings, feed, composer, messages, live room and data export have keyboard/focus checks.
- [ ] Reduced-motion preference and screen-reader labels are checked.

## Android (Chrome / installed PWA)
- [ ] Install from HTTPS and verify standalone launch, icon and theme.
- [ ] Sign in, refresh, background/restore and sign out.
- [ ] Test feed, upload, camera/microphone permissions, peer video/audio, screen rotation and network changes.
- [ ] Subscribe to push, receive a test notification, open the correct in-app destination and revoke the device.
- [ ] Verify download of JSON and CSV exports and expiry handling.

## iOS / iPadOS (Safari / Home Screen)
- [ ] Verify supported OS version and Home Screen installation behavior.
- [ ] Verify push permission and delivery on supported iOS/iPadOS versions.
- [ ] Verify camera/microphone permission, foreground call behavior, interruption recovery and orientation.
- [ ] Verify safe-area insets, keyboard resizing, navigation and file downloads.

## Desktop and tablet
- [ ] Chrome, Edge, Firefox and Safari responsive layouts.
- [ ] Multi-party WebRTC, camera/microphone switching, mute, reconnect and TURN relay.
- [ ] Screen reader, keyboard-only and zoom to 200%.
- [ ] Network throttling, offline fallback and service-worker update behavior.

## Release blockers
- Configure a production TURN service and short-lived credentials (CONNECT_TURN_URLS, CONNECT_TURN_SHARED_SECRET).
- Configure VAPID public key, CONNECT_DEVICE_DATA_KEY, and an authenticated push gateway.
- Complete physical-device runs above and attach browser/device versions, test date and results to the release.
