# Project Context for AI Review

## 1) TL;DR

1. Actions Tracker is a local-first habit, goal, learning, progress, and optional AI-assistant app described as a character sheet for personal growth (`README.md`, `package.json`, `src/App.jsx`).
2. The shipped UI uses React 18, Vite 5, IndexedDB, and Capacitor 6; the Android app target is `com.actionstracker.app` (`package.json`, `capacitor.config.json`, `android/app/src/main/java/com/actionstracker/app/MainActivity.java`).
3. The core experience has six growth areas: Body, Discipline, Knowledge, Social, Creativity, and Strategy (`src/constants.js`, `src/data/habitTemplates.js`).
4. The daily loop is: open Today, complete/excuse/rest from habit occurrences, optionally log a note or daily reading, then review progress and goals (`src/components/TodayTab.jsx`, `src/hooks/useAppActions.js`, `README.md`).
5. Navigation is in-app React state plus lazy-mounted pages; there is no router (`src/App.jsx`, `src/components/AppPages.jsx`, `src/components/AppShell.jsx`).
6. Main reachable tabs are Today, Stats, Learn, Goals, and Audits; Ved is a separate full app mode opened by context buttons or the Ask Ved pill (`src/components/AppShell.jsx`, `src/components/AppPages.jsx`).
7. Settings is a full-screen swap from the header gear, not a bottom tab (`src/App.jsx`, `src/components/AppShell.jsx`, `src/components/SettingsTab.jsx`).
8. The current package version is 1.5.0; the release checklist describes v1.6.0.0 as in progress and Android/device verification as pending (`package.json`, `NEXT_RELEASE.md`, `CHANGELOG.md`).
9. Core tracking is persistent in IndexedDB and intended to work without an account or network; AI, update checks, and external Health Connect data are network/device integrations (`src/database/db.js`, `src/main.jsx`, `src/core/ai/llmClient.js`, `src/core/sync/connectors/HealthConnectConnector.js`).
10. No explicit TODO/FIXME/HACK/XXX source markers were found in `src`, `tests`, `api`, or `android`; the release checklist documents remaining QA/feature work instead (`NEXT_RELEASE.md`, `INVENTORY.md`).

## 2) Screen inventory

