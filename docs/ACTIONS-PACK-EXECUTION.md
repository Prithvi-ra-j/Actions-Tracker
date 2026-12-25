# Actions Tracker product and engineering pack

## Baseline

The checkout started at `9426275f45c389f5597634ee0673528d01929b86`, the commit pinned in the pack. The supplied ZIP was the only untracked file. Windows used Node 22.14.0 and npm 10.9.2 (via `npm.cmd`). The checked-in mobile lockfile and the installed dependency tree were available. `npm ls --depth=0` passed. A clean dependency reinstall was not performed.

Before product changes, `npm test` passed 89 tests in 21 files. Vitest required access outside the Windows filesystem sandbox to load its configuration. A synthetic SQLite run reproduced the original startup SQL resetting `user_version` from 2 to 1. All 16 v1 tables were created, the synthetic goal survived, and `integrity_check` returned `ok`.

## Implementation decisions

| Area | Decision |
|---|---|
| Data migration | Keep original document IDs, tables, and historical records. Add planning tables for dimensions, routines, and observations. Save a local v1 recovery copy before advancing the version. Reject future schema versions. |
| Links | Store goal-to-action and goal-to-workout links in the existing relations store with stable identities. A link references a source record directly, so another goal can reference the same record. |
| Restore | Use the same versioned format for export and local backups. A restore always uses an explicit preview and atomic replacement. The app no longer merges missing records from an older snapshot or automatically revives an empty database. |
| Scheduling | A one-off action uses a local calendar date. A recurring edit applies from the next local day. Earlier revisions remain available for known dates. Legacy automatically assigned misses count as unrecorded in the new review. A reschedule onto an already pending occurrence uses the destination occurrence. |
| Routines | Routine membership organizes Today. The first active routine containing an action owns its one visible grouped row. Pausing a routine pauses its grouping. Child actions have their own schedules, completion and history. |
| Outcomes | The outcome editor captures desired outcomes and dated self-reports, with an optional numeric baseline, target, and unit. Same-unit observations can show change from baseline. The seven-day review counts plan opportunities separately. Existing calendar and area history are accessible in Progress. |
| Navigation and design | Keep the existing Expo Router URLs and a stable Today, Progress, Goals, Vitality, and More dock. Train, Fuel, and Records are selected inside Vitality. New forms use the existing dark palette, shared type, shape, spacing and press feedback. |

## Verification and release gates

- `npm run lint`, `npm run typecheck`, `npm test`, and `npm run test:core` are the local checks. See the run receipt below for observed results.
- Host SQLite verification covers fresh install, populated v1 migration, restart, simulated interruption and retry, unknown version rejection, and integrity. The restore fixture checks prevalidation, v1/current snapshot restore, and rollback when an insert fails after replacement started.
- Metro built an Android JavaScript bundle. This is a local bundle check. ADB reported no connected Android device, so there is no verified signed APK, on-device upgrade, force-stop, notification, TalkBack, large-text, offline, or performance result.
- Product follow-up includes range and repeated-event targets, observation corrections, action-level custom dimensions, independently scheduled routines and optional step rules, schedule exceptions through timezone changes, item-level reschedule undo, and notification backoff. Release QA also needs a larger populated upgrade fixture, native storage fault and performance trials, and review of permissions and actual OS backup behavior.
- Expanded features, recruitment, market validation, and publication remain outside this implementation under the pack's release and approval gates.

## Local run receipt

| Command or check | Observed result |
|---|---|
| `npm.cmd run lint` | Passed. |
| `npm.cmd run typecheck` | Passed. |
| `npm.cmd test` | 98 passed in 23 files, including 3 host SQLite migration and restore tests. |
| `npm.cmd run test:core` | 51 passed in 12 files. |
| `node node_modules/expo/bin/cli export --platform android --output-dir dist/pack-verification --max-workers 2` | Passed. Hermes bundle SHA-256 `e45f0b7fa4e81af297511facdab70ca856cd43c9dd2afccd90abb6d0a9cbbf02`. |
| `git diff --check` | Passed. |
| `adb devices -l` | No connected devices. |
| Synthetic plan summary on desktop Node | Ten correct runs each. Median 3.02 ms for 1,000 opportunities and 15.67 ms for 10,000. This measures only the pure summary function. |
| Dark form and card colors | WCAG luminance checks measured 15.11:1 for primary text on surface, 5.11:1 for muted text on surface, 5.44:1 for muted text on background, and 14.94:1 for ink on cream. |
