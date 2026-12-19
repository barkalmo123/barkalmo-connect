# Barkalmo Connect — device-aware installers and updates

The root page detects Windows, macOS, Linux, ChromeOS, Android and iOS and offers two choices: continue on web or install/download the matching app. Detection is a convenience only, never an identity/security signal.

After a successful CI run on main, a separate workflow builds Windows NSIS, macOS DMG and Linux AppImage packages and publishes one versioned GitHub Release. Stable latest-release asset URLs keep the download page current. The Electron desktop shell checks for updates at launch and every four hours, downloads updates automatically and installs them when the app quits.

The web app registers a service worker that checks for updated code and activates the fresh worker; API responses are not cached. Supported browsers show their PWA install prompt. iOS uses Safari Add to Home Screen.

Android's Expo shell is not yet a signed public APK, so Android receives the installable web app option until a signed native package and update channel are configured. iOS App Store/TestFlight signing is also not configured. Do not publish debug or unsigned Android builds. Windows/macOS installers need code-signing certificates to remove OS warnings; macOS auto-update requires signing/notarization. Paid developer accounts, certificates and store submissions require separate owner approval.

If any platform build fails, the combined desktop release does not publish. /api/downloads returns stable URLs for Windows/macOS/Linux and reports native Android/iOS packages unavailable until signed pipelines are ready.