| Screen | Purpose | Components / visible structure | Navigation in | Navigation out | Tap behaviors |
|---|---|---|---|---|---|
| First-run onboarding | Determine growth areas and seed at least one habit, preferred time, and reminder state. | Four-step intro, area checkboxes, starter-habit selector/custom input, time/reminder form; uses primary/secondary Buttons (`src/components/onboarding/OnboardingFlow.jsx`, `src/components/onboarding/OnboardingFlow.css`, `src/data/habitTemplates.js`). | Shown instead of the shell when `hasUserData()` is false (`src/App.jsx`, `src/database/bootstrapState.js`). | Finishing opens Today; onboarding commit generates occurrences and starts the app shell (`src/App.jsx`, `src/components/onboarding/OnboardingFlow.jsx`). | Get started/continue/back, toggle areas, select/remove/add habits, choose reminder time, finish; validation blocks no-habit completion (`src/components/onboarding/OnboardingFlow.jsx`). |
| Today | Record daily habit outcomes and evidence. | Daily energy/focus/mood reading, heavy/light-plan notice, grouped habit occurrences, earlier-occurrence disclosure, rest-day, manage/add habit, and note/log sheets (`src/components/TodayTab.jsx`, `src/components/DailyReading.jsx`, `src/components/HabitEditor.jsx`, `src/components/ui/Overlays.jsx`). | Default tab `daily`; bottom-tab tap (`src/App.jsx`, `src/components/AppShell.jsx`). | Stats, Goals, Learn, Audits tabs; gear opens Settings; Ask Ved pill opens Ved (`src/components/AppShell.jsx`, `src/components/AppPages.jsx`). | Checkbox completes one occurrence and triggers feedback/haptic; tapping a habit row opens its detail/editor; Add habit and Log a note open sheets; Rest day excuses open habits; heavy plan exposes tiny versions (`src/components/TodayTab.jsx`, `src/hooks/useAppActions.js`). |
| Stats | Explain current growth and calibration with a history-based overview. | Progress summary, first-week report, calendar/activity history, attribute cards, optional GrowthRadar, baseline controls, and completion-correction actions (`src/components/StatsTab.jsx`, `src/components/GrowthRadar.jsx`, `src/components/RadarChart.jsx`). | Bottom Stats tab (`src/components/AppPages.jsx`, `src/components/AppShell.jsx`). | Bottom tabs, gear, Ask Ved; attribute cards open bottom sheets (`src/components/StatsTab.jsx`, `src/components/AppShell.jsx`). | Tap an attribute to open details, retry load, pause/resume/reset calibration, or confirm removal/correction of a recorded completion (`src/components/StatsTab.jsx`). |
| Learn | Store learning topics and record practice. | Empty state or topic cards; new-topic sheet with objective/area; topic-detail sheet with practice logging and Ved context (`src/components/LearnTab.jsx`, `src/components/ui/Overlays.jsx`). | Bottom Learn tab (`src/components/AppPages.jsx`, `src/components/AppShell.jsx`). | Bottom tabs, gear, Ask Ved (`src/components/AppShell.jsx`, `src/components/LearnTab.jsx`). | Add topic opens the create sheet; topic card opens details; save practice logs learning credit; Ask Ved passes page/topic context (`src/components/LearnTab.jsx`). |
| Goals | Create and manage outcomes and milestones. | Active-goal list; empty state; New goal sheet; goal detail/edit sheet; milestone checkboxes and delete/pause/edit actions (`src/components/GoalsTab.jsx`, `src/components/ui/Overlays.jsx`). | Bottom Goals tab (`src/components/AppPages.jsx`, `src/components/AppShell.jsx`). | Bottom tabs, gear, Ask Ved (`src/components/AppShell.jsx`, `src/components/GoalsTab.jsx`). | New goal, select goal, toggle milestone, edit, pause, or hold-to-confirm deletion (`src/components/GoalsTab.jsx`, `src/components/ui/Overlays.jsx`). |
| Audits | Review findings from optional monthly AI audits. | Unresolved/resolved filter chips, audit-finding cards, finding detail sheet, ignore reasons, and setup/run Ved CTA (`src/components/AuditsTab.jsx`, `src/components/ui/Overlays.jsx`). | Bottom Audits tab (`src/components/AppPages.jsx`, `src/components/AppShell.jsx`). | Bottom tabs, gear, Ask Ved or Ved setup (`src/components/AppShell.jsx`, `src/components/AuditsTab.jsx`). | Switch filter, open finding, ignore/resolve with a reason, restore, run audit, or open Ved setup (`src/components/AuditsTab.jsx`). |
| Ved | Optional AI chat, proposal review, and contextual workspace. | Header/status, history/new-chat controls, mode/command menus, message viewport, proposal cards/sheets, loading/error banners, and anchored composer (`src/components/JarvisTab.jsx`, `src/components/JarvisTab.css`, `src/components/ui/ProposalUI.jsx`). | Floating Ask Ved pill or contextual Ask Ved buttons; Audits can open Ved setup (`src/components/AppShell.jsx`, `src/components/AppPages.jsx`, `src/components/AuditsTab.jsx`). | The bottom bar remains visible; selecting a tab switches away, and Android back normally returns to Today (`src/components/AppShell.jsx`, `src/App.jsx`, `src/native/backButton.js`). | Send text, plus/slash command palette, switch modes, open history/new chat, attach context, review/approve/edit/undo proposals (`src/components/JarvisTab.jsx`, `src/core/ai/actionSchemas.js`). |
| Settings | Configure provider, memories, reminders, backup/restore, integrations, diagnostics, and appearance. | Full-screen swap with Provider/AI, backup/storage, saved memories, integrations, Work in Progress food/fitness, notifications, appearance, diagnostics, and version sections (`src/components/SettingsTab.jsx`). | Header gear button (`src/App.jsx`, `src/components/AppShell.jsx`). | Close returns to the previously active tab (`src/App.jsx`, `src/components/SettingsTab.jsx`). | Switches/toggles, time input, provider verify/save, export/automatic/restore backup, clear memories, copy diagnostics, update check (`src/components/SettingsTab.jsx`). |
| Overlays | Completion feedback and monthly check-in. | Fixed status/undo toast and proof/fear check-in (`src/components/CompletionFeedback.jsx`, `src/components/ProofFearCheckin.jsx`). A level-up ceremony component exists but is not rendered by the app (`src/components/LevelUpCeremony.jsx`, `src/App.jsx`). | Triggered by completion or a due check-in (`src/App.jsx`, `src/hooks/useAppActions.js`). | Completion feedback auto-dismisses; check-in ends on completion or Skip (`src/components/CompletionFeedback.jsx`, `src/components/ProofFearCheckin.jsx`). | Tap completion Undo; select proof/fear tags or skip check-in (`src/components/CompletionFeedback.jsx`, `src/components/ProofFearCheckin.jsx`). |

