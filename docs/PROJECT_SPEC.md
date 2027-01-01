# Actions project specification

This is the authoritative specification for the current app. Use the live source and tests to check how an agreed behavior is implemented. Use the UI and release guides below for details within their scope. Historical documents remain available in Git history.

## Product and implementation

- Actions is an Android-first, local-first habit and wellness tracker. The active app is Expo SDK 58 with React Native, TypeScript, Expo Router, and SQLite in `actions-mobile/`. Routes are in `actions-mobile/app/`. Shared UI lives in `src/ui/`, pure product logic in `src/core/`, and persistence in `src/db/`.
- Today supports actions, routines, and completion history. Vitality has Train, Fuel, and Records for workout plans and sessions, food and nutrition, water, and sleep. Goals, learning and progress views use local activity. The Vitality dock has a Today control, Train, Fuel, Records, and Quick Log.
- The retired Vite/Capacitor app, IndexedDB architecture, Ved, Jarvis, and Audits are archival. Product planning for future features requires a current decision.
- Save changes before confirming success. Preserve historical data and attribution during edits and migrations. Use the operating system’s reduced-motion setting. Follow the existing mobile components and [UX rules](UX_RULES.md).
- Keep the current morphing Vitality dock. Use the operating system setting for reduced motion. Active tabs and overflow triggers use the existing icon treatment without an extra orange dot.

## Data and integrations

- Activity, metrics, and settings live on-device. The optional food lookup sends the submitted text directly to Open Food Facts. Recaps, exports, and diagnostics use the system share sheet when requested.
- Restore starts with a complete, validated backup. The app writes a separate private recovery file before replacing rows in a SQLite transaction. Settings can preview a file, a pasted backup, or a saved snapshot. Exported JSON is readable by anyone who has a copy. Workout drafts are replaced with the restored data or cleared after erasure.
- Local habit reminders respect schedules, quiet hours, rest days, and completed check-ins. Actions schedules dated reminders ahead for up to seven days with a configurable daily limit of three by default. Reopening the app replenishes the schedule. After three elapsed reminders without a recorded response, that habit pauses until resumed in Settings. Android does not guarantee that a scheduled reminder was delivered.
- Local funnel events use atomic SQLite writes by date and retain existing history. Daily app-open events are counted once per day. Older history that was already truncated cannot be recovered through the event log.

## Verification and releases

- Run `npm ci --legacy-peer-deps`, `npm run lint`, `npm run typecheck`, and `npm test` from `actions-mobile/` with Node.js 22 or newer. Native behavior and updates require a release-candidate device check.
- Android updates currently ship through Obtainium using signed APKs from GitHub Releases. Build candidates and publish a tested artifact in separate workflows. [Android releases](ANDROID_RELEASE.md) covers the current workflow. [Releasing Actions](RELEASING.md) covers device verification and preparation for a future store release. The old roadmap is historical.
