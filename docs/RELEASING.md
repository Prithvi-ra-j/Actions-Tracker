# Releasing Actions Tracker (Expo)

The active app is `actions-mobile/`, built with Expo. The former root Vite web app and Capacitor Android project are retired. There is no Google Play listing yet.

## Personal Android releases

See [ANDROID_RELEASE.md](./ANDROID_RELEASE.md) for the Obtainium release flow and one-time signing setup. The `Build and release Expo Android APK` workflow is manual, runs on GitHub-hosted Ubuntu, and publishes a signed APK to GitHub Releases. Obtainium installs updates from those releases; the laptop OTA server is no longer used.

Before the first run, create a single long-lived Android signing keystore and save it outside the repository. Add its base64 contents and signing metadata to repository Actions secrets. Reuse that same keystore for every subsequent APK; changing it prevents in-place Android updates.

The existing installed test APK uses an ephemeral signing key, so the first stable release may require uninstalling it. Export local data first if it matters. Continue to run `npm run lint`, `npm run typecheck`, and `npm test` from `actions-mobile/`, and complete device checks before distributing a release.