## 3) States per screen

| Screen | Empty | Loading | Error | Offline | First-run | Completed |
|---|---|---|---|---|---|---|
| Onboarding | Not applicable: must choose or add at least one habit (`src/components/onboarding/OnboardingFlow.jsx`). | Save state disables/changes the final action to saving (`src/components/onboarding/OnboardingFlow.jsx`). | Inline role-alert text for missing habits or commit/load failures (`src/components/onboarding/OnboardingFlow.jsx`). | No explicit network status; onboarding commits locally (`src/components/onboarding/OnboardingFlow.jsx`, `src/database/commit.js`). | This is the first-run gate (`src/App.jsx`, `src/components/onboarding/OnboardingFlow.jsx`). | Commit closes onboarding and opens Today (`src/App.jsx`, `src/components/onboarding/OnboardingFlow.jsx`). |
| Today | “Make room for one good thing” with Add habit (`src/components/TodayTab.jsx`). | `Loading` only appears through app-level or lazy-page fallbacks; Today itself loads usual-load/settings asynchronously (`src/components/AppPages.jsx`, `src/components/TodayTab.jsx`). | Inline load, habit, evidence, and tiny-plan errors plus global dismissible daily errors (`src/components/TodayTab.jsx`, `src/App.jsx`). | Core reads/writes remain local; no explicit offline banner was found (`src/database/db.js`, `src/main.jsx`). | No direct empty onboarding state beyond the onboarding gate (`src/App.jsx`). | All-done status; checkbox strike-through, “Done” label, completion toast with 5-second Undo (`src/components/TodayTab.jsx`, `src/hooks/useAppActions.js`, `src/components/CompletionFeedback.jsx`). |
| Stats | “Learning from your recorded activity...” until overview loads (`src/components/StatsTab.jsx`). | While overview is loading it is a status row; reload and lazy Suspense also have text fallbacks (`src/components/StatsTab.jsx`, `src/components/AppPages.jsx`). | Role-alert plus Retry for overview load/correction/calibration failures (`src/components/StatsTab.jsx`). | Local IndexedDB only for overview; no explicit offline state found (`src/components/StatsTab.jsx`, `src/database/db.js`). | No dedicated first-run state; overview may be provisional until history/calibration exists (`src/components/StatsTab.jsx`, `README.md`). | Completed records may be listed and corrected; radar appears only under evidence/calibration gates (`src/components/StatsTab.jsx`, `README.md`). |
| Learn | Empty-state Add topic (`src/components/LearnTab.jsx`). | No screen-specific loading skeleton found; lazy page fallback says Loading Learn (`src/components/AppPages.jsx`). | Inline topic/practice save errors retain entered text (`src/components/LearnTab.jsx`). | Local topics/practice remain IndexedDB-backed; no explicit offline state found (`src/database/db.js`, `src/components/LearnTab.jsx`). | Same app shell; no dedicated onboarding step found (`src/components/LearnTab.jsx`). | Practice action marks/saves a learning record and closes/updates the sheet (`src/components/LearnTab.jsx`, `src/hooks/useAppActions.js`). |
| Goals | Empty-state Create a goal (`src/components/GoalsTab.jsx`). | “Loading goals...” before repository load (`src/components/GoalsTab.jsx`). | Inline create/edit/milestone/delete errors; milestone failure reloads goals (`src/components/GoalsTab.jsx`). | Local repository reads/writes; no explicit offline banner found (`src/components/GoalsTab.jsx`, `src/database/db.js`). | No dedicated first-run state found (`src/components/GoalsTab.jsx`). | Milestones toggle completed and strike-through; completed milestone goals may leave active list (`src/components/GoalsTab.jsx`). |
| Audits | Unresolved/resolved empty states, setup/ready copy depending on Ved setup (`src/components/AuditsTab.jsx`). | “Loading audits...” and “Checking Ved setup…”; AI generation button says Running (`src/components/AuditsTab.jsx`). | Banner for load/config/run errors (`src/components/AuditsTab.jsx`). | An audit requires AI unless data/setup recovery is local; no explicit network/offline UI found (`src/components/AuditsTab.jsx`, `src/core/ai/auditEngine.js`). | No dedicated first-run state; setup CTA leads to Ved (`src/components/AuditsTab.jsx`). | Findings can be ignored/resolved or restored; latest audit with no open findings shows its complete state (`src/components/AuditsTab.jsx`). |
| Ved | API setup surface, then conversation history can be empty/new (`src/components/jarvis/JarvisApiSetup.jsx`, `src/components/JarvisTab.jsx`). | Conversation load and thinking shimmer/phase text; API setup verifies connection (`src/components/JarvisTab.jsx`, `src/components/jarvis/JarvisApiSetup.jsx`). | Retry/dismiss banner preserves composer text and says no changes were made (`src/components/JarvisTab.jsx`). | AI reply requires provider/network; core app remains usable locally and proposal send does not claim offline fallback (`src/components/JarvisTab.jsx`, `src/core/ai/llmClient.js`, `src/main.jsx`). | The current first-run flow is separate from Ved; `JarvisTab` has an onboarding mode but `AppPages` does not enable it (`src/components/onboarding/OnboardingFlow.jsx`, `src/components/AppPages.jsx`, `src/components/JarvisTab.jsx`). | AI messages and approved proposal results render in the conversation; undo may reverse approved writes (`src/components/JarvisTab.jsx`, `src/core/ai/actionExecutor.js`). |
| Settings | Memory list says No memories yet; no similar empty-copy audit found for other sections (`src/components/SettingsTab.jsx`). | Backup status starts “Checking backup status...” and AI verify/save states are inline (`src/components/SettingsTab.jsx`). | Inline preference/AI/backup/restore errors and restore status (`src/components/SettingsTab.jsx`). | Backup, storage, preferences, and provider settings have local components; provider verification requires a connection (`src/components/SettingsTab.jsx`, `src/database/backupService.js`). | No dedicated settings first-run state; onboarding writes reminder/provider-independent defaults (`src/components/onboarding/OnboardingFlow.jsx`). | Restore reloads app; successful backup shows Device backup completed; AI verify/save shows success text (`src/components/SettingsTab.jsx`). |
| Overlays | Not applicable. | Proof check-in submission pauses 420 ms for visual feedback (`src/components/ProofFearCheckin.jsx`). | No dedicated overlay error state found. | Local write; no explicit network state found (`src/components/ProofFearCheckin.jsx`, `src/App.jsx`). | Monthly check-in starts only after real activity and due date; not first-run (`src/App.jsx`). | Check-in writes a `proof_check_in`; the completion Undo affordance is available for 5 seconds (`src/App.jsx`, `src/hooks/useAppActions.js`, `src/components/ProofFearCheckin.jsx`, `src/components/CompletionFeedback.jsx`). |

