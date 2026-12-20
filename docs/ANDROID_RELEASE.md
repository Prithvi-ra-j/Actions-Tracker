# Android releases (Expo + Obtainium)

The active Android app is the Expo project in `actions-mobile/`. Actions Tracker is not currently published on Google Play.

## Update delivery

The GitHub Actions workflow `.github/workflows/expo-android.yml` builds and publishes a signed APK as a GitHub Release. Obtainium checks that release and installs APK updates; no laptop-hosted server is required. The in-app Expo OTA updater has been removed.

### One-time signing setup

Generate the release keystore on your Windows computer, outside the repository:

```powershell
$signingDirectory = Join-Path $env:USERPROFILE 'ActionsTrackerSigning'
New-Item -ItemType Directory -Force -Path $signingDirectory | Out-Null
$keystore = Join-Path $signingDirectory 'actions-tracker-release.p12'
keytool -genkeypair -v -keystore $keystore -storetype PKCS12 -alias actions-tracker -keyalg RSA -keysize 2048 -validity 10000
[Convert]::ToBase64String([IO.File]::ReadAllBytes($keystore)) | Set-Clipboard
```

In the GitHub repository, open **Settings → Secrets and variables → Actions** and add:

| Secret | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | Paste the clipboard value |
| `ANDROID_KEYSTORE_PASSWORD` | The password entered for `keytool` |
| `ANDROID_KEY_PASSWORD` | Use the same password for this PKCS12 keystore |
| `ANDROID_KEY_ALIAS` | `actions-tracker` |

Keep the `.p12` file private and backed up in a secure location. The same keystore and passwords must be used for every release; never commit them or upload them as artifacts.

From GitHub, run **Actions → Build and release Expo Android APK → Run workflow** on `main`. Each release uses the latest published release tag and increments its final numeric component (for example, `1.6.0.0` becomes `1.6.0.1`). A failed build that does not publish a release does not consume a release version. Android `versionCode` uses the monotonically increasing Actions run number, so it can have gaps after failed runs. The workflow signs the APK with the stable key, attaches `app-release.apk` to the versioned GitHub Release, and also uploads a 30-day build artifact.

In Obtainium, add `https://github.com/Prithvi-ra-j/Actions-Tracker` as a GitHub source and select the `app-release.apk` asset. Enable update notifications. After the initial setup, each new GitHub Release can be installed from Obtainium.

The previously installed test APK was signed with a disposable key and predates the new screens and updater. It cannot be upgraded in place with this release key. Back up any local data you need, uninstall that APK if Android rejects the update signature, then install the first stable release. The configured Android application ID remains `com.actionstracker.app`.
