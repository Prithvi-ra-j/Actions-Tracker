# Releasing Actions

[Project specification](PROJECT_SPEC.md) describes the current Expo app.

## Current release through Obtainium

Build and promote the signed APK using the workflows in [Android releases](ANDROID_RELEASE.md). The Android APK and AAB workflows run from `actions-mobile/`. The app’s EAS configuration also lives there for development builds.

- Run lint, type checking, and tests from `actions-mobile/`.
- On a physical device, install the candidate over the previous signed APK. Check that existing records survive and that Obtainium can install the update.
- Check the launcher icon, manual and online food entry, habit reminders, quiet hours, and behavior when notification permission is denied.
- Export a backup, restore it through the file picker, and verify that the pre-restore copy is available. Test that an invalid file leaves current data intact.
- On a low-end Android device, use a populated multi-year profile to measure time to interactive Today, time to save a check-in, and long Records list scrolling. Record the device, build, fixture size, and measured results. Compare against the [UX targets](UX_RULES.md).
- Verify reminders across app restart, midnight, denied permission, rest day, and a completed action. Leave yesterday’s widget on the launcher until its next refresh and verify it clears the old plan.
- Run the create, complete, undo, recover, and restore flows with TalkBack, large system text, and reduced motion. Confirm start, finish, and discard for an active workout, then erase data with a draft open and restart the app.
- Test a restore with low available storage. Verify the current data survives a failed restore and that an exported copy previews successfully on a second installation. Keep user backups and diagnostic files out of public issues.
- For wider beta distribution, record which testers or test track received the candidate and how they can share sanitized failure codes. Keep a higher-version replacement build path ready.

## Future store publication

1. Review the [privacy policy](privacy/index.html) and verify the support contact. Publish it at a stable public HTTPS URL that opens without signing in. To host it with GitHub Pages, enable GitHub Actions as the Pages source and run **Publish Actions privacy policy** on main. The workflow publishes only the policy and uses the repository's Pages site. Use an existing approved host if the Pages site is already in use.
2. Set the Actions repository variable `PRIVACY_POLICY_URL` to the live page. The Android workflows put it in the release build's Settings. For an iOS build, set `expo.extra.privacyPolicyUrl` in `actions-mobile/app.json`. Open the link from a release build and enter the same URL in both store consoles.
3. In Play Console, complete **Health apps** for the shipped features, including **Activity and Fitness**, **Nutrition and Weight Management**, and **Sleep Management** as applicable to the release. Review the actual release permissions and verify that Health Connect access is absent. Complete **Data safety** and review the optional food lookup separately from on-device records.
4. In App Store Connect, complete **App Privacy** for the release binary and its SDKs. Review the optional lookup against Apple's definition of collection, which considers retention beyond the real-time request. Review the app's privacy manifests and add the required listing metadata.

| Data flow to check | Release behavior |
| --- | --- |
| Workouts, nutrition, wellness, sleep, habits, notes, local analytics | Local SQLite and app-private snapshots. No developer sync or analytics upload. |
| Optional food lookup | Submitted food text plus normal connection metadata goes directly to Open Food Facts by HTTPS for app functionality. Verify how the service retains queries and IP addresses before classifying data collection, sharing, or ephemeral processing. Do not assume a retention exception. |
| Recaps, diagnostics, and backup exports | User chooses a share destination. Review the applicable store exceptions for user-initiated sharing against the actual release. |
| Notifications | Device permission enables local reminders. Verify final runtime permissions and that no remote push registration runs. |

[Google Play health declaration](https://support.google.com/googleplay/android-developer/answer/14738291) · [Google Play Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) · [Apple App Privacy details](https://developer.apple.com/app-store/app-privacy-details/) · [Apple review guidelines](https://developer.apple.com/app-store/review/guidelines/)

Before a store submission, verify the privacy link in Settings on a device. For Play, use an internal track to test upgrading from the last Obtainium APK with records intact. [Android releases](ANDROID_RELEASE.md) covers signing and channel compatibility.