## 4) Interaction rules

- Today habit completion uses a 24px square checkbox; disabled when already completed or excused (`src/components/TodayTab.jsx`).
- Tapping the habit-name area opens the selected habit/editor sheet, while tapping the checkbox completes it and stops row propagation (`src/components/TodayTab.jsx`, `src/components/HabitEditor.jsx`).
- Primary sheet actions are full-width or grouped at the bottom of the sheet; Add habit, Create goal, Save topic, and Run Audit are primary actions (`src/components/TodayTab.jsx`, `src/components/GoalsTab.jsx`, `src/components/LearnTab.jsx`, `src/components/AuditsTab.jsx`).
- Destructive confirmation uses a 600 ms hold-to-confirm gesture with pointer and keyboard hold support; Cancel is a secondary action (`src/components/ui/Overlays.jsx`).
- Bottom tab taps switch `tab` state. The current tab has accent icon/text; pointer down scales inactive tabs to 0.9 and returns to 1 on release/leave (`src/components/AppShell.jsx`).
- Ask Ved is a floating pill above the bottom bar on non-Ved screens; it opens Ved with the current tab context (`src/components/AppShell.jsx`, `src/components/AppPages.jsx`).
- Ved slash commands open when input starts with `/` or by tapping `+`/`/`; send requires non-empty input and is disabled while loading (`src/components/JarvisTab.jsx`).
- Ved proposals are user-approved: inspect/edit/approve, then undo is supported for executed actions; there is no confirmation gesture named swipe in the source (`src/components/JarvisTab.jsx`, `src/core/ai/actionExecutor.js`).
- No horizontal swipe, pull-to-refresh, drag-to-dismiss, or vertical swipe gesture was found; BottomSheet Escape/backdrop taps close, and native Android back closes Settings/expanded state or returns to Today (`src/components/ui/Overlays.jsx`, `src/native/backButton.js`, `src/App.jsx`).

