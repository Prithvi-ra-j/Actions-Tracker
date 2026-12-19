# MIGRATION_ROADMAP.md — Actions: Capacitor web app → Expo (React Native)

> **Status (2026-12-20):** This document is retained as historical migration context. Expo in `actions-mobile/` is now the sole active app; the root web app and Capacitor wrapper are retired. No legacy data import is needed. Food & Fitness remains active work; full Ved and Audits are deferred and documented in `docs/ROADMAP_POLISH.md` section 11.

You are an AI coding agent. Follow this document **phase by phase, in order**. Read `UX_RULES.md` first; it governs every screen you build.

---

## 0. Agent rules (non-negotiable)

1. **Never invent.** If a file, function, store, prop, or library API is not found or you are unsure, **STOP and ask the user.** Do not guess names or signatures.
2. **One phase at a time.** Do not start phase N+1 until every "Done when" item of phase N passes and the user has been told the result.
3. **Verify before using any library.** Read its current official docs. Do not rely on memory for APIs or versions. At Phase 0, record the exact installed versions in `DECISIONS.md`.
4. **The old repo is read-only reference.** Never modify it. Call its path `OLD_REPO` (ask the user for the path if unknown).
5. **Keep two living files** in the new repo and update them after every step: `PROGRESS.md` (checklist of steps with status) and `DECISIONS.md` (every non-obvious choice and why).
6. **Small commits.** One commit per step, message = step id (e.g. `P2.3 sqlite repositories`).
7. **No new libraries** beyond those named here without asking the user.
8. **Do not change** design tokens, copy voice, or the six growth areas without asking.
9. Each phase ends with a short report: what was done, what passed, what is still open.

---

## 1. Context (facts from the old repo)

- Old app: "Actions Tracker" v1.5.0, React 18 + Vite 5 + **IndexedDB** + **Capacitor 6**, plain JS/JSX, Android only (`com.actionstracker.app`), Node 22+.
- Old production deps: Capacitor core/android/app/filesystem/haptics/local-notifications/status-bar, `capacitor-secure-storage-plugin`, `@phosphor-icons/react`, `@supabase/supabase-js`, `geist`, `zod`, React.
- Old database: `actions-tracker`, version 12, **32 object stores, 31 non-unique secondary indexes** (declared in `src/database/db.js`). A store existing does not mean an active feature.
- No custom native Android code (`MainActivity.java` is an empty `BridgeActivity` subclass). Native behavior comes only from the plugins above.
- Old navigation is React state (no router). Old tabs: Today, Stats, Learn, Goals, Audits. Settings opened from the header gear. Ved (AI chat) is a separate mode.
- The developer works on **Windows**. Use cross-platform commands; use EAS cloud builds for native builds.

---

## 2. Scope

### Launch (build now)
Onboarding, Today, Goals, Learn, Stats, Settings (preferences, reminders, appearance, diagnostics, version), completion feedback toast with undo, level-up ceremony (polish phase), local notifications for habit reminders.

### Later (do NOT build now; keep the code structure ready for them)
- **Ved** (AI chat, proposals) and **Audits**
- In-app Food & Fitness: keep navigation config-driven rather than hardcoding tab counts.
- Free/pro entitlements, iOS, Supabase integration

### Explicitly out
- **No data import.** There is no user data to migrate. Start with a fresh database and schema version 1. Do not port the old 12 schema versions or `migration.js`.
- Do not port `src/integrations/supabase`, `src/scripts/dummyDataGenerator.js`, or `src/components/dev/` without asking.

---

## 3. Target architecture

Single Expo repo (no monorepo tooling), name `actions-mobile`:

```
actions-mobile/
├── app/ or src/screens/      # screens + navigation (UI only)
├── src/
│   ├── ui/                   # design system: Button, Chip, Sheet, Toast, Skeleton, EmptyState, Pressable...
│   ├── theme/                # colors.ts, motion.ts, radii.ts (from UX_RULES.md)
│   ├── core/                 # PURE logic ported from OLD_REPO (NO react, NO react-native, NO expo imports)
│   ├── data/                 # static data (habit templates, starter pack, quotes)
│   ├── db/                   # expo-sqlite + repositories (only place that touches the database)
│   └── native/               # thin wrappers: haptics, notifications, secure storage
├── PROGRESS.md  DECISIONS.md  UX_RULES.md  MIGRATION_ROADMAP.md
```

