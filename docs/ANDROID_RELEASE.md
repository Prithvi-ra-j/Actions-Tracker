# Android builds (Expo)

The active Android app is the Expo project in `actions-mobile/`. Actions Tracker is not currently published on Google Play.

## Device-test build

The GitHub Actions workflow `.github/workflows/expo-android.yml` builds a standalone APK for testing. It signs that APK with an ephemeral test key, so it is for device testing only and is not a production release.

You can also build locally from `actions-mobile/` with the Expo CLI or use an EAS internal-distribution build. Follow the Expo project's `eas.json` and current EAS documentation.

## First public release

Before a public release, complete Food & Fitness scope, physical-device acceptance, accessibility checks, privacy disclosures, and production EAS signing. Decide on the final Android application ID before publishing. The configured ID is currently `com.actionstracker.app`.

Never commit signing keys or credentials. Do not reuse the former Capacitor signing instructions; Expo's signing configuration is separate.
