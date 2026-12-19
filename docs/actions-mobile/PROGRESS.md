# Migration Progress

## Design system v1 — 2026-12-20

The Expo UI follows [Actions Design System.html](../../design-system/Actions%20Design%20System.html) as its visual source of truth. Shared typography, input, color, radius, spacing, and motion tokens are in `actions-mobile/src/theme` and `actions-mobile/src/ui`. Expo is the sole active app; the root web app and Capacitor wrapper are retired. There is no legacy user data to import.

## Current product scope — 2026-12-20

- Expo is the product source in `actions-mobile/`. The old web/Capacitor implementation is being removed.
- Food & Fitness is active work; remaining scope is listed in `docs/ROADMAP_POLISH.md` section 6.2.
- Full Ved and Audits are deferred for planning, not parity requirements. Their future scope is documented in `docs/ROADMAP_POLISH.md` section 11. Existing Expo placeholders stay hidden from navigation.
- Physical Android testing remains pending and is owned by the user.

## Prototype ZIP spec status

The ZIP's phases require an Android device check before they are complete. None are device-verified yet; the older phase checkmarks below record earlier implementation steps, not full prototype parity.

- [ ] Phase 0: colors, fonts, icons, and reduced motion exist; directional screen transitions, staggered content, and animated progress now follow the prototype motion language. Remaining motion recipes and Android device verification are open.
- [ ] Phase 1: floating navigation with sliding selection, Body Train/Fuel/Records in the nav, a persistent nav on every screen, and the full More menu exist; Android device verification remains.
- [ ] Phase 2: core scoring and SQLite repositories exist; indexed range queries, centralized activity writes, and the Ved memory migration remain.
- [ ] Phase 3: local quick-log parsing and confirmation, attributed notes, workouts, sleep, and tiny habit completion exist; the Habits screen, full dashboard, and unified write path remain.
- [ ] Phase 4: progress credits, calibration, gated scores, radar, and separate goal/learning screens exist; attribute details and combined Chapters remain.
- [x] Phase 5: Body logging, editable strength/bodyweight/cardio sessions, derived personal records, and optional nutrition targets are implemented; physical-device verification remains.
- [x] Phase 6: five-attribute Progress details and calm calibration copy, weekly/monthly Recaps with sharing and history, You profile and evidence-log controls are implemented; Android verification remains. Growth Model v2 is explicitly deferred.
- [ ] Phase 7: basic reminders and JSON export exist; per-habit times, configurable quiet hours, scheduled resync, snapshots/restore, and memory settings remain.
- [ ] Phase 8: Ved provides local summaries only; conversation, proposals, undoable actions, and an AI connection remain.

Capacitor features additionally deferred from Expo include Audits and the full Ved provider, history, memory, and proposal workflows. User-data import is explicitly outside the ZIP's scope.

## Expo work tracking — originally full parity (2026-12-12), superseded 2026-12-20

The previous full-web-parity goal is superseded by the Expo-only product decision above. Food & Fitness, device validation, and other accepted launch work remain; Ved and Audits are explicitly deferred.

- [ ] P10.1 Audit active web workflows against current Expo implementation and define acceptance coverage. Partial inventory confirms Audits, full Ved, and several secondary workflows still need parity; this audit is not complete.
- [ ] P10.2 Port Audits, including native persistence, finding lifecycle, evidence, and AI generation/setup. In progress: native audit persistence/screen, evidence-bounded generation, finding ignore/restore, and secure provider-key setup are implemented; legacy parity, provider integration, and Android device verification remain.
- [ ] P10.3 Port Ved configuration, conversation/history, context, proposals/approval/undo, and memory/privacy.
- [ ] P10.4 Complete Body/Food & Fitness and remaining active web workflows. The web Body tracker workflows are now ported: date-based food logs with six nutrient totals, optional targets, recent-food repeat/remove, weekly workout plans, editable strength/bodyweight/cardio sessions, benchmark attempts, and personal-best tracking. Expo You, activity-log controls, and weekly/monthly recaps are implemented; broader workflow parity remains.
- [ ] P10.5 Complete reminders, settings, and safe backup/restore parity.
- [ ] P10.6 Finish regression, accessibility, Android-device, and release verification.

## Phase 0 - Foundation

- [x] P0.1 Create the official Expo TypeScript project
- [ ] P0.2 Add expo-dev-client and development build configuration
- [x] P0.3 Set application ID `com.actionstracker.app`
- [x] P0.4 Add strict TypeScript, linting, formatting, core boundary, and Vitest
- [x] P0.5 Create migration documents

## Phase 1 - Pure logic

- [x] P1.1 Inventory launch candidates
- [x] P1.2 Scan web-only dependencies
- [x] P1.3 Port launch-safe logic
- [x] P1.4 Port tests and run them

## Phase 2 - SQLite

- [x] P2.1 Trace launch stores
- [x] P2.2 Schema and repository interface
- [x] P2.3 Contract tests
- [x] P2.4 On-device debug screen

## Phase 3 - Shell

- [x] P3.1 Theme tokens
- [x] P3.2 Safe area and status bar
- [x] P3.2a Bundle Geist fonts
- [x] P3.3 Config-driven tabs and pushed screens
- [x] P3.4 Shared UI components
- [x] P3.3b Toggleable haptics wrapper

## Phase 4 - Onboarding and Today

- [x] P4.1 Onboarding
- [x] P4.2 Today and swipe completion
- [x] P4.3 Add habit sheet
- [x] P4.4 Overflow actions and reading row
- [x] P4.5 Six screen states

## Phase 5 - Goals and Learn

- [x] P5.1 Goals
- [x] P5.2 Learn
- [x] P5.3 Shared FlashList UI

## Phase 6 - Stats

- [x] P6.1 Incremental snapshots
- [x] P6.2 Day-one state
- [x] P6.3 Activity grid, five-attribute details, evidence mix, and weekly movement
- [x] P6.4 Calm calibration copy and explainer; legacy 0–99 scores are not displayed
- [x] P6.5 Weekly/monthly Recaps, share actions, and past-month selection
- [x] P6.6 You identity line, evidence log view/edit/delete, privacy/about/licences/help/feedback

## Phase 7 - Settings and reminders

- [x] P7.1 Settings screen
- [x] P7.2 Native reminders
- [x] P7.3 JSON export

## Phase 8 - Polish

- [x] P8.1 Completion moment
- [x] P8.2 Level-up ceremony
- [x] P8.3 Monthly check-in excluded from launch scope
- [x] P8.4 Full UX pass
- [x] P8.5 Small package cleanup

## Phase 9 - Android release

- [ ] P9.1 Production EAS build
- [ ] P9.2 Play Console setup
- [ ] P9.3 Tester invite

## Physical and external verification pending

- [ ] P0.2 Create and install an actual Expo development build
- [ ] P2.4 Confirm repository PASS results on a physical Android device
- [ ] P4.1-P4.5 Re-run onboarding through force-close/reopen on a physical device
- [ ] P6.3-P6.4 Verify scrolling and calibration behavior on a low-end Android device
- [ ] P7.2 Verify notification firing after app close and notification Done/Snooze actions
- [ ] P8.4 Test reduce-motion, large text, dark contrast, and safe areas on a physical device
