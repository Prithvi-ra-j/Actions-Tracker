# Android releases

Actions currently distributes Android updates through **Obtainium**. The APK is built from `actions-mobile/` with application ID `com.actionstracker.app`.

## Publish an Obtainium update

1. Set the Actions repository variable `ANDROID_VERSION_FLOOR` to the highest previously distributed Android version code. Use the previous APK’s build receipt or run `aapt dump badging app-release.apk`. A first release with no earlier distributed builds can use zero.
2. Set a release name and a higher version code in `actions-mobile/app.json`. The code must be at most 2100000000. Use the same signing key as the APK already installed on your device. [Android versioning](https://developer.android.com/studio/publish/versioning)
3. Run **Build Android release candidate APK** on `main`. Download the `actions-android-release-candidate` artifact and verify its `app-release.apk` SHA-256 against `build-receipt.txt`.
4. Complete the [device checklist](RELEASING.md) with that signed file. Confirm an in-place upgrade from the last distributed APK with populated records. Record the candidate run ID, tested APK hash, device models, Android versions, and outcomes.
5. Run **Publish tested Android APK** on `main` with the candidate run ID and the SHA-256 you tested. It publishes the original artifact and its receipt. In Obtainium, select `app-release.apk` from the Actions Tracker repository. Verify the update and record the published code as the floor for the next release. [Actions Tracker on GitHub](https://github.com/Prithvi-ra-j/Actions-Tracker)

If an update is defective, stop directing new users to it and prepare an APK with a higher version code and the same signing identity. Before publishing the fix, upgrade a populated database from the defective build too. Keep both build receipts and avoid directing affected users to uninstall.

For the APK, configure the `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_PASSWORD`, and `ANDROID_KEY_ALIAS` Actions secrets using the existing distribution keystore. Use `apksigner verify --print-certs` on a trusted previously distributed APK and set `ANDROID_APP_SIGNING_CERT_SHA256` to its SHA-256 fingerprint.

## If you move to Google Play

- Compare the highest code already distributed through Obtainium with the highest code in Play Console, including test tracks. Use the larger value as `ANDROID_VERSION_FLOOR` for the next release. The APK and AAB workflows share the version in `actions-mobile/app.json`. When shipping the same release through both channels, build both from the same commit before advancing the floor.
- In Play Console, open **App integrity** and compare its app signing certificate to that existing APK. If enrolling and preserving upgrades from sideloaded builds, choose the option to provide the existing app signing key and follow Play Console's key import flow. If Play already uses a different signing identity, treat migration as blocked until the signing strategy is resolved. A verified export followed by an uninstall and import is a manual migration, with no in-place upgrade.
- Configure the AAB workflow with the registered Play upload key via `PLAY_UPLOAD_KEYSTORE_BASE64`, `PLAY_UPLOAD_KEYSTORE_PASSWORD`, `PLAY_UPLOAD_KEY_PASSWORD`, and `PLAY_UPLOAD_KEY_ALIAS`. Set `PLAY_UPLOAD_CERT_SHA256` to the upload certificate fingerprint from Play Console. Then run **Build Google Play Android Bundle (AAB)** to produce the artifact for manual Play upload. [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756)
- Use a Play internal track to install the delivered build over an older signed APK with populated records. For the reverse path, use a higher-code sideloaded APK and verify its install and data preservation. Test rotation and device-specific signing lineages separately if configured.

See [Releasing Actions](RELEASING.md) for the privacy URL, declarations, and remaining release checks.