**Boundary rules (enforce with an ESLint `no-restricted-imports` rule):**
- `src/core` and `src/data` may not import `react`, `react-native`, `expo-*`, or `src/db`.
- Screens never touch SQLite directly; they call repositories (via hooks).
- `src/native` is the only place that imports Expo native modules for haptics/notifications/secure-store.

**TypeScript:** new files `.ts/.tsx`. Ported logic may stay `.js` initially (`allowJs: true`, `checkJs: false`); convert a file to TS only when you touch it for other reasons.

---

## 4. Old → new mapping

| Old (Capacitor/web) | New (Expo) | Notes |
|---|---|---|
| IndexedDB repositories | `expo-sqlite` repositories | Phase 2 |
| `@capacitor/app` back handling | Navigation library's native back handling | no custom code |
| `@capacitor/status-bar` | `expo-status-bar` | |
| `@capacitor/haptics` | `expo-haptics` | follow UX_RULES section 7 |
| `@capacitor/local-notifications` | `expo-notifications` | Phase 7; check current docs for Android permissions and channels |
| `@capacitor/filesystem` (backup) | `expo-file-system` + sharing | optional, Phase 7 |
| `capacitor-secure-storage-plugin` | `expo-secure-store` | only when Ved returns |
| `@phosphor-icons/react` | Phosphor's React Native package | verify package name in docs |
| `geist` fonts | bundle font files via `expo-font` | verify font file paths |
| CSS / CSS variables | StyleSheet + `src/theme` tokens | |
| Vite / Vitest / Playwright | Expo CLI / **Vitest for `src/core` only** / Jest + RN Testing Library for UI | Maestro for e2e is optional |
| Bottom sheet (custom) | `@gorhom/bottom-sheet` | |
| Lists (`.map`) | `@shopify/flash-list` | |

---

## 5. Phases

### Phase 0 — Foundation

**Goal:** an empty Expo app running on an Android device with tooling in place.

