# SCREENS.md

No source code was changed. Tags: **[R]** = read in source, **[O]** = observed in a screenshot, **[U]** = not verified.
Screenshots are in [screens/](screens), 390x844, with `--full` variants (full-page) next to each file.

## 0. How the shots were made

- Playwright (`playwright-core`, chromium already installed) via a script kept **outside the repo** (session `files/shots.cjs`). It reuses the repo's test-lab fixtures (`tests/testlab/catalog.js`: `fresh-user`, `consistent-user`) and the app's own repositories for extra seed data.
- Fake clock 2026-10-02, UTC. Dev server: `npx vite --host 127.0.0.1 --port 4174` with fake `VITE_SUPABASE_*` vars (as in `playwright.config.js`).
- Three sets:
  - `fresh/` - true fresh install (no data).
  - `minimal/` - `fresh-user` fixture (1 goal, 3 logs). Used as the "near-empty" state.
  - `sample/` - `consistent-user` fixture plus 5 habits, 100 `habit.completed` facts, 2 quests, 2 learnings, 1 book, 1 audit.
- The Groq endpoint was route-mocked to get past the Jarvis key gate. The mocked reply is not valid, so the onboarding shot shows an error banner (an artefact of the mock, not an app bug).
- `npm install` was run (created `node_modules`).

## 1. Screen / sheet inventory

There is **no router**. `tab` state in [App.jsx](src/App.jsx) drives [AppShell.jsx](src/components/AppShell.jsx) [R]. Taps are counted from Today (0).

| Screen | File | Reach | Taps |
|---|---|---|---|
| Today | [TodayTab.jsx](src/components/TodayTab.jsx) | Bottom nav | 0 |
| Stats | [StatsTab.jsx](src/components/StatsTab.jsx) | Nav "Stats" | 1 |
| Learn | [LearnTab.jsx](src/components/LearnTab.jsx) | Nav "Learn" | 1 |
| Goals | [GoalsTab.jsx](src/components/GoalsTab.jsx) | Nav "Goals" | 1 |
| Audits | [AuditsTab.jsx](src/components/AuditsTab.jsx) | Nav "Audits" | 1 |
| Jarvis | [JarvisTab.jsx](src/components/JarvisTab.jsx) | Floating "Ask Jarvis" pill (hidden on Jarvis) | 1 |
| Jarvis API setup gate | [jarvis/JarvisApiSetup.jsx](src/components/jarvis/JarvisApiSetup.jsx) | First Jarvis open without key | 1 |
| Settings menu | [SettingsTab.jsx](src/components/SettingsTab.jsx) | Header gear | 1 |
| Settings: AI & Provider / Data / Memory & Privacy / Notifications / Appearance | same | Gear, then row | 2 |
| Onboarding | [onboarding/OnboardingFlow.jsx](src/components/onboarding/OnboardingFlow.jsx) | Automatic when no user data; replaces shell, no tab bar | n/a |
| Loading splash | App.jsx | Automatic | n/a |
| Error boundary | [ErrorBoundary.jsx](src/components/ErrorBoundary.jsx) | On crash | n/a |
| Level-up ceremony | [LevelUpCeremony.jsx](src/components/LevelUpCeremony.jsx) | Overlay on tier change | n/a |
| Proof-fear check-in | [ProofFearCheckin.jsx](src/components/ProofFearCheckin.jsx) | Overlay after 30 days of data [R] | n/a |
| Completion feedback | [CompletionFeedback.jsx](src/components/CompletionFeedback.jsx) | Overlay on completion | n/a |
| Today: habit sheet | TodayTab | Tap a row | 1 |
| Today: log evidence sheet | TodayTab | "Log evidence" | 1 |
| Stats: axis sheet | StatsTab | Tap an axis row | 2 |
| Learn: new topic sheet | LearnTab | "Add topic" | 2 |
| Learn: topic detail sheet | LearnTab | Tap a topic | 2 |
| Goals: new goal sheet | GoalsTab | "New goal" | 2 |
| Goals: goal detail, evidence sheet, edit sheet, delete ConfirmDialog | GoalsTab | Tap goal, then buttons | 2 / 3 / 3 / 4 |
| Audits: finding sheet | AuditsTab | Tap finding | 2 |
| Audits: Resolved / Domain filter | AuditsTab | Chips | 2 |
| Jarvis: history, mode, slash palette, recent-evidence review, plan board, proposal overlays | JarvisTab, [ProposalUI.jsx](src/components/jarvis/ProposalUI.jsx) | From Jarvis header / composer | 2+ |
| Settings: "Replace app data?" ConfirmDialog | SettingsTab | Data > Restore | 3 |

