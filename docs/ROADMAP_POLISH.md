# Actions — Polish & Completion Roadmap

> Status: working draft, 12 Dec 2026. Written against the `actions-mobile/` Expo app in `Prithvi-ra-j/Actions-Tracker` (commit `a0a1977`).
> Guiding goal: **amazing UX with real value, the way Apple does it: fewer things, done superbly.**
> Everything below was checked against the repo unless marked **[unverified]**.

---

## 0. How to read this doc

- **Section 1** says where the app really stands (what the earlier task list got wrong or right).
- **Sections 2–3** lock decisions and names.
- **Sections 4–7** are the four designs we worked out: Rhythm + nudges, backup, Body, Progress/Recaps.
- **`GROWTH_MODEL.md`** (separate file) defines *how each attribute is impacted*: evidence ladder, points, daily caps, per-attribute rules, trust principles and tests. Phase 4 builds it.
- **Section 8** is the phase-by-phase roadmap (the thing to follow).
- **Section 9** is the screen inventory, re-prioritised.
- **Section 10** is the UX quality bar and device test checklist.
- **Section 11** is Ved & Audits (last).
- **Section 12** is **Later: release** (Play Console, testers, store assets).
- **Section 13** lists the open questions. **Section 14** lists references and data sources.

Effort sizes assume an AI coding agent writes most code and you review and test on your phone: **S** ≈ under a day, **M** ≈ 2–4 days, **L** ≈ 1–2 weeks. They are estimates, not promises. Calendar time depends on your hours per week.

---

## 1. Where the app really stands

### 1.1 Validated against the repo