Steps:
- P0.1 Create the project with the current official Expo template (TypeScript). Record Expo SDK, React Native, and all installed versions in `DECISIONS.md`.
- P0.2 Install `expo-dev-client` and create a **development build** (EAS cloud build) so native modules never block later phases. Verify current instructions in Expo docs.
- P0.3 Set application id `com.actionstracker.app` (confirm with user; it can't change after a Play upload).
- P0.4 Add ESLint, Prettier, TypeScript strict mode (`allowJs` on), the `src/core` boundary rule, and Vitest configured for `src/core` only.
- P0.5 Create `PROGRESS.md`, `DECISIONS.md`; copy `UX_RULES.md` and this file into the repo.

**Done when:**
- [ ] App launches on an Android emulator or physical device showing a placeholder screen
- [ ] `npm run lint`, `npm run typecheck`, and the unit test command all pass
- [ ] Versions recorded in `DECISIONS.md`

### Phase 1 — Port pure logic

**Goal:** all UI-free logic running in the new repo with its tests passing.

Steps:
- P1.1 In `OLD_REPO`, list candidates: `src/core/**`, `src/domains/**`, `src/helpers/**`, `src/models/**`, `src/data/**`, `src/constants.js`, and their tests (in `tests/`).
- P1.2 **Scan for web-only dependencies** in those files: `indexedDB`, `window`, `document`, `localStorage`, `navigator`, `import ... from 'react'`, Capacitor imports, direct imports from `src/database`. Write the results to `DECISIONS.md` as a table: file, problem, plan.
- P1.3 Port each file into `src/core` (or `src/data`). Remove or abstract web-only calls (e.g., take a repository or a `now()` function as a parameter instead of importing the database). Exclude features outside the agreed launch scope; list the excluded files in `DECISIONS.md`.
- P1.4 Port the matching tests; run them under Vitest.

**Done when:**
- [ ] Every ported module has its tests passing unchanged (or changed only where a web-only call was abstracted, noted in `DECISIONS.md`)
- [ ] The ESLint boundary rule passes (zero React/RN/Expo imports in `src/core`)
- [ ] A list of excluded files exists, each with a reason

### Phase 2 — Data layer (SQLite)

**Goal:** repositories backed by SQLite exposing the **same function names and signatures** as the old ones, so ported logic works.

Design (follow exactly):
- **Document-style tables:** per store, one table with the key column(s), the old secondary-index fields as real columns, and a `data TEXT` column holding the full JSON object. Example:
  ```sql
  CREATE TABLE habits (
    id TEXT PRIMARY KEY NOT NULL,
    domain TEXT, status TEXT,
    data TEXT NOT NULL
  );
  CREATE INDEX idx_habits_domain ON habits(domain);
  CREATE INDEX idx_habits_status ON habits(status);
  ```
- Stores keyed by something other than `id` (e.g., `key`, `axis`) keep that name as the primary key column.
- Compound indexes (e.g., `facts`: `[type, localDate]`, `[objectId, type, localDate]`) become composite SQL indexes.
- Indexed columns are **derived from the object on every write**; `data` is the source of truth.
- All multi-row writes run inside a transaction.
- Schema versioning via `PRAGMA user_version`. This is a fresh **version 1**; do not port the old 12 versions.
- Repositories are async, matching the old Promise-based API.

Steps:
- P2.1 **Derive the launch store list by tracing.** Starting from Onboarding, Today, Goals, Learn, Stats, and Settings in `OLD_REPO`, follow imports down to `src/database` and record which stores and repository functions they actually use. Candidate stores to verify (**not confirmed**): `settings`, `appMeta`, `axis_config`, `habits`, `habitOccurrences`, `logs`, `goals`, `milestones`, `learnings`, `evidence`, `facts`, `statSnapshots`, `lifeObjects`, `relations`. Defer everything used only by Ved, Audits, or experiments (e.g., `jarvisConversations`, `proposalExecutions`, `memories`, `audits`, `insights`, `decisions`, `experiments`, `creativeWorks`, `observations`, `selfModel`, `telemetry`). If unsure about any store, ask.
- P2.2 Write the schema v1 for the launch stores plus the repository interface (TypeScript types) and the SQLite implementation.
- P2.3 Write **contract tests** for each repository (create, read, update, delete, every index query) that run against the repository interface.
- P2.4 Build a temporary **debug screen** that runs the contract flow on the device and shows PASS/FAIL per repository.

**Done when:**
- [ ] Every launch store has a table, indexes, and a repository
- [ ] Contract tests pass (Node, using an in-memory implementation of the same interface where SQLite isn't available) **and** the on-device debug screen shows all PASS
- [ ] Killing and relaunching the app preserves written data
- [ ] Store list and deferred list recorded in `DECISIONS.md`

### Phase 3 — Shell and design system

**Goal:** the app frame and reusable components that make everything feel native.

Steps:
- P3.1 `src/theme`: colors, radii, motion tokens exactly as in `UX_RULES.md` sections 3 and 12.
- P3.2 Load Geist fonts; safe-area provider; status bar styling.
- P3.3 Navigation: bottom tabs (Today, Stats, Learn, Goals) **driven by a config array**; pushed stack screens (Settings, details). Android back works. No hardcoded tab count in layout logic.
- P3.4 Build `src/ui`: `Pressable` (press scale + opacity + optional haptic), `Button`, `Chip`/`ChipGroup`, `BottomSheet` wrapper, `Toast` with undo, `Skeleton`, `EmptyState`, `Screen` (safe area + keyboard handling), `RowItem`.
- P3.3b Wire the native wrapper `src/native/haptics.ts` (wrapped calls, setting-toggleable).

**Done when:**
- [ ] Tabs and pushed screens transition natively; Android back gesture works
- [ ] Every `src/ui` component has pressed state and tap target >= 48 dp
- [ ] No scrollbars, no dropdowns, no focus rings anywhere
- [ ] `UX_RULES.md` section 13 checklist passes for the shell

### Phase 4 — Onboarding + Today (first vertical slice)

**Goal:** a complete, polished first-run → daily-use loop.

Steps:
- P4.1 Port onboarding flow logic (areas → starter habit → time/reminder) using the old `commit` and `occurrenceEngine` logic from `src/core`/`src/db`; UI rebuilt natively (chips instead of selects).
- P4.2 Today: `FlashList` grouped by time of day; **swipe-to-complete** (Reanimated + gesture handler) with success haptic and a 5 s undo toast; a non-gesture complete button for accessibility.
- P4.3 One primary "+" action (thumb zone) opens a bottom sheet to add a habit: name field + a **grid of 6 attribute chips** with colored dots (primary required, second optional).
- P4.4 "Rest day", "Log a note", "Manage habits" in an overflow menu. "Optional daily reading" as a custom collapsible row with an animated chevron.
- P4.5 All six states (empty, loading skeleton, error + retry, offline, first-time, all done).

**Done when:**
- [ ] Manual script passes on a physical Android phone: fresh install → onboarding → add habit → swipe-complete → undo → complete again → force-close → reopen → state intact
- [ ] Logging a habit takes 2 taps or fewer (count recorded in `PROGRESS.md`)
- [ ] First paint of Today in about 1 second; no work blocks first paint
- [ ] `UX_RULES.md` section 13 checklist passes for these screens

### Phase 5 — Goals and Learn

**Goal:** the remaining input screens at the same quality bar.

Steps:
- P5.1 Goals: list, create/edit sheet, milestone toggles (with haptic + undo), pause, hold-to-confirm delete, empty/loading/error/all-done states.
- P5.2 Learn: topic list, new-topic sheet, topic detail with practice logging.
- P5.3 Both use `FlashList`, the shared `src/ui` components, and repository hooks.

**Done when:**
- [ ] Create → edit → complete → delete flows work on device and persist across relaunch
- [ ] Destructive actions use hold-to-confirm (600 ms) with progress; everything else uses undo
- [ ] `UX_RULES.md` section 13 checklist passes

### Phase 6 — Stats

**Goal:** a fast, calm Stats screen that is never a wall of zeros.

Steps:
- P6.1 **Cache derived values**: compute scores and snapshots incrementally and store them (`statSnapshots`); never recompute from full log history at launch.
- P6.2 Day-one state: one calm hero element + preview of the activity grid, minimal copy.
- P6.3 Activity grid (28 days), five-attribute evidence summaries, attribute details, evidence-mix bar, and weekly movement; do not show the legacy 0–99 scores or radar presentation.
- P6.4 Preserve the calibration gating rules from `src/core/calibration` (do not change the logic); use calm copy and explain evidence without adding Growth Model v2 points or caps.
- P6.5 Weekly story recap with sharing, monthly recap, and past-month navigation.
- P6.6 You profile and identity line; evidence-log view/edit/delete; privacy, about/licences, help, and feedback.

**Done when:**
- [ ] Stats opens without a visible stall with 6 months of generated test data (create a seed script in the new repo)
- [ ] Scrolling is smooth (60 fps) on a low-end Android device
- [ ] Day-one state shows no wall of zeros

### Phase 7 — Settings, reminders, backup

**Goal:** configuration and notifications working natively.

Steps:
- P7.1 Settings as a **pushed screen** (not a sheet): reminders/notifications, appearance, haptics toggle, diagnostics (copy), version. Show only implemented settings; omit integration and future-feature placeholders.
- P7.2 Reminders with `expo-notifications`: create channel, request permission at a sensible moment (not on first launch), schedule per habit, snooze action. Check current Expo docs for Android permission requirements.
- P7.3 (Should-have before public launch) JSON **export** of the whole database via file sharing; import optional. Keeps the "your data stays with you" promise.

**Done when:**
- [ ] A reminder fires at the scheduled time on a physical device, including after the app is closed
- [ ] Settings toggles persist across relaunch
- [ ] Export produces a valid JSON file the user can open

### Phase 8 — Polish pass

**Goal:** the moments that matter.

Steps:
- P8.1 Completion moment: checkmark animation + success haptic (Reanimated; Lottie only if a licensed asset is chosen with the user).
- P8.2 Level-up ceremony: skippable with one tap, one heavy animation max.
- P8.3 Monthly proof/fear check-in only if the user confirms it is in launch scope.
- P8.4 Full pass against every item in `UX_RULES.md` (sections 0 to 13), including accessibility and reduce-motion.
- P8.5 Profile list scrolling and animations on a low-end Android device; fix anything under 60 fps.

**Done when:**
- [ ] Section 13 checklist passes on **every** launch screen
- [ ] No banned pattern from `UX_RULES.md` section 0 exists (grep for `select`, scrollbars, focus outlines)
- [ ] Reduce-motion and haptics toggles verified

### Phase 9 — Android release

**Goal:** an installable build in testers' hands.

Steps:
- P9.1 Production EAS build; app icon, splash, name, version.
- P9.2 Google Play Console: create the app, internal testing track, upload the build. Read Google's **current** requirements (target API level, data safety form, privacy policy) at that time; do not rely on this document for them.
- P9.3 Invite 20-50 testers; record crashes and retention manually.

**Done when:**
- [ ] A signed production build installs from the Play internal testing link on a clean device
- [ ] Crash-free first session on at least 3 different devices

---

## 6. Parity checklist (old → new)

| Old screen / feature | New phase | Status |
|---|---|---|
| Onboarding | P4 | ☐ |
| Today (+ daily reading, rest day, log a note) | P4 | ☐ |
| Completion feedback + undo | P4 / P8 | ☐ |
| Goals | P5 | ☐ |
| Learn | P5 | ☐ |
| Stats (+ radar, calibration) | P6 | ☐ |
| Settings (reminders, appearance, diagnostics) | P7 | ☐ |
| Backup (export) | P7 | ☐ |
| Level-up ceremony | P8 | ☐ |
| Proof/fear check-in | P8 (if in scope) | ☐ |
| Audits | Later | — |
| Ved (AI) | Later | — |
| Food & Fitness (in-app) | Later | — |
| iOS | Later | — |

---

## 7. After launch (backlog, in the user's order of choice)

Ved and Audits, Food & Fitness, iOS, free/pro entitlements. When any of these starts, write a new phase block here using the same format (Goal, Steps, Done when) before coding.

## 8. Phase 10 — Full web-app feature parity (approved 2026-12-12)

**Goal:** bring the active web-app workflows into Expo with native UX, equivalent behavior, preserved Expo user data, and verified tests. This phase supersedes the earlier "Later" status for Ved, Audits, and Food & Fitness. It does not silently change the separate decision to exclude legacy IndexedDB import.

Steps:
- P10.1 Audit the current web and Expo implementations; enumerate active user-facing workflows, data fields, integrations, and acceptance tests. Treat historical inventory documents as clues, not current truth.
- P10.2 Port Audits, including audit persistence, supporting evidence, unresolved/resolved findings, ignore/restore, and AI generation/setup.
- P10.3 Port complete Ved workflows, including provider configuration, conversation history, evidence context, proposals, approval/undo, and memory/privacy controls. Keep credentials in secure storage and do not expose secrets in logs or source.
- P10.4 Complete Body/Food & Fitness workflows, profile/You, recaps/evidence, and any remaining web-visible tracking flows identified by P10.1.
- P10.5 Complete settings and data-management parity, including reminder schedules, quiet hours, appearance, and backup/restore where supported. Preserve existing Expo data and require deliberate confirmation for destructive replacement.
- P10.6 Compare every migrated flow against the current web app, add regression tests, verify navigation/accessibility/reduced motion, and run Android device acceptance.

**Done when:**
- [ ] Every active, user-reachable web-app capability is implemented or explicitly documented as platform-dependent, with no silent omissions.
- [ ] Expo data writes are persistent, validated, and covered by tests; credential and destructive-data handling are verified.
- [ ] All targeted tests, typecheck, lint, and release build pass.
- [ ] Critical flows pass on a physical Android device; external service/store steps are completed or clearly identified as blockers.
> Superseded by `ROADMAP_POLISH.md` for current Expo prioritisation. Ved and Audits remain deferred until later phases.