Tap counts for items not captured (edit, delete, plan board, proposals) are inferred from code [U].

**Not rendered anywhere** (import grep, non-test files) [R]: NavDrawer, ReviewPrompt and UpdateBanner are imported by App.jsx; whether they ever show was not checked [U]. No importer at all: BookTracker, ArchetypeCompiler, InsightsInbox, SundayReflection, ProfileTab, StatHistoryModal, HabitRoadmapEditor, EvidencePrompt, PrimitivesDevPage, TokensDevPage.

## 2. Per-screen description (top to bottom)

### Today [R, O: minimal/tab-today, sample/tab-today]
1. Header "Today" + ISO date + gear.
2. Optional "Heavy day. Review workload?" strip with Ask Jarvis (when more than 6 rows).
3. Mono label "Quest log".
4. Habit rows (56px min): square checkbox (accent fill when done), title, mono axis label with axis-colour dot, "Done" text.
5. Main-quest card (only if an active quest exists; 10-segment bar).
6. "Log evidence" button.
- Primary action: tap a row, then Complete (or Skip; Skip and "Log missing reason" use `window.prompt`).
- Empty state: "A clear day. No habits scheduled for today..." plus Ask Jarvis button.
- Animation: none seen besides sheet slide; XP is deliberately omitted (code comment at line 110).

### Stats [R, O]
1. Header "Stats" / "Last 30 days".
2. Radar chart (SVG, no animation found).
3. 2-column list of six axes: name, value, coloured delta.
- Primary action: tap axis -> sheet (big value, "+N this month", 4-week trend, "What contributes", "Why did this change?", "Audit this metric").
- Empty state: "Not enough evidence yet" with 0 logs. Loading: "Reviewing recent evidence...".

### Learn [R, O]
1. Header "Learn" / "N active topics".
2. "Add topic" pill.
3. Topic cards: axis dot, loop-step tag (Learn/Practice/Apply/Evidence/Review), title, objective, 10-segment bar.
- Sheets: New topic (topic, objective, axis chips); detail (5-step loop strip, Resources, "Today's practice" textarea, Log practice, Ask Jarvis).
- Empty: "No active topics." + Add topic. Books are not shown (props ignored).

### Goals [R, O]
1. Header "Goals" / "N active".
2. "New goal" pill.
3. Goal cards: "Goal, <Axis>", title, "0/1 milestones", segmented bar.
- New goal sheet: Outcome, Axis, Starting point, Desired outcome, How will you know?, Milestones, Create goal. Native `<select>` and white inputs (see section 4).
- Detail: milestones with checkboxes, Ask about this goal, edit, Pause, "Based on..." evidence sheet, delete confirm.
- Empty: "No active goals yet." + Ask Jarvis.

### Audits [R, O]
1. Header "Audits" (no subline).
2. Chips: Unresolved / Resolved / Domain.
3. Finding cards with severity-coloured left bar.
- Finding sheet: severity, "Possible correction", Review fix, Send to Jarvis, Ignore (moves to Resolved; Restore available). Toast on change.
- Empty: "No findings." + Run Audit (AI monthly audit).
- Domain chip is a **stub**: shows "Domain-level filtering is unavailable because findings do not yet store a domain association."

### Jarvis [R, O]
- Gate: "Connect Jarvis" form (API key, gateway `/api/jarvis`, provider endpoint, model, Test connection).
- Header: wordmark, History, New chat, mode pill (Ask), status pill. Own header; the AppShell header is hidden, bottom tab bar stays, no tab highlighted.
- Chips: "Context attached x", "Review recent evidence".
- Home feed: "What do you want to work on?" and "Recent activity" evidence cards.
- Composer: +, input, "/", send.
- Sheets: History ("No saved conversations yet."), Choose mode (Ask, Plan, Review, Act, Capture, Audit), slash palette (Recent / Think / Change / Record groups).
- Animation: loading shimmer, thinking skeleton, scan keyframe [R]. Cards and chat bodies after a real model reply were **not** captured.
- Note: `sheet-jarvis-attach.png` actually shows the slash palette (composer contains "/"); no separate "attach" sheet was captured.