## 5) Motion and feedback

| Effect | Duration | Trigger / behavior | File |
|---|---|---:|---|
| Completion toast in | 180 ms, ease-out | Completion feedback appears, y 8 px to 0 opacity | `src/components/CompletionFeedback.jsx` |
| Completion toast lifetime | 5 seconds | Auto-dismiss; Undo available during lifetime | `src/components/CompletionFeedback.jsx`, `src/hooks/useAppActions.js` |
| Haptic impact | System-determined | Light-impact haptic after a habit occurrence is completed; failure is swallowed | `src/hooks/useAppActions.js`, `src/native/notifications.js` |
| Pointer press scale | 120–150 ms transitions | Buttons, tabs, pill, checkboxes, cards, and evidence controls scale on pointer down/up/leave | `src/components/AppShell.jsx`, `src/components/ui/Buttons.jsx`, `src/components/ui/Cards.jsx`, `src/components/TodayTab.jsx`, `src/components/AuditsTab.jsx` |
| Bottom sheet backdrop fade | 200 ms | Sheet opens | `src/components/ui/Overlays.jsx` |
| Bottom sheet slide | 350 ms, cubic-bezier(0.16,1,0.3,1) | Sheet moves from 100% to 0 translateY | `src/components/ui/Overlays.jsx` |
| Toast slide | 300 ms | Global/undo toast enters from 20 px or 100 px | `src/components/ui/ToastContext.jsx`, `src/components/ui/Overlays.jsx` |
| Undo countdown ring | Toast lifetime (4 seconds default, 8 seconds with Undo) | SVG stroke-dashoffset animates linearly | `src/components/ui/ToastContext.jsx` |
| Loading skeleton pulse | 1.5 seconds, infinite | LoadingSkeleton opacity pulse | `src/components/ui/States.jsx` |
| Hold-to-confirm fill | 600 ms hold | Destructive/primary confirmation progress plus 100 ms fill width transition | `src/components/ui/Overlays.jsx` |
| Ved thinking dots | 1.1 seconds, infinite staggered 120/240 ms | Thinking state | `src/components/JarvisTab.css` |
| Ved scan line | 1.4 seconds, linear, infinite | Ved loading state; shimmer moves across header | `src/components/JarvisTab.jsx` |
| Ved loading shimmer | 1.4 seconds, linear, infinite | Thinking skeleton gradient moves | `src/components/JarvisTab.jsx` |
| Ved custom sheet fade | 120 ms, ease-out | Ved sheet backdrop appears | `src/components/JarvisTab.css` |
| Ved custom sheet slide | 160 ms, ease-out | Ved sheet moves 16 px up | `src/components/JarvisTab.css` |
| Level-up ceremony (unreachable component) | Fade 500 ms; content slide 600 ms; pulse 2.5 seconds infinite with 500 ms delay on second ring; dismiss 12 seconds | Defined, but no render/import was found in the app | `src/components/LevelUpCeremony.jsx`, `src/App.jsx` |
| Monthly check-in fade | 400 ms, ease | Full-screen check-in enters 16 px below | `src/components/ProofFearCheckin.jsx` |
| Check-in progress dots/buttons | 300/200 ms ease transitions | Progress and selected-option transitions | `src/components/ProofFearCheckin.jsx` |
| Check-in submit pause | 420 ms | Brief visual feedback before advancing/finalizing | `src/components/ProofFearCheckin.jsx` |
| Update banner | 300 ms ease-out | Banner slides 6 px down when a release notice appears | `src/components/UpdateBanner.css` |
| Reduced motion | 0.01 ms / no smooth scroll | Global media-query override for animation and transition duration | `src/index.css` |

