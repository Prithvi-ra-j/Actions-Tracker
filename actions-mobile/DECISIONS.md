# Migration Decisions

## Prototype ZIP - Initial integration

- Quick log uses an on-device parser and requires confirmation; workout and sleep facts are written atomically with the entry. Linked workout logs, sessions, and facts count once in growth.
- Android device verification remains required before marking the ZIP phases complete. The archive's sample restore and reminder code is not applied verbatim because restore is destructive and its reminder cancellation would affect unrelated notifications.

## Full web-app parity - approved 2026-12-12

- The user authorized migrating the previously deferred Audits, full Ved workflows, and Food & Fitness, plus the remaining active web-app capabilities. Track the work as Phase 10 in `MIGRATION_ROADMAP.md`.
- Keep existing Expo user data intact. Do not silently import or replace data from the legacy IndexedDB app: its earlier migration decision explicitly excluded import, and a safe import needs its own schema mapping and conflict policy.
- Full parity is not complete until migrated workflows are tested and Android-specific behavior is device-verified; external AI credentials/build/store access cannot be represented as completed by local code changes.

## P0.1 - Toolchain

| Package | Installed version | Source |
|---|---:|---|
| expo | 58.1.1 | create-expo-app blank-typescript template, pinned by the official template |
| react | 19.3.0 | official template |
| react-native | 0.88.1 | official template |
| typescript | 6.0.3 | official template |
| expo-status-bar | 58.0.5 | official template |
| expo-router | 58.0.34 | Expo SDK-compatible install |
| expo-sqlite | 58.0.18 | Expo SDK-compatible install |
| expo-notifications | 58.1.11 | Expo SDK-compatible install |
| expo-haptics | 58.0.8 | Expo SDK-compatible install |
| react-native-reanimated | 4.7.1 | official Expo SDK compatibility |
| react-native-gesture-handler | 3.3.0 | official Expo SDK compatibility |
| @shopify/flash-list | 2.3.3 | verified installed package |
| @gorhom/bottom-sheet | 5.2.14 | installed for native sheets |
| phosphor-react-native | 3.0.6 | verified React Native package name |
| @expo-google-fonts/geist | 0.4.2 | verified package; bundled fonts loaded through expo-font |

Physical verification is intentionally not marked complete without an actual Android device run. EAS/cloud account and Play account setup are external and not part of the implementation scope.

Application ID: `com.actionstracker.app` is preserved from the old Android app. This should remain final unless explicitly changed before a Play upload.

OLD_REPO: `C:\Users\chava\Desktop\Actions-Tracker-main`

## P0.2 - Development build

The development build is required for native modules. EAS cloud builds are the preferred Windows workflow.

## P0.5 - Repository boundary

- `src/core` and `src/data` are framework-free.
- Screens may call hooks and repositories only.
- `src/native` is the only place that imports Expo native modules.
- SQLite access is restricted to `src/db`.

## P1.1/P2.1 - Store scope

Launch stores:
`settings`, `appMeta`, `axis_config`, `habits`, `habitOccurrences`, `logs`, `goals`, `milestones`, `learnings`, `evidence`, `facts`, `statSnapshots`, `lifeObjects`, `relations`, `books`, `gymSessions`.

Deferred:
`jarvisConversations`, `proposalExecutions`, `memories`, `audits`, `insights`, `decisions`, `experiments`, `creativeWorks`, `observations`, `selfModel`, `telemetry`.