### Settings [R, O]
Opens as a bottom sheet over a black page (full screen swap). Menu rows: AI & Provider ("Needs setup"), Data, Memory & Privacy, Notifications, Appearance & App.
- AI: base URL, API key, model, Save, Verify connection.
- Data: backup status, Back up now, Export, Restore (confirm), storage used.
- Memory: two toggles, saved memories list, delete all (`window.confirm`).
- Notifications: two toggles, static "Quiet hours 10 pm to 7 am", a mock Jarvis message with inert Review/Adjust/Dismiss.
- Appearance: static "Theme: Codex dark", static "Reduce motion: Follow system", Copy diagnostic info, hard-coded "Recent errors 0" and "Version 1.5.0", "Check for updates" with no handler.
- Props `dark`, `setDark`, and `todayRecord` are ignored.

### Overlays
- **Level-up ceremony** [R: LevelUpCeremony.jsx]: full-screen `#0b0b0b`, radial glow, two pulsing rings (2.5s loop), fade-in 0.5s, slide-up 0.6s, "Threshold Reached", axis glyph, giant mono value, new title, "Tap to continue"; auto-dismiss at 12s. Uses emoji/glyph icons and its own hard-coded colours. Not captured.
- **Proof-fear check-in, completion feedback** [U]: not read in detail.
- **Loading splash** [R]: `icon.jpg` + mono "ACTIONS" on hard-coded `#1c1916` (not the `--bg`). Not captured.

## 3. Visual system [R: src/index.css]

- Colours: `--bg #0c0d0f`, `--s1 #141518`, `--s2 #1d1f23`, text `#e9e9e4`, muted `#8a8d93`, accent `#e0763a`, danger `#e5484d`, hairline `rgba(255,255,255,.08)`. Axis: body `#4fc1d9`, discipline `#d9c95a`, knowledge `#6f9fe0`, social `#dc85ad`, creativity `#a58fdb`, strategy `#3cc48f`.
- Fonts: Geist and Geist Mono (`geist` package) [R: package.json]. Mono is used for labels and numbers.
- Radii: container 16, control 12, chip 10, sheet 24. Cards: `--s1` with inset hairline. Spacing: hard-coded px, **no spacing tokens**.
- `prefers-reduced-motion` rule, accent `:focus-visible` outline, safe-area utilities. Icons: Phosphor.

**Codex redesign verdict: partly applied.**