## 6) Navigation map

```text
First-run gate
  has no user data -> Onboarding -> Today

Bottom tabs
  Today <-> Stats <-> Learn <-> Goals <-> Audits

All non-Ved screens
  Header gear -> Settings -> close -> same active tab
  Ask Ved pill/context button -> Ved -> bottom tabs -> prior/selected tab

Overlays
  Today completion -> Completion feedback -> optional Undo
  Due first/30-day check-in -> Proof/Fear check-in -> close/skip
```

Navigation implementation and screen ownership are in `src/App.jsx`, `src/components/AppPages.jsx`, `src/components/AppShell.jsx`, and `src/native/backButton.js`.

## 7) Design tokens and component list

- Dark palette: `--bg #0c0d0f`, `--s1 #141518`, `--s2 #1d1f23`, `--tx #e9e9e4`, `--mu #8a8d93`, `--ac #e0763a`, `--on-ac #1a0d04`, `--danger #e5484d` (`src/index.css`).
- Axis dots: Body cyan, Discipline yellow, Knowledge blue, Social pink, Creativity violet, Strategy green (`src/index.css`).
- Radii: container 16 px, control 12 px, chip 10 px, sheet 24 px, checkbox 8 px (`src/index.css`).
- Alternate exported brand/domain/status colors and spacing/typography constants exist in `src/theme.js` and `src/constants.js`, but the shipped UI primarily uses CSS variables (`src/theme.js`, `src/index.css`).
- Typography is Geist/Geist Mono with system fallbacks; monospace is used for labels and metrics (`src/index.css`, `package.json`).
- Reusable UI components: AppHeader and page headers (`src/components/ui/Headers.jsx`), Banners (`src/components/ui/Banners.jsx`), Button/IconButton/Ask Ved CTA (`src/components/ui/Buttons.jsx`), cards (`src/components/ui/Cards.jsx`), inputs (`src/components/ui/Inputs.jsx`), indicators (`src/components/ui/Indicators.jsx`), BottomSheet/ConfirmDialog/Toast (`src/components/ui/Overlays.jsx`), Empty/Error/Loading states (`src/components/ui/States.jsx`), Toast context (`src/components/ui/ToastContext.jsx`), and proposal UI (`src/components/ui/ProposalUI.jsx`).
- App-specific components include habit editor, attribution fields, evidence sheet, goals, learning, audits, Ved, onboarding, settings, radar, daily reading, and completion/ceremony/check-in overlays (`src/components/`, `src/components/onboarding/`, `src/components/jarvis/`, `src/components/ui/`).

## 8) Data model and offline behavior

