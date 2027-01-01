# Versioning Actions

The shipped Android release name and `versionCode` are committed in `actions-mobile/app.json`. APK and AAB builds of the same release use the same commit and code. Any later release must have a higher code than every previously distributed Android build. The shared `ANDROID_VERSION_FLOOR` repository variable records that lower bound.

See [Android releases](ANDROID_RELEASE.md) for allocation, signatures, and cross-channel testing.
