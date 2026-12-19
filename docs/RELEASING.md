# Releasing Actions Tracker (Expo)

The active app is `actions-mobile/`, built with Expo. The former root Vite web app and Capacitor Android project are retired. There is no Google Play listing yet.

## Before a public release

- Complete the agreed Food & Fitness scope.
- Run lint, typecheck, and tests from `actions-mobile/`.
- Complete the physical Android device checks recorded in `docs/actions-mobile/PROGRESS.md`.
- Review privacy disclosures, app identity, EAS production signing, and store requirements.
- Keep secrets and signing credentials out of the repository.

The existing `.github/workflows/expo-android.yml` creates a test APK signed with a temporary key. It is not a production release workflow.