- IndexedDB database name `actions-tracker`, schema version 12, connection helpers in `src/database/db.js`.
- Core stores include settings, logs, axis_config, habits, habitOccurrences, goals/milestones, questBoard, books/learnings, evidence/facts, lifeObjects, relations, memories, telemetry, statSnapshots, audits/insights, Jarvis conversations/proposals/executions, sync state, routine/decision/experiment/creative-work/observation stores, and app/migration metadata (`src/database/db.js`, `src/database/migration.js`).
- Main entities are local habit/occurrence records, logs/evidence/facts, goals and milestones, learning topics/practice, axis configuration, snapshots, memories/conversations, and audits (`src/models/`, `src/database/`, `src/core/appData.js`).
- IndexedDB is initialized before the app shell; failed bootstrap falls back to an error banner and may leave persistence unavailable (`src/App.jsx`, `src/database/db.js`).
- Core tracking is local-first and offline; Android WebView IndexedDB is described as private persistent storage (`src/database/db.js`, `README.md`).
- Android can create full JSON exports and automatic Documents backups named `ActionsTracker_Latest_Backup.json` and dated backups; automatic restore only happens when user stores are empty (`src/database/backupService.js`, `src/database/db.js`, `src/components/SettingsTab.jsx`).
- The public service worker exists but is intentionally not registered for Capacitor; offline support comes from the bundled APK and local IndexedDB, not PWA caching (`public/sw.js`, `src/main.jsx`).
- Ved prompts and selected context are sent to an AI provider or optional gateway; provider use is network-dependent (`src/core/ai/llmClient.js`, `src/core/ai/contextBuilder.js`, `api/jarvis.js`, `src/components/SettingsTab.jsx`).
- API keys use secure native storage with a web fallback, while provider URL/model/gateway settings are stored in settings (`src/native/secureStorage.js`, `src/core/ai/jarvisConfig.js`, `src/database/settingsRepository.js`).
- Update checks call GitHub releases; failure is non-fatal and cached per session (`src/core/updateChecker.js`, `src/App.jsx`).
- Health Connect is an Android device-to-app steps connector; no sync write is described in the current implementation (`src/core/sync/connectors/HealthConnectConnector.js`, `src/core/sync/syncManager.js`).

## 9) Known performance risks (big lists, heavy renders)

- App boot performs database migration/bootstrap, goal/log/config/quest loads, sync, scores, snapshot, reminders, and multiple secondary loads in one startup path, which can delay first render (`src/App.jsx`).
- Boot calls `getScoresAsync()` for six domains and reads/filters full log history; later score/projection and parity paths also load all logs (`src/App.jsx`, `src/core/scoring/scoreEngine.js`, `src/core/scoring/scoreParityCheck.js`, `src/helpers/statsEngine.js`).
- Stats can list calendar/history records and 19 occurrence maps or other derived maps; large long-term histories increase effect reload and filter work (`src/components/StatsTab.jsx`, `src/core/calibration/loadGrowthOverview.js`).
- Jarvis conversation, action review, and context assembly can combine conversations, facts, snapshot, goals, memories, habits, routine config, and experiments; long threads are explicitly unverified (`src/core/ai/contextBuilder.js`, `src/components/JarvisTab.jsx`, `NEXT_RELEASE.md`).
- Jarvis cards and 20+ map operations can render repeatedly; the screen keeps large conversation markup mounted while hidden tabs remain visited (`src/components/JarvisTab.jsx`, `src/components/AppPages.jsx`).
- Today filters occurrences into morning/afternoon/evening/other and earlier sections, then renders a row per item; long occurrence/history lists are not virtualized (`src/components/TodayTab.jsx`).
- Goals, Learn, Audits, memory/settings lists, and Stats history use direct `.map()` rendering without virtualized lists; growth over many records is a medium/long-term risk (`src/components/GoalsTab.jsx`, `src/components/LearnTab.jsx`, `src/components/AuditsTab.jsx`, `src/components/SettingsTab.jsx`, `src/components/StatsTab.jsx`).
- Lazy page chunks stay mounted and hidden after first visit, trading faster initial page navigation for retained DOM and state; loading skeletons are used during chunk resolution (`src/components/AppPages.jsx`, `src/App.jsx`).
- Full database export/backup serializes all stores and automatic restore scans data in parallel; backup size and JSON serialization will grow with history (`src/database/db.js`, `src/database/backupService.js`).
- The service worker static cache is not registered for Capacitor, so web/PWA asset caching should not be treated as a performance or offline mitigation (`src/main.jsx`, `public/sw.js`).

## 10) TODO/FIXME items found in code

- Explicit TODO/FIXME/HACK/XXX markers: **none found** in `src`, `tests`, `api`, or `android` (`src/`, `tests/`, `api/`, `android/`).
- No source TODO was found, but `NEXT_RELEASE.md` lists unchecked work and release blockers for Android artifact/device/provider QA, Food & Fitness, Ved recovery/long-thread acceptance, and broader accessibility QA (`NEXT_RELEASE.md`).
- The repository inventory identifies structural gaps without TODO markers, including dead/unreachable components and mismatched quest/score code; consult `INVENTORY.md` as historical context and verify against current source because it is explicitly dated.