| Item | Status |
|---|---|
| Dark + burnt-orange accent | Applied [O] |
| Mono labels/numbers | Applied on tabs [O]; large Stats values not mono-heavy |
| Segmented progress bars | Applied (Goals, Learn, quest card) |
| Notched cards | **Not applied** (no clip-path/notch in src, grep) |
| XP bar | **Not applied** (Today comment: omitted; an `rpgEngine.js` computes level/XP but nothing renders it, per grep) |
| Radar stats | Present but **stale**: RadarChart hard-codes old colours (#c1442c, #4a7ba6, #d99a2b, #4f8a5f), 7.5px labels clipped at 390px ("TRATEGY", "DISCIPL", "ATIVITY") [R, O] |
| Legacy leftovers | `AXIS_COLORS` in App.jsx, splash `#1c1916`, `theme-color #1c1916` in index.html, ceremony hard-codes, `#f7f3ec` in radar stroke |
| Form controls | Native white inputs/selects in New goal and AI settings do not follow the dark system [O] |

## 4. Screenshot index

Relative paths; each has a `--full` twin.

**fresh/**: [first run, Jarvis setup gate](screens/fresh/01-first-run-jarvis-api-setup.png), [onboarding chat (error banner from mock)](screens/fresh/02-onboarding-jarvis-chat.png).

**minimal/**: [today](screens/minimal/tab-today.png), [stats](screens/minimal/tab-stats.png), [learn](screens/minimal/tab-learn.png), [goals](screens/minimal/tab-goals.png), [audits](screens/minimal/tab-audits.png), [jarvis no key](screens/minimal/jarvis-no-key.png), settings: [ai](screens/minimal/settings-ai.png), [data](screens/minimal/settings-data.png), [memory](screens/minimal/settings-memory.png), [notifications](screens/minimal/settings-notifications.png), [appearance](screens/minimal/settings-appearance.png).

**sample/**: [landing](screens/sample/landing-after-load.png), [today](screens/sample/tab-today.png), [stats](screens/sample/tab-stats.png), [learn](screens/sample/tab-learn.png), [goals](screens/sample/tab-goals.png), [audits](screens/sample/tab-audits.png); sheets: [habit](screens/sample/sheet-today-habit-detail.png), [log evidence](screens/sample/sheet-today-log-evidence.png), [axis](screens/sample/sheet-stats-axis-detail.png), [new topic](screens/sample/sheet-learn-new-topic.png), [topic detail](screens/sample/sheet-learn-topic-detail.png), [new goal](screens/sample/sheet-goals-new-goal.png), [goal detail](screens/sample/sheet-goals-goal-detail.png), [finding](screens/sample/sheet-audits-finding-detail.png); audits filters: [resolved](screens/sample/audits-filter-resolved.png), [domain](screens/sample/audits-filter-domain.png); jarvis: [setup](screens/sample/jarvis-01-api-setup.png), [home](screens/sample/jarvis-02-home.png), [history](screens/sample/sheet-jarvis-history.png), [mode](screens/sample/sheet-jarvis-mode.png), [slash palette](screens/sample/sheet-jarvis-attach.png); settings: [ai](screens/sample/settings-ai.png), [data](screens/sample/settings-data.png), [memory](screens/sample/settings-memory.png), [notifications](screens/sample/settings-notifications.png), [appearance](screens/sample/settings-appearance.png).

**Not captured**: level-up ceremony, proof-fear check-in, completion feedback, loading splash, error boundary, goal edit/evidence/delete sheets, settings ConfirmDialogs, Jarvis proposal cards / review sheet / plan board / real chat replies, dev pages (unreachable). Reasons: needed state or a real AI reply that the mock could not provide, or no route.

## 5. Flags

**Bugs / looks wrong (observed)**
1. **Duplicate Today rows**: with seeded habits, most appear twice (only "Morning workout" once) [O]. This also triggers the heavy-day strip. Cause not verified (possibly double occurrence generation) [U]. May be seed-specific.
2. **Stats shows 0 on every axis** with the log-only fixture, although calling `computeAllStats` by hand gives non-zero values [O]. After seeding `habit.completed` facts, values appear. Cause not verified [U]. This corrects an earlier INVENTORY.md note about falling back to the legacy engine.
3. **Radar chart**: near-degenerate polygon at low values, clipped labels, stale colours, "+0" deltas (snapshot-based).
4. **Jarvis header truncates** "History"/"New chat" at 390px [O].
5. **Ask Jarvis pill overlaps** content (end of Today list, main-quest card) and the Jarvis setup "Test connection" area sits right above the tab bar [O].
6. **API key is in-memory in browsers** (`src/native/secureStorage.js` uses a `Map`), so the Jarvis gate reappears after every reload on web; only Capacitor persists it [R].
7. Native white form controls on a dark UI [O].

**Unfinished / stubbed**
- Audits Domain filter (stub message).
- Settings: static Theme and Reduce-motion rows, "Check for updates" with no handler, hard-coded "Recent errors 0" and "Version 1.5.0", inert notification Preview buttons [R].
- Today XP: intentionally omitted.
- Skip / missing reason use `window.prompt`; delete-memories uses `window.confirm` (not styled, inconsistent with ConfirmDialog) [R].

**Duplicates / overlap**
- "Ask Jarvis" appears as the floating pill plus empty-state buttons on Today, Goals and Audits, plus per-sheet actions (habit, axis, goal, finding, topic).
- Evidence appears in Today (Log evidence), Goal "Based on..." sheet, Jarvis recent activity, and Jarvis Capture mode.
- Learn topics and Goals both use 10-segment bar cards with near-identical layouts.
- Settings Notifications "Preview" mocks a Jarvis suggestion.

**Unreachable from nav**
- Components with no importer: BookTracker, ArchetypeCompiler, InsightsInbox, SundayReflection, ProfileTab, StatHistoryModal, HabitRoadmapEditor, EvidencePrompt, PrimitivesDevPage, TokensDevPage. Books are therefore not usable from the UI.
- Overlay-only (no nav path by design): level-up, check-in, completion feedback.
- Onboarding shows no tab bar and has no skip path visible in the screenshots [O].