| Earlier claim | Repo reality |
|---|---|
| "Five or six attributes?" (#2) | Settled in `PRODUCT.md`: six, with display names and old internal keys kept. Now superseded by decision D2 below (five visible + hidden Discipline). |
| Wedge: fitness-first? (#1) | `PRODUCT.md` already names the beachhead: *new professionals building a consistent exercise routine*. |
| "Body/NutriLift: none of this exists yet" (section D) | **Wrong.** Expo Phase 5 is done: food logs with six nutrients, targets, recents, weekly workout plans, exercise sessions, benchmark attempts, personal bests (`src/db/bodyTracking.ts`, `app/(tabs)/body.tsx`, 644 lines). Gaps are listed in section 6. |
| "Cue fields not collected" (#8) | Expo already has `cue` and `tinyVersion` (`app/habit-create.tsx`, shown on Today). No identity line found anywhere. |
| "5 active days / 4 weeks / 14 days → Resting" (#9) | First two match `ActionsTracker_Calibration_Design.md`. "14 days → Resting" does **not**: Resting is `z ≤ −1` against the user's own baseline. |
| Remove Health Connect (#12) | Not in Expo. Only in the web app (`src/database/db.js`, one migration test). Moot if the web app is frozen. |
| Backup (#14) | Only a JSON export exists. No restore, no automatic backup. Designed in section 5. |
| Legacy AI gateway (#11) | The web gateway source is being retired with the root app. Any already-deployed endpoint and its provider credentials still need to be disabled separately; do not port it into Expo. |
| Root lint crash (#15) | Resolved by retiring the root web package; Expo lint runs from `actions-mobile/`. |
| Privacy policy | Does not exist. |
| Real users (#22) | `PRODUCT.md`: human validation still unverified; only synthetic test profiles exist. |
| Notifications (#10) | Done/Snooze actions exist. No per-habit times, no quiet hours, firing after app close unverified. |

### 1.2 What is genuinely bad (for a UX-first product)

1. **Nothing is device-verified.** Every `PROGRESS.md` phase except Phase 5 is unchecked, plus the dev build and the production EAS build. Motion, scrolling and reduce-motion have never been seen on real hardware.
2. **"Full parity" scope (Phase 10).** Porting Audits, full Ved, memory and history into Expo before one outsider has used the app is the wrong order. Reordered in section 8.
3. **Navigation.** Four items (Progress, Chapters, Body, More). Habits, Recaps, Settings sit behind More. In the nav config, Today is not one of the four items. The bar also swaps its own items inside Body.
4. **Tiny text.** 44 uses of font size 9–11 (up to 8 per screen). Fails any large-text test.
5. **Touch targets.** `hitSlop` is used zero times. 29 places set `minHeight: 48`, but chips and icon buttons need a spot check against your own 48 dp rule.
6. **Level-up ceremony vs "no ranks".** Expo ships a level-up ceremony while the docs say "no scores, no titles while calibrating" and "never rank".
7. **Doc sprawl.** About a dozen planning docs at repo root, plus duplicate `UX_RULES.md` and `MIGRATION_ROADMAP.md` files that already contradict each other.
8. **Workout logging is thin.** `ExerciseEntry` is `{name, sets, reps, weight}`: one weight for all sets, free-text names, no exercise library. Real workout logging needs per-set data.
9. **Legacy gateway retirement.** The source is removed with the web app; verify its hosting deployment and credentials are disabled separately.

---

## 2. Decisions (locked unless marked default)

| # | Decision | Notes |
|---|---|---|
| D1 | **Product name: "Actions".** Android app ID `com.actionstracker.app` stays. | The ID cannot change after the first Play upload. Last cheap moment to decide. |
| D2 | **Five visible attributes + one hidden engine.** Visible: **Vitality, Intellect, Clarity, Creation, Connection.** Hidden: **Discipline** (consistency/Rhythm engine, never shown as number, label or rank). | Clarity replaces "Judgment" (your delegation; my pick). Internal keys unchanged: `body`, `knowledge`, `strategy`, `creativity`, `social`; `discipline` stays internal. |
| D3 | **Discipline is never displayed.** If a word ever appears it is "rhythm". | Section 4. |
| D4 | **Nudges are gentle suggestions only.** The app never changes your habits on its own. | Section 4. |
| D5 | **Body = the new NutriLift, inside Actions.** NutriLift is deleted; no data to migrate. | Section 6. |
| D6 | **India-first food database**, bundled offline, not US-first. | Section 6.3. |
| D7 | **Backup is automatic and invisible**; no manual export/restore flow. | Section 5. |
| D8 | **Ved and Audits are last.** Everything else has higher priority. | Section 11. |
| D9 | **Release steps live in "Later".** | Section 12. |
| D10 | Chapter = a season or theme that bundles goals, learning and habits *(default)*. | Needs your yes. |
| D11 | **Today** is the home screen's name *(default)*. | |
| D12 | New/Save button rule: entry points say "New X", commit buttons say "Save X" *(default)*. | |
| D13 | No titles/ranks. Keep a skippable **milestone moment** *(default)*. | |
| D14 | Dark theme only for launch; haptics on by default with a Settings toggle; automatic Lite motion on low-end phones; text minimum 12 pt *(defaults)*. | |
| D15 | Android only for now; free beta; no analytics (opt-in crash reports only) *(defaults)*. | |
| D16 | Web app frozen (security fixes only) *(default)*. | |
| D17 | Home-screen widget is **out** of beta *(default)*. | Needs native work in Expo. |
| D18 | Share cards: one **weekly recap story card**, app name small at the bottom *(default)*. | |
| D19 | **Growth Model v2 (GM-2):** one evidence ladder (Show up → Record → Reflect → Apply/Produce → Result, 1–5 points), 6-point daily cap per attribute, 3-point cap for tick-only evidence, lifetime never decreases, momentum vs your own baseline. | See `GROWTH_MODEL.md`. Pending your answers to its section 10. |
| D20 | **No 0–99 scores, no streaks, no rankings in the UI.** Show lifetime evidence points + momentum word + evidence-mix bar + "what moved this week". | Today only Vitality can produce a score; see GROWTH_MODEL §1. |
| D21 | **Rest counts** as Vitality evidence (max 2 per week); food credit is for logging only, never numbers. | |

---

## 3. Naming glossary (what to change)

| Problem | Where | Fix |
|---|---|---|
| Product name "Actions Tracker" | `app.json` (`name`), notification title in `src/native/notifications.ts`, README/docs | → "Actions". Keep slug/package ID. |
| Old attribute labels | `src/data/growthAreas.ts`: Body, Knowledge, Social, Creativity, Strategy (used in onboarding, habit-create, stats) | → Vitality, Intellect, Connection, Creation, Clarity. Remove `discipline` from the visible list. |
| "Body" is both an attribute and a tab | Nav + attribute list | Solved by Vitality. |
| Chapters / Goals / Learn / Learning | Nav says "Chapters"; kickers say "Chapters · Goals", "Chapters · Learning"; routes `goals`, `learn` | One definition (D10). User-facing copy never says a bare "Goals" tab. Routes may stay; keep a route↔label table in this doc. |
| Habit buttons: "New habit", "Add a habit", "Add habit" | `habits.tsx`, `today.tsx`, `habit-create.tsx` | "New habit" / "Save habit" (matches Goals' "New goal" / "Save goal"). |
| Home has three names | Code: Today; icon set: `dashboard`; prototype: Home | **Today.** Rename the icon key. |
| Audits vs Recaps | Both are routes; "Audit" sounds judgmental | Fold into Recaps; call the AI feature **Monthly look-back** (built last). |
| Version numbers | Web 1.5.0, Expo 1.0.0, Android workflow uses 4-part versions | One source of truth for the version. |
| Jarvis vs Ved | Expo says Ved; `api/jarvis.js` and docs say Jarvis | Rename when Ved is touched (last phase). |
| "Food & Fitness" vs Train/Fuel/Records | `PROGRESS.md` / docs | Use Train / Fuel / Records everywhere. |
| Debug screen shipping | `app/debug.tsx` ("Repository diagnostics") | Must not be reachable in release builds. |
| "Rest is part of discipline." | `today.tsx` empty state | Reword (e.g. "Rest is part of your rhythm.") since Discipline is hidden. |

**Guard against regressions:** add a small test that fails if "Actions Tracker" or the old attribute labels appear in user-facing strings, and move all user-facing strings into one copy file.

---

## 4. Rhythm engine (hidden Discipline) and the nudge system

### 4.1 What exists

`src/core/disciplineEngine.js` already says Discipline is *cross-cutting, not a domain*: it measures how reliably intention becomes action.

```
rate       = completed / (expected − excused − unknown)
confidence = known / expected
```

Invariants to keep: **unknown is never missed**; **rest and excused days are not misses**. Only the UI treated it as a sixth attribute.

### 4.2 What changes

- Hide `discipline` from every picker and from Progress. Keep the key for old data.
- Remap places that default to it: the "Plan the day" template (→ Clarity), the Goals default domain, the Quick Log default axis, the onboarding default selection.
- No outside users yet, so migrating your own data is free.
- Update the `PRODUCT.md` definition: Discipline = the quiet engine behind rhythm, never a score.
- The engine's outputs are **signals**, not a number the user sees:
  - `rate` over 7 / 28 days (with confidence)
  - habit load (active habits vs recent completions)
  - tiny-version share
  - time-of-day pattern per habit
  - "missed twice" flag per habit
  - return-after-gap flag

### 4.3 Where it surfaces (only as behaviour)

1. **Nudges** (below), as suggestions.
2. **Recap sentences:** factual, never graded ("You showed up 5 of your 7 planned days").
3. **Reminder timing:** suggest a better time when completions cluster elsewhere.
4. **Calibration confidence:** weights how soon other attributes leave "Learning your normal".

### 4.4 Psychology we are borrowing (and how)

Each entry says what we adapt. These are inspirations and **design inferences to validate with testers, not proven outcomes in this app.**

| Source | Idea | Adaptation in Actions |
|---|---|---|
| **Atomic Habits** (James Clear) | Make it obvious / attractive / easy / satisfying; two-minute rule; habit stacking; "never miss twice"; identity-based habits | Cue field + "after I…" stacking prompt; tiny version as first-class; nudge after one miss ("Missed once. Today is the day that counts."); identity line at onboarding (`I'm someone who…`) |
| **Tiny Habits** (BJ Fogg) | Behaviour = Motivation + Ability + Prompt; shrink the behaviour; anchor to an existing routine; celebrate immediately | When rate drops, suggest the **smaller version**, not more willpower; anchor moment as the cue; the completion moment (haptic + short line) *is* the celebration |
| **The Power of Habit** (Charles Duhigg) | Cue → routine → reward; keystone habits | Habit editor shows cue/routine/reward plainly; suggest one "keystone" habit to protect when the user is overloaded |
| **Good Habits, Bad Habits** (Wendy Wood) | Habits live in stable context; reduce friction | Nudge to fix time + place; flag habits with shifting times; suggest removing a step |
| **How to Change** (Katy Milkman) | Fresh-start effect (new week/month/birthday); temptation bundling | Offer a gentle "fresh start" prompt on Mondays/1st of month and after a gap; optional "pair it with something you enjoy" field |
| **Habit formation study** (Lally et al., 2010) | Median ~66 days to automaticity, wide range; missing one occasion did not materially hurt formation | Basis for "one miss is nothing" copy; **no streak counters** (days practised this month instead) |
| **Implementation intentions** (Gollwitzer) | "If X, then I'll Y" plans improve follow-through | Cue field is an if-then; nudge to add a cue to habits that have none |
| **Self-compassion research** (Kristin Neff; Breines & Chen, 2012) | Self-compassion after a lapse supports getting back on track, harshness does not | All nudge copy is kind and short; welcome-back screen has no counts |
| **"What-the-hell effect"** (Polivy & Herman) | One lapse can trigger abandoning the whole attempt | Why streaks are out, why "never miss twice" is framed as a restart, and why a missed day never shows red |
| **Self-Determination Theory** (Deci & Ryan) | Autonomy, competence, relatedness drive lasting motivation | Nudges are always dismissible suggestions (autonomy); tiny wins visible (competence); Connection attribute (relatedness) |
| **Mini Habits** (Stephen Guise) | Absurdly small targets build consistency | Tiny version must be small enough to do on a bad day |
| **Goal-gradient** (Kivetz et al., 2006) | Effort rises near a goal | Progress rings/bars near a milestone; never as a penalty |
| **Peak-end rule** (Kahneman) | People remember peaks and endings | Already in `UX_RULES.md`; invest in completion and day-complete moments |
| **Hooked** (Nir Eyal) | Variable rewards and manipulative loops | **Do not copy.** No variable rewards, no urgency, no streak-anxiety |

### 4.5 Nudge catalogue (v1)

Rules for every nudge:
- Max **one nudge per day**, shown on Today as a quiet card, never as a push notification.
- Never on a rest day or excused day.
- Always dismissible. "Not now" hides that nudge type for 14 days.
- **Suggestion only:** the primary button applies the change *after* the user taps it; nothing happens automatically.
- Copy: short, kind, plain. No guilt words (failed, behind, broke, lazy).
- Never mention numbers like "rate" or "score".

| # | Trigger (from engine signals) | Nudge | Primary action |
|---|---|---|---|
| N1 | Habit missed once, was done 3+ of last 7 | "Missed once is nothing. Today counts." | Open habit |
| N2 | Habit missed twice in a row | "Make it smaller today?" | Switch to tiny version for 7 days |
| N3 | Overall completion low over 14 days and ≥5 active habits | "That's a lot to carry. Keep your three that matter most?" | Pick keepers (others pause, not delete) |
| N4 | Habit has no cue | "When will you do this? Pick a moment." | Add cue |
| N5 | Habit completions cluster at a time ≠ reminder time | "You usually do this around 7:10. Move the reminder?" | Change time |
| N6 | Return after ≥3 days away | Welcome-back screen: no counts, one tiny action | Start with one habit |
| N7 | Monday / 1st of month | "Fresh week. Anything you'd like to start small?" | New habit / skip |
| N8 | Stable for 3+ weeks, high tiny-version share | "Ready to grow this one a little?" | Raise one habit one notch |
| N9 | Stable for 3+ weeks, no identity line set | "Who is this making you? Finish: 'I'm someone who…'" | Set identity line |
| N10 | Habit consistently done at a fixed time, none stacked | "Stack something small right after it?" | Add stacked habit |

**Guardrail on Fuel:** no nudge ever references calories, weight or targets.

---

## 5. Backup (automatic, invisible, restorable)

Goal: users never think about backup, and a reinstall or new phone restores their data in one tap. **No manual export/restore flow** (D7). Schema-version handling is kept minimal on purpose (no outside users yet).

### 5.1 Design (the most optimised approach we settled on)

1. **Snapshot, don't back up the live database.** A live SQLite file can be mid-write when Android copies it. Create a consistent single-file copy with `VACUUM INTO` into a dedicated folder: `<documentDirectory>/backup/actions-snapshot.db` (written to a temp name, then renamed).
2. **When to snapshot:** debounce ~60 s after the last write, and when the app goes to the background, **only if something changed** since the last snapshot. Skip if nothing is dirty. Keep the last **3** snapshots locally; Android uploads the newest.
3. **Android Auto Backup is pointed at the snapshot folder only.** Exclude the live database and secrets:
   - Android 12+: `android:dataExtractionRules`
     ```xml
     <data-extraction-rules>
       <cloud-backup><include domain="file" path="backup/"/></cloud-backup>
       <device-transfer><include domain="file" path="backup/"/></device-transfer>
     </data-extraction-rules>
     ```
   - Android 11 and below: `android:fullBackupContent`
     ```xml
     <full-backup-content><include domain="file" path="backup/"/></full-backup-content>
     ```
   - Secrets (AI key in secure store) are never in the snapshot folder. After restore the user re-enters them.
   - Expo needs a small **config plugin** to add these rules. I believe Expo defaults `android.allowBackup` to true. **Check the built manifest.**
4. **Restore on first launch.** If the live database is empty *and* a snapshot exists: one screen, "Welcome back. Restore your data from 10 Dec?" Primary button restores; quiet button starts fresh. **Never overwrite a non-empty database.** Before restoring: `PRAGMA integrity_check` on the snapshot; refuse only if it comes from a *newer* app version than the installed one; otherwise run the app's normal migrations.
5. **One read-only row in Settings:** "Backup: automatic · last saved 09:14."
6. **Trim only what's rebuildable.** `statSnapshots` may be derivable from `facts`/`logs`. **Verify a rebuild path before excluding it**; otherwise keep it. Data is a few MB at most, so size is not the problem; consistency and restore are.
7. **Size guard:** Auto Backup is capped at about 25 MB per app. Log a warning above ~20 MB.

### 5.2 Honest limits

- Needs the user's **Google backup turned on**.
- Runs on Android's schedule, not instantly.
- Android-to-Android only. Drive appData would remove these limits and is a later option.
- Clearing app data also removes local snapshots.

### 5.3 How to test it (on your phone)

1. Use the app, create data, background it (snapshot is written).
2. `adb shell bmgr backupnow com.actionstracker.app`
3. Uninstall, reinstall. First launch should offer restore.
4. Repeat with Google backup turned off: no restore offer, no crash.
5. Corrupt a snapshot on purpose: restore must refuse gracefully.

---

## 6. Body: the new NutriLift, inside Actions

### 6.1 What exists today

Train supports per-set strength and bodyweight logging, cardio time/distance, a searchable curated movement list with recents, active session timing, a rest timer, starter templates, weekly routines, workout editing, and recorded lift bests.

Fuel supports manual food logging for six nutrients, optional self-chosen targets, hide-numbers mode, recent and saved meal reuse, water/sleep entries, and food-entry removal. Selecting a recent or saved food prefills its previously entered serving and nutrition values. Curated Indian food suggestions are names only.

### 6.2 Gaps, in build order

**Train**
1. A separate workout detail/summary view and personal-best history are still outstanding; current entries can be edited in the session list.
2. User-created, reusable workout programs are not yet supported; current weekly routines and starter templates are the available planning tools.

**Fuel**
1. Nutrition lookup remains manual: do not bundle a third-party dataset until its redistribution terms are verified. Recipes and serving sizes can vary, so never invent values for the name-only suggestions.
2. A separate reusable custom-food library and serving-unit helpers (for example roti/katori/glass and raw/cooked distinctions) are still outstanding.
3. Barcode scanning and packaged-food lookup remain later work, after dataset licensing and India coverage are assessed.

**Records / quick-log tiles**
1. Personal-best history and richer weekly Train/Fuel summaries remain future work; water and sleep entry are already available in Fuel.

### 6.3 India-first food database

**Why not a US database:** your users eat roti, dal, sabzi, idli, dosa, paneer, curd, poha and so on. A US database means wrong foods and wrong portions.

**Source layers (in priority order):**

1. **Indian Nutrient Databank (INDB)** *(primary).* Open-access dataset from Anuvaad Solutions and the University of Edinburgh with **1,095 raw food items and 1,014 recipes** (breads, mains, curries, desserts), built mostly on IFCT 2017 with gaps filled from UK/US tables. It includes serving sizes. Per the authors it lacks packaged foods and many regional dishes. Analysis code and files are on GitHub (`lindsayjaacks/Indian-Nutrient-Databank-INDB`) and an Excel file is on the Anuvaad site. **I couldn't open the repo to read its licence file. Verify the licence before bundling and keep the attribution.**
2. **IFCT 2017** (ICMR-National Institute of Nutrition) *(underlying raw data).* 528 key foods, 151 components. **Values are for raw foods (eggs excepted) and it has no cooked composite dishes** such as chapati or curries. NIN's copyright page encourages use and allows personal reproduction with acknowledgment; the rest of the sentence was cut off in my copy, so **email NIN (nin@ap.nic.in / ifct2017@gmail.com) to confirm app use before bundling** and cite: *Longvah T, Ananthan R, Bhaskarachary K, Venkaiah K. Indian Food Composition Tables 2017. NIN-ICMR, Hyderabad.*
3. **Packaged foods and supplements** *(after beta).* Options to evaluate **[unverified]**: Open Food Facts (check India coverage and its database licence terms), a public Indian packaged-foods dataset compiled from labels (licence unknown). Whey/protein powders: user scans/enters the label once via custom foods.
4. **USDA/other** only as a fallback for gaps, never the default.

**Raw vs cooked is the big trap.** IFCT values are raw; people log cooked portions. Prefer INDB recipes and mark each entry **raw / cooked**; for raw ingredients, show a "raw weight" label so a 100 g of cooked rice isn't logged as 100 g of raw rice.

**Household measures (India-specific):** katori (small bowl), roti/phulka (count), glass, cup, tbsp/tsp, ladle. Every food gets a default serving and 1–3 alternates; the picker remembers the last one used.

**Search UX (Apple-feel):**
- Fast, offline, as-you-type, typo-tolerant.
- **Alias and local-name matching** ("roti / chapati / phulka", "dahi / curd", "paneer / cottage cheese", Hinglish spellings). Candidate approach: SQLite FTS5 over name + aliases **[verify FTS5 is available in the bundled expo-sqlite]**.
- Ranking: your recents → your saved meals → frequency in your history → database.
- Empty search shows recents and saved meals, never a blank screen.
- "Can't find it?" always offers **Create food** in one tap.

**Data pipeline (reproducible):**
- `scripts/build-food-db.ts` converts source files into `assets/food.db` (read-only, **shipped with the app, not in the user DB, not in backups**, because it's rebuildable).
- Table sketch: `foods(id, name, local_name, aliases, category, form[raw|cooked|packaged], per100g_{calories,protein,carbs,fat,fiber,sodium}, default_serving, servings[], source, source_version)`.
- Keep `source` and `source_version` on every row for attribution. Add an **About & licences** screen listing sources.
- Provide a data-quality report: missing nutrients, outliers (e.g. kcal inconsistent with macros), duplicates.

**Data caveat shown to users once:** "Values are estimates from public Indian food tables. Home cooking varies."

### 6.4 Safe wording and behaviour (never-shame, food edition)

- **No default calorie deficit**, no weight-loss goal presets, no red numbers, no "over/under" language. Targets are optional and described neutrally.
- **Vitality credit is for logging and showing up, not for hitting numbers**, so the app never rewards restriction.
- Notifications, nudges, recaps and share cards **never include calories or weight** by default.
- Optional **"Hide numbers"** mode for Fuel (log meals without seeing totals).
- A short safe-use note ("Not medical advice") lives in Settings and first Fuel use, with care around disordered eating. If the user sets very aggressive targets, show a gentle note, not a block.

---

## 7. Progress, Recaps, You

- **Progress:** five attributes (pentagon radar or simple bars, see open question Q3). Per attribute: **lifetime evidence points** (never decrease) + momentum word (Building / Steady / Resting) + **evidence-mix bar** + "what moved this week" (see `GROWTH_MODEL.md`). No 0–99 scores. Calibrating state: "Learning your normal · day 3 of 7", no scores.
- **Coverage is optional**, never a rank; users can turn attributes off without losing history.
- **Recaps:** weekly (story card, shareable) and monthly (replaces Audits' non-AI parts). Factual sentences only; Rhythm feeds a line like "You showed up 5 of 7 planned days".
- **You:** edit profile, **identity line** ("I'm someone who…"), appearance & motion, about & licences, help.
- **Evidence log:** simple list of entries with view/edit/delete.
- **Milestone moment** (skippable) replaces the level-up ceremony: no level numbers, no titles.

---

## 8. Phase-by-phase roadmap

Order is deliberate: **decisions → names → core loop on a real phone → data safety → Rhythm → Body → Progress/Recaps → reminders/settings → hardening → Ved & Audits.** Release is in "Later" (section 12).

### Phase 0: Lock decisions *(S, 1 day, no code)*
- [ ] Confirm D10 (Chapter), D11 (Today), D12 (button rule), D13 (no titles).
- [ ] Add this doc and a short `GLOSSARY.md` to the repo; delete or mark superseded the duplicate `UX_RULES.md` / `MIGRATION_ROADMAP.md` copies and stale root planning docs.
- [ ] Update `PRODUCT.md`: five visible attributes + hidden Discipline; Clarity definition (make considered decisions, plan, reflect).
- [ ] Reorder `PROGRESS.md` Phase 10 so Ved/Audits come last.
- **Exit:** one glossary, one roadmap, no contradictions.

### Phase 1: Naming & foundations sweep *(M, 2–3 days)*
- [ ] Move user-facing strings into one copy file; apply section 3 fixes (name, attribute labels, button rule, Today, kickers, notification title).
- [ ] Hide `discipline` from pickers and Progress; remap defaults (template, goal domain, Quick Log axis, onboarding default).
- [ ] Add regression test for banned strings.
- [ ] Fix root lint (ignore `actions-mobile/**`); add `lint`, `typecheck`, `test` for `actions-mobile` to CI.
- [ ] **Lock or delete `api/jarvis.js`** (30 min): at minimum add auth, a rate limit, a model allow-list and a `max_tokens` cap.
- [ ] Single version source of truth; make `app/debug.tsx` unreachable in release builds.
- **Exit:** `npm run lint`, `typecheck`, `test` green in CI; no old labels anywhere.

### Phase 2: Core loop polish, on your phone *(L, ~1 week)*
Goal: **opening the app and completing a habit feels instant and calm.**
- [ ] Build and install a dev build on your phone (P0.2). Use it daily for a week.
- [ ] **Navigation:** Today reachable in one tap; decide where Habits lives (default: header link on Today); make Body's nav behaviour clear.
- [ ] **Type scale tokens:** minimum 12 pt; remove all 9–11 sizes; support large text.
- [ ] **Touch targets:** audit every chip/icon button against 48 dp; add `hitSlop`.
- [ ] **Reduce motion** honoured app-wide; add automatic Lite motion for low-end phones.
- [ ] **Six states** (empty, loading skeleton, error + retry, offline, first-time, all done) on every tab.
- [ ] Habit detail screen (30-day grid, cue, tiny version), edit habit, welcome-back, rest mode.
- [ ] Press scale and haptics per `UX_RULES.md` (the Pressable uses 0.95; rule says 0.97).
- [ ] Notification permission asked **after** the first habit with a reminder time, not at launch.
- [ ] Test scrolling on a budget Android (borrow one).
- **Exit (device-verified):** onboarding survives force-close; Today completes a habit in one swipe; reduce-motion and large text pass; reminders fire after the app is closed (Done and Snooze work).

### Phase 3: Backup *(M, 2–4 days)*
- [ ] Snapshot writer (`VACUUM INTO`, debounce, dirty flag, keep 3).
- [ ] Config plugin with backup rules (section 5.1).
- [ ] Restore-on-first-launch screen, integrity check, never-overwrite rule.
- [ ] Settings "Backup: automatic" row.
- [ ] Test with the section 5.3 procedure on your phone.
- **Exit:** uninstall/reinstall restores your data; Google-backup-off path is safe.

### Phase 4: Growth model v2, Rhythm engine & nudges *(L, ~1.5–2 weeks)*
**4A Growth model v2** (`GROWTH_MODEL.md`)
- [ ] Add `src/core/evidencePoints.ts` (kind → rung → points, daily cap, tick cap, same-kind cap); switch `baselineEngine.js` lifetime and momentum from counts to points (algorithm unchanged).
- [ ] Remove the default-50 outcome accuracy and the financial/risk/leadership signals; retire step-count and sleep/8h scoring; hide 0–99 scores from the UI.
- [ ] Attribute detail: ledger with **Remove**, evidence-mix bar, "What moved this week", "How it works", "Show the math"; store model version `GM-2`.
- [ ] Log sheet templates (decision, conversation, finished piece, reflection, rest day), simplest three first; rest day counts for Vitality.
- [ ] Property tests and persona simulations (farmer vs worker, returner, sparse logger, overtrainer).
**4B Rhythm and nudges**
- [ ] Engine signals (7/28-day rate with confidence, load, tiny share, time pattern, missed-twice, return-after-gap).
- [ ] Nudge scheduler: max one per day, rest-day aware, "not now" cooldown.
- [ ] Nudge card on Today; welcome-back (N6); identity line in onboarding and You.
- [ ] Habit editor: cue as if-then, stacking, tiny-version prompt.
- [ ] Recap sentences from Rhythm.
- [ ] Unit tests for each trigger; **simulate** 30 days of fake behaviour (including 30 days off) to confirm no nudge is shaming and nothing turns red.
- **Exit:** every nudge in 4.5 is tested; none auto-change habits.

### Phase 5: Body (Train → Fuel → Records) *(L, 3–4 weeks total)*
**5A Train** *(L)*
- [ ] Per-set data model + migration of existing sessions. Feed Vitality evidence per `GROWTH_MODEL.md` §4.1 (workout = 2, progression bonus, rest day, sleep logged, food logged = showing up only).
- [ ] Exercise library and picker, active workout screen, rest timer, summary, session detail, templates.
**5B Fuel & food database** *(L)*
- [ ] Confirm data licences (INDB repo licence; email NIN for IFCT).
- [ ] `scripts/build-food-db.ts` → `assets/food.db`; quality report.
- [ ] Search (aliases, ranking, recents), servings (katori/roti/glass), raw/cooked flag.
- [ ] Saved meals, custom foods, meal detail, targets (neutral wording), "Hide numbers".
- [ ] About & licences screen with attributions.
**5C Records and tiles** *(M)*
- [ ] Water and Sleep entry, personal best detail, weekly summaries.
- **Exit:** log a real day of Indian food in under a minute; log a full workout one-handed; no calorie words in recaps/nudges/shares.

### Phase 6: Progress, Recaps, You *(M–L, ~1–2 weeks)*
- [x] Five-attribute Progress with calm calibration copy, evidence mix, weekly movement, and "How it works" explainer. Legacy 0–99 scores are hidden; Growth Model v2 remains deferred.
- [x] Weekly recap story card + share; monthly recap and past recaps.
- [x] You screen, identity line, evidence log view/edit/delete, privacy/about/licences/help/feedback.
- [x] Skippable milestone moment remains in place without titles or ranks.
- **Exit:** Progress reads calm on day 1 and day 100; recap card looks good when shared.

### Phase 7: Reminders & Settings *(M, 2–4 days)*
- [ ] Per-habit reminder times, quiet hours, resync after reboot/time change.
- [ ] Android 12+ exact-alarm and battery-optimisation behaviour tested on device.
- [ ] Settings: appearance and motion, haptics, reminders, backup row, About & licences, Help & feedback, erase-everything (hold-to-confirm).
- **Exit:** reminders reliable across reboot; erase works and also clears snapshots.

### Phase 8: Hardening *(M, ~1 week)*
- [ ] Accessibility: TalkBack labels, large text, contrast, 48 dp targets, reduce motion.
- [ ] Performance: cold start to Today ≈ 1 s on a mid-range phone; 60 fps on the budget phone.
- [ ] Split `body.tsx` into components; test coverage on engines.
- [ ] Copy deck pass (voice: short, kind, plain), starter-habit library beyond six.
- [ ] Privacy policy draft; app icon and splash.
- **Exit:** full regression + device checklist (section 10) passes.

### Phase 9: Ved & Audits *(last; L)*
See section 11.

---

## 9. Screen inventory (re-prioritised)

**Tags:** **NOW** = needed for the core loop/beta · **BETA** = before testers · **LATER** = after beta · **CUT** = drop for v1. (Original P0/P1/P2 tags were revised.)

**A. Core loop:** Habit detail **NOW** · Edit habit with cue/tiny **NOW** · Welcome-back **NOW** · Rest mode **NOW** · All habits list **NOW** · Day-complete moment **BETA** · Evidence log + entry **BETA** · Reminder ask, notification with Done action **BETA** · Home-screen widget **CUT**

**B. Chapters:** Create / detail / edit steps **BETA** · Link habits **BETA** · Chapter-complete moment **LATER** · Archive **LATER** · Learning topics + practice log **BETA**

**C. Progress:** "How scores work" **BETA** · First-week report **BETA** · Pause/reset baseline **BETA** · Attribute history **LATER**

**D. Body:** Programs/workout builder **BETA** · Exercise picker **BETA** · Active workout + rest timer **BETA** · Summary + session detail **BETA** · Personal best detail **LATER** · Food search/add **BETA** · Meal detail **BETA** · Water / Sleep entry **BETA** · Custom foods + saved meals **BETA** · Barcode **LATER**

**E. Recaps:** Share card preview **BETA** · Monthly recap **BETA** · Past recaps **LATER**

**F. Ved:** Setup/API key, "what is sent", memories, history, offline/error **LATER** (hidden in release builds until built)

**G. You & Settings:** Edit profile + identity **BETA** · Reminder settings **BETA** · Backup row **BETA** · Erase everything **BETA** · Help/feedback **LATER** · About & licences **BETA** · Appearance & motion **BETA**

**H. System states:** Launch/recovery **NOW** · Empty state for every tab **NOW** · Inline errors / could-not-save **NOW** · Loading skeletons **BETA** · Permission-denied **BETA** · Migration progress **LATER** · What's new **LATER**

**I. Brand & store:** Final name = Actions (decided) · Icon + splash **BETA** · Store screenshots and privacy policy **see Later (section 12)**

Rough count: about 20 screens in NOW+BETA that matter for the first beta, the rest deferred.

### Original 24 open decisions: status

| # | Item | Status |
|---|---|---|
| 1 | Wedge | Decided: fitness-first (PRODUCT.md) |
| 2 | Attributes | Decided: 5 visible + hidden Discipline |
| 3 | Titles | Decided: no titles, milestone moment |
| 4 | Search vs Log | Log stays in the nav bar; no search in v1 |
| 5 | Monetisation | Deferred: free beta, decide later |
| 6 | Success metric | Share logging first piece of evidence; day-7 return; crashes |
| 7 | Which codebase | Expo; web frozen |
| 8 | Schema changes | Cue/tiny exist; add identity line, per-set workout data |
| 9 | Verify thresholds | Done: see section 1.1; keep as "starting points to validate" |
| 10 | Notifications | Phase 7 |
| 11 | AI gateway | Lock now (Phase 1); BYO key for Ved |
| 12 | Health Connect | Moot (web only) |
| 13 | NutriLift scope | Decided: section 6 |
| 14 | Backup format | Decided: section 5 |
| 15 | CI lint | Phase 1 |
| 16 | Accessibility | Phase 2 and 8 |
| 17 | Low-end Android | Phase 2 and 8 |
| 18 | Language/units | English; metric default; 12/24h follows system |
| 19 | Light theme | Dark only for launch |
| 20 | Copy deck | Phase 8 |
| 21 | Food/health wording | Section 6.4 |
| 22 | Real users | Later (release); start recruiting early |
| 23 | EAS/Play/data safety | Later (section 12) |
| 24 | Font/asset licences | About & licences screen (Phase 7); check Geist/Instrument Serif licences |

---

## 10. UX quality bar and device test checklist

### Principles (Apple-like for this app)
1. **Fewer things, done superbly.** If a feature isn't excellent by beta, hide it.
2. **Instant feedback:** visual response to any tap within 100 ms; optimistic updates; skeletons, never blank screens.
3. **One primary action per screen**, in the thumb zone.
4. **Calm voice:** short, kind, plain. Never shame, never red for missed days, no streaks, no rankings.
5. **Motion has meaning** and uses one token set (`theme/motion.ts`); respects reduce-motion.
6. **Spend the animation budget on four moments:** habit completion, day complete, milestone, first launch.

### Device checklist (run on your phone and a budget phone)
- [ ] Cold start to usable Today ≈ 1 s
- [ ] Complete a habit in one swipe; undo toast works
- [ ] Onboarding force-close/reopen survives
- [ ] Reduce-motion on: nothing slides; fades only
- [ ] Largest system text: nothing clips or overlaps
- [ ] Dark contrast and safe areas OK; keyboard never hides the focused input
- [ ] TalkBack reads every control sensibly
- [ ] Reminder fires with app closed; Done and Snooze work; survives reboot
- [ ] Backup: uninstall/reinstall restores (section 5.3)
- [ ] Log a real Indian meal in under a minute; log a workout one-handed
- [ ] 60 fps scrolling on the budget phone (Progress, Body)
- [ ] Airplane mode: everything except Ved still works

---

## 11. Ved & Audits (last)

- Hide Ved and Audits in release builds until ready (no "coming soon" screens).
- **Bring-your-own-key only.** Key lives in secure storage; never in backups.
- Plan the Expo Ved experience before implementation. The retired web gateway (`api/jarvis.js`) is not part of the future design.
- Audits become **Monthly look-back** inside Recaps: evidence-bounded, no judgment words.
- Ved scope when built: setup/API key, "what is sent" privacy screen, conversation, proposals with approval and undo, memory view/clear, history, offline/error states.
- Port order: P10.4 (rest of Body/You/recaps), P10.5 (reminders/backup), P10.6 (regression/a11y/device) **before** P10.2 (Audits) and P10.3 (Ved).

---

## 12. Later: release (Play Store)

Kept here as you asked. Nothing in this section blocks the phases above, except one lead-time item.

### 12.1 Account type decides your timeline
Google's rule for **new personal developer accounts** is: run a closed test before applying for production access, with at least 12 testers opted in continuously for the preceding 14 days. It applies to personal accounts created after 13 Nov 2023; organisation accounts and older personal accounts can go straight to production, but an organisation account needs a D-U-N-S number (which can take up to ~30 days). Internal testing does not count toward the requirement. For a new personal account, budget roughly **three weeks** from first closed-test upload to public launch. **Start recruiting 12+ testers well before you need them.**
Source: Google Play Console Help, "App testing requirements for new personal developer accounts."

### 12.2 Checklist
- [ ] Confirm your Play account type and creation date.
- [ ] Recruit 12–15 testers who will stay opted in for 14+ days (friends, colleagues, new-professional range).
- [ ] Production EAS build, signing key stored safely, Play Console app setup.
- [ ] Privacy policy (hosted URL) and the **Data safety form** (no analytics; data stays on device; opt-in crash reports only).
- [ ] Content rating, target audience, health-app declarations (Fuel/Train features; "not medical advice").
- [ ] Store listing: icon, feature graphic, 5–8 screenshots (Today, habit completion, Progress, Train, Fuel, Recap card), short and full description.
- [ ] Closed test → feedback → fix → apply for production.
- [ ] Pre-launch: confirm package ID `com.actionstracker.app` is final before the **first** upload.

### 12.3 Beta success metrics
- Share of new users who log a first piece of evidence
- Day-7 return rate
- Crash-free sessions
- Number of testers who complete a full day (habits + a meal or workout)

### 12.4 Monetisation (later)
Free beta. Decide pricing after beta feedback. Ved, when built, is bring-your-own-key.

---

## 13. Open questions

| # | Question | My default if you don't answer |
|---|---|---|
| Q1 | Confirm D10: Chapter = a season/theme that bundles goals, learning and habits? | Yes |
| Q2 | Does the data licence check pass (INDB repo licence, NIN permission for IFCT)? | Needs you to check; I couldn't read the repo's licence |
| Q3 | Pentagon radar or plain bars for five attributes? | Plain bars first; radar optional |
| Q4 | Hidden "Hide numbers" mode for Fuel in v1? | Yes |
| Q5 | Exercise library: bundle an open dataset or a curated ~150 list? | Curated list first |
| Q6 | Keep the "Quick log" free-text parser as the hero capture? | Yes, with a graceful fail state |
| Q7 | Play account: personal or organisation, and when created? | Assume personal, post Nov 2023 |

---

## 14. References and data sources

**Books and research (inspiration, adapted, not proven in this app)**
- James Clear, *Atomic Habits* (2018)
- BJ Fogg, *Tiny Habits* (2019)
- Charles Duhigg, *The Power of Habit* (2012)
- Wendy Wood, *Good Habits, Bad Habits* (2019)
- Katy Milkman, *How to Change* (2021); Dai, Milkman & Riis, "The Fresh Start Effect" (2014)
- Stephen Guise, *Mini Habits* (2013)
- Lally, van Jaarsveld, Potts & Wardle, "How are habits formed" (*European Journal of Social Psychology*, 2010)
- Gollwitzer, implementation intentions (1999)
- Neff, self-compassion; Breines & Chen (2012)
- Polivy & Herman, "what-the-hell effect"
- Deci & Ryan, Self-Determination Theory
- Kivetz, Urminsky & Zheng, "The Goal-Gradient Hypothesis Resurrected" (2006)
- Redelmeier & Kahneman, peak-end rule
- Nir Eyal, *Hooked* (2014): **what not to copy**

**Food data**
- Longvah T, Ananthan R, Bhaskarachary K, Venkaiah K. *Indian Food Composition Tables 2017.* ICMR-National Institute of Nutrition, Hyderabad.
- Vijayakumar A, Dubasi HB, Awasthi A, Jaacks LM. "Development of an Indian Food Composition Database." *Current Developments in Nutrition* 8(7), 2024 (the INDB).

**Repo pointers**
- `actions-mobile/PRODUCT.md`, `UX_RULES.md`, `PROGRESS.md`, `DECISIONS.md`
- `actions-mobile/src/core/disciplineEngine.js`, `calibration.ts`, `baselineEngine.js`
- `actions-mobile/src/db/bodyTracking.ts`, `schema.ts`, `sqlite.ts`
- `actions-mobile/src/data/growthAreas.ts`, `habitTemplates.ts`
- `actions-mobile/app/(tabs)/_layout.tsx`, `body.tsx`, `today.tsx`
- `api/jarvis.js`, `eslint.config.js`
