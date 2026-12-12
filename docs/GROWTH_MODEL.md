# Actions — Growth Model v2 (how each attribute moves)

> Status: draft for your approval, 12 Dec 2026. Companion to `ROADMAP_POLISH.md`.
> Goal: a model users can **believe and trust** because every number can be explained, can't be farmed, never punishes, and compares you only with yourself.
> Citations are from memory. **Verify each before quoting any of them in user-facing copy.**

---

## 0. The one-paragraph version

Every action a user records becomes **evidence**. Evidence sits on one simple **ladder** (Show up → Record → Reflect → Apply/Produce → Result), and each rung is worth more points. Points are **capped per day** so trivial ticks can't be farmed. Each attribute keeps a **lifetime** total that never goes down, plus a **momentum** word (Building / Steady / Resting) that compares this week with the user's *own* recent baseline. Every attribute screen shows **what moved it and why**, and the user can remove any entry. There is **no 0–99 score, no rank, no streak, no comparison with other people**. Rhythm (the hidden Discipline engine) never adds points; it only shapes coaching.

---

## 1. Reality check: what the code does today

Read from `src/core/baselineEngine.js`, `evidenceScores.js` and the five engines.

| # | Finding | Why it matters for trust |
|---|---|---|
| 1 | **Lifetime counts every event as 1.** A habit tick, a finished piece and a milestone are all worth the same. | Tiny habits can out-score real work. A user will notice. |
| 2 | **The 0–99 "scores" can't be computed for most attributes.** The Expo app only creates facts of type `body.*`. The Strategy, Creativity and Social engines read fact types (`strategy.decision.logged`, `creativity.work.logged`, `social.interaction`…) that nothing in the app writes. Scores also need ≥80% signal coverage. | Three of five attributes can never show a score. |
| 3 | **Strategy invents a baseline.** With decisions but no reviews, outcome accuracy defaults to 50. | A fabricated number is exactly what destroys trust. |
| 4 | **Vitality uses arbitrary caps.** Steps are scored against 10,000 (and Health Connect is gone, so there is no step source); sleep is scored `hours/8`, so 7 hours = 87; training is `days/3`. | Looks scientific, isn't. |
| 5 | **Social averages an opaque per-event "score".** More interactions don't raise it. | Rewards nothing and explains nothing. |
| 6 | **Strategy has "financial", "risk", "leadership" signals** with no way to produce them. | Dead weight; dilutes the definition of Clarity. |
| 7 | **Momentum is solid.** Weekly weighted counts versus a smoothed personal baseline, with spread, calibration states and rest/pause handling. New habits are held out until they have 5 active days. | Keep this. Only the unit changes (counts → points). |
| 8 | **The Knowledge engine is the best design in the repo.** Evidence ladder, weights by evidence strength, built-in anti-gaming ("books alone ≠ knowledge"). | Use it as the template for every attribute. |

**What this means:** the app's real strength is *lifetime + momentum from habits and attributed evidence*. The 0–99 score layer is aspirational. Don't ship it in v1.

---

## 2. Trust principles (the contract with the user)

1. **Evidence, not claims.** Every point traces to a record the user can open.
2. **One ladder everywhere.** The same five rungs apply to every attribute, so the user only learns one rule.
3. **Can't be farmed.** Daily caps, and tick-only evidence is capped lower than recorded evidence (Goodhart's law: when a measure becomes a target it stops being a good measure).
4. **Lifetime never goes down.** Time and inactivity never subtract. Only the user can remove an entry (a retraction), and it is shown in a corrections list.
5. **Compare to yourself only.** Momentum uses your own baseline. No leaderboards, no global averages, no "top X%".
6. **Rest counts, unknown ≠ missed.** Rest days are valid evidence for Vitality and are excused everywhere else.
7. **Show the work.** Every attribute shows "what moved this week" with points and reasons, plus a one-screen "How it works".
8. **No invented numbers.** If there isn't enough evidence, say "Not enough yet", never a default.
9. **Honest confidence.** Early estimates are labelled as early (this mirrors how rating systems like Glicko track uncertainty).
10. **Independent axes.** No hidden cross-effects between attributes. Rhythm shapes coaching, not points.
11. **Versioned.** The model has a name and date (GM-2). Changes are announced and never silently rewrite history.

---

## 3. The evidence ladder (applies to every attribute)

| Rung | Name | Meaning | Points |
|---|---|---|---|
| L1 | **Show up** | A check-in or tick: "I did it." | 1 |
| L2 | **Record** | Logged with real detail (duration, sets, a sentence). | 2 |
| L3 | **Reflect** | Explained, reviewed, planned or recalled in the user's own words. | 3 |
| L4 | **Apply / Produce** | Used it for real, or finished and shipped a thing. | 4 |
| L5 | **Result** | A measured or observed outcome (a PR, a verified result, a reviewed decision, feedback). | 5 |

**Rules**
- **Daily cap:** at most **6 points per attribute per day** count.
- **Tick cap:** **tick-only (L1)** evidence counts at most **3 points per attribute per day**. Reaching 6 needs recorded or reflected evidence.
- **Same kind, 3 times a day:** the same kind of event counts up to 3 times a day.
- **One event, one primary attribute.** The user can choose a split on purpose; the app never splits automatically.
- **Tiny version = full version for L1.** Consistency beats volume, so doing the tiny version on a bad day earns the same point as the full one.
- **Minimum for "recorded":** for example a workout needs ≥10 minutes or ≥3 sets; a practice session needs ≥10 minutes.
- **Dedupe:** the same occurrence, session or note never counts twice.

**Momentum:** exactly the existing algorithm (weekly baseline, spread, z ≥ +1 Building, z ≤ −1 Resting, calibration states, rest/pause handling), but the weekly unit becomes **points** instead of item counts.

**Evidence mix (replaces the score):** each attribute shows a thin segmented bar of the last 28 days, split by rung ("showing up / recording / reflecting / applying / results"). It's not a grade; it just shows depth and can prompt a gentle nudge ("mostly showing up, so try one reflection this week").

---

## 4. Attribute by attribute

Each section: definition, what counts, points, caps and guards, inspiration, and what the user sees.

### 4.1 Vitality (`body`)
**Definition:** Care for physical energy and health through movement, strength, recovery and sustainable routines.

| Event | Rung | Points | Notes |
|---|---|---|---|
| Movement habit ticked (walk, stretch…) | L1 | 1 | Tiny version counts the same. |
| Workout logged (≥10 min or ≥3 sets) | L2 | 2 | Per-set data from Train. |
| Progression: a lift, reps or time beats the last comparable session | L5 | +2 bonus | Max once per exercise per week. |
| Sleep logged for the night | L2 | 1 | Any duration. We don't grade the hours. Max 1 per night. |
| **Rest day chosen on purpose** | L3 | 1 | Max 2 per week. **Rest counts.** |
| Food logged (a day with ≥2 entries) | L1 | 1 | **Showing up only. Never nutrient numbers or targets.** |
| Water | — | 0 | Too easy to game; lives in Records only. |

**Guards:** no step-count scoring (no data source, arbitrary threshold). No calorie, weight or "target hit" credit, ever. No points for hitting calorie numbers means the app never rewards restriction.
**Inspiration:** WHO adult activity guidelines (roughly 150–300 min moderate activity per week and muscle-strengthening on ≥2 days) as an optional gentle weekly guide on Train, not as scoring; progressive overload (training principle); Apple's Activity rings for simple closable goals; Skyrim-style "you improve by doing".
**User sees:** weekly movement, rest chosen, sleep logged, progression; optional "weekly guide" ring on Train.

### 4.2 Intellect (`knowledge`)
**Definition:** Learn, understand, and apply ideas.
Direct adoption of the existing Knowledge engine's ladder (which already encodes "consumption is weak evidence").

| Event | Rung | Points | Notes |
|---|---|---|---|
| Learning practice session (≥10 min) | L1/L2 | 1 | Exposure counts as weak evidence; max 2 per day. |
| Book progress | L1 | 1 | Max 1 per day. |
| **Explained in own words** (learning captured with explanation) | L3 | 3 | Feynman-style. |
| **Recall check passed** (after 1, 3, 7, 21 days) | L3 | 3 | Spaced retrieval. |
| **Connected** to another learning | L3 | 3 | Synthesis. |
| **Applied** (personal application written) | L4 | 4 | |
| **Observed impact** (what changed in real life) | L5 | 5 | |

**Guards:** "10 books with zero learnings" stays low; exposure can never exceed 2 pts/day. A recall check only appears for something the user captured.
**Inspiration:** retrieval practice / testing effect (Roediger & Karpicke), spacing effect (Cepeda et al.), *Make It Stick* (Brown, Roediger & McDaniel), Bloom's taxonomy (remember → understand → apply), the Feynman technique.
**User sees:** topics with next recall due, an "apply it" prompt, and the evidence mix leaning toward depth over time.

### 4.3 Clarity (`strategy`)
**Definition:** Decide, plan, and reflect on what matters.
This replaces the Strategy engine's arbitrary "financial / risk / leadership" signals.

| Event | Rung | Points | Notes |
|---|---|---|---|
| Chose today's priority ("Plan the day" tiny version) | L1 | 1 | |
| Goal or chapter defined with a next step | L2 | 2 | |
| **Decision logged** (what, why, expected outcome, review date) | L2 | 2 | Needs all four fields. |
| **Weekly review completed** | L3 | 3 | |
| Reflection written | L3 | 3 | |
| Pre-mortem before a big decision ("how could this fail?") | L3 | 3 | |
| **Milestone completed** | L4 | 4 | Must exist ≥24 h before completion; max one per goal per day. |
| **Decision reviewed** (outcome vs expectation, after its review date) | L4 | 4 | |
| Goal outcome observed / reviewed | L5 | 5 | |

**Guards:** **no defaulted "accuracy"**. If nothing has been reviewed, show "Not enough yet". A decision review only counts on or after its review date.
**Inspiration:** David Allen's weekly review (GTD), decision journals and *Thinking in Bets* (Annie Duke), pre-mortems (Gary Klein), calibration and forecasting (Tetlock's *Superforecasting*), Peter Drucker's *Managing Oneself*.
**User sees:** decisions due for review, a short weekly review, and over time "how your expectations compared with outcomes" (only once reviews exist).

### 4.4 Creation (`creativity`)
**Definition:** Practise creative work, make things, and bring them to completion.

| Event | Rung | Points | Notes |
|---|---|---|---|
| Practice session ≥10 min | L1 | 1 | +1 more if ≥45 min (L2). Max 2 per day. |
| Master copy / study of others' work | L2 | 2 | |
| Draft or work-in-progress saved (photo or note) | L2 | 2 | Process counts. |
| **Finished piece** | L4 | 4 | The strongest everyday evidence. |
| Shared with someone (optional) | +1 | +1 | On a finished piece only. Never required. |
| "What I'd change / what I learned" note after finishing | +1 | +1 | Reflection bonus. |
| Feedback received | L5 | 5 | Optional; logged by the user. |

**Guards:** no self-rated "quality" (self-ratings inflate and are meaningless to compare). Sharing is optional and never nagged. Finished pieces need a title and a date.
**Inspiration:** deliberate practice (Ericsson), *The Progress Principle* (Amabile & Kramer: small visible wins drive motivation), Austin Kleon's *Show Your Work*, Anne Lamott's "shitty first drafts" (drafts count), flow (Csikszentmihalyi).
**User sees:** practice minutes, drafts, finished pieces, with the "finished" count as the headline.

### 4.5 Connection (`social`)
**Definition:** Build meaningful relationships and contribute to other people and shared efforts.

| Event | Rung | Points | Notes |
|---|---|---|---|
| Check-in sent to someone | L1 | 1 | |
| Real conversation (call or in person, ≥10 min) | L2 | 2 | |
| Gratitude or appreciation expressed | L2 | 2 | |
| Reconnected with someone you hadn't spoken to in months | L3 | 3 | |
| Helped someone / contributed to a shared effort | L4 | 4 | |
| Difficult conversation handled / repair made | L4 | 4 | Rare; user-marked. |
| "What I noticed" reflection | +1 | +1 | Max once per day. |

**Privacy and guards:** **names are optional and off by default** (the user can tag a relationship type like "friend" or "colleague"). Local only. Never count people, never rank relationships, never suggest "you have too few friends". Same person, same day = one event.
**Inspiration:** the Harvard Study of Adult Development (Waldinger & Schulz, *The Good Life*: relationship quality matters), Gottman's "bids for connection", Granovetter's weak ties and the research on small interactions with acquaintances (Sandstrom & Dunn), dormant-ties research (Levin, Walter & Murnighan), gratitude interventions (Seligman et al.), Adam Grant's *Give and Take*.
**User sees:** quality over quantity: conversations, reconnections and contributions, with a gentle "who's been on your mind?" prompt (never a guilt prompt).

### 4.6 Rhythm (hidden Discipline)
**Definition:** The quiet engine that tracks how reliably intention becomes action.
- **Adds no points to anything.** Never shown as a number, label or rank.
- **Inputs:** habit completions vs expected (unknown ≠ missed, rest/excused excluded).
- **Outputs (behaviour only):** nudges (see `ROADMAP_POLISH.md` §4.5), recap sentences ("showed up 5 of 7 planned days"), reminder-time suggestions, and confidence weighting for calibration.

---

## 5. How the user sees and trusts it

**Progress screen** (per attribute): lifetime points · momentum word · evidence mix bar · "What moved this week".
**Attribute detail:** a ledger of the last 7–28 days, each line showing *date · what you did · rung · points*, with **Remove** on every line.
**"How it works":** one screen: the ladder, the daily cap, "rest counts", "we never compare you with anyone", model version.
**"Show the math" toggle:** reveals the caps and exactly which events were counted or capped today.
**Calibration language:** Calibrating ("Learning your normal · day 3 of 7"), Provisional (label as **Early estimate**), then Calibrated. No momentum word before the first state ends.
**Weekly recap:** factual lines only. Examples: "Vitality: 3 workouts, 1 progression, 1 rest day chosen." "Clarity: 1 decision reviewed."
**Feels-off loop (testers):** one tap on Progress ("Does this feel right?"). In beta this is collected through tester interviews, not analytics, since there is no analytics by default.

---

## 6. What the system *does* with it (the loop)

A "system" is a loop, not a dashboard:

**Plan (Clarity) → Act (habits, Train, Fuel, practice) → Record (evidence) → Measure (momentum, evidence mix) → Reflect (weekly recap, review) → Adjust (nudges, tiny versions, fewer habits) → back to Plan.**

(This is the classic plan-do-check-act cycle, and the "systems over goals" idea popularised by James Clear and Scott Adams.) Rhythm and the evidence mix feed the **Adjust** step through suggestions only; the app never changes habits on its own.

Extra nudge hooks from this model (added to the catalogue):
- **N11 Depth:** evidence mix is mostly L1 for 3 weeks → "Try one reflection this week?"
- **N12 Review due:** a decision has reached its review date → "Look back at 'switch teams'?"
- **N13 Recall due:** a spaced recall check is due.
- **N14 Rest counted:** after a deliberately chosen rest day → "Rest counted. Recovery is part of Vitality."

---

## 7. Where inspiration came from (and what we *didn't* copy)

| Source | Taken | Not taken |
|---|---|---|
| **Skyrim / RPG "learn by doing"** | Skills grow because you use them | XP farming |
| **Habitica** | Stats and a sense of character | Health-point loss for misses; trivial-task farming |
| **Duolingo** | Frictionless daily loop | Streak anxiety |
| **Apple Activity rings** | Simple, closable goals | One-size-fits-all targets |
| **Oura / Whoop** | Personal baseline; showing the contributors behind a number | Opaque composite scores |
| **Glicko / Elo ratings** | Honest uncertainty ("early estimate") | Ranking people against each other |
| **Strava** | Sharing progress | Comparison and segments |
| **GTD / decision journals / pre-mortems** | Reflection as evidence | Heavy productivity systems |
| **Behavior-design books** (Atomic Habits, Tiny Habits, etc.) | Tiny versions, cues, identity | Manipulative engagement loops |
| **Research on self-monitoring** (e.g. Harkin et al., 2016 meta-analysis) | Tracking progress helps goal attainment | — |

---

## 8. Implementation map

| Change | Where |
|---|---|
| Points table: `kind → rung → points`, daily cap, tick cap, same-kind cap | new `src/core/evidencePoints.ts` (pure, tested) |
| Lifetime + momentum use points instead of counts | `src/core/baselineEngine.js` (`weight` becomes points; keep algorithm) |
| Hide 0–99 scores from UI; keep engines for insights later | `src/db/growthOverview.ts`, `app/(tabs)/stats.tsx` |
| Remove default-50 outcome accuracy; remove financial/risk/leadership | `strategyEngine.js` |
| Remove 10k-steps and sleep/8h caps | `bodyEngine.js` (or retire it from the UI path) |
| Per-attribute evidence templates in the Log sheet (decision, conversation, finished piece, reflection, rest day) | `src/ui/QuickLogSheet.tsx` + new fact types |
| Rest day as Vitality evidence | settings `restDay` + points rule |
| Attribute detail: ledger, evidence mix bar, Remove, "How it works", "Show the math" | `app/(tabs)/stats.tsx` + new components |
| Model name/version (`GM-2`) stored and shown | `appMeta` + explainer |
| Property tests and persona simulations | `src/core/*.test.ts` |

**Data migration:** only your own data exists, so recompute lifetime under GM-2 and note "Model v2" in What's new.

---

## 9. Tests that prove it's trustworthy

**Invariants (property tests):**
- Lifetime never decreases except through an explicit removal.
- 30 days with no activity leaves lifetime unchanged and momentum "Resting", never red.
- Adding 10 trivial habits can never beat 3 days of recorded, reflected and applied evidence.
- No attribute can exceed 6 counted points in a day; tick-only never exceeds 3.
- "Unknown" never counts as missed. Rest days never count as inactivity.
- Removing an entry removes exactly its points and nothing else.
- No fabricated defaults: with no reviews, Clarity shows "Not enough yet".
- Fuel credit never depends on calories, weight or target values.

**Persona simulations** (extend the existing five synthetic profiles in `tests/e2e/synthetic-first-use.spec.js`):
- "Farmer" (many tiny habits) vs "Worker" (few deep entries): Worker must come out ahead on evidence mix.
- "Returner" (30 days off, then back): gentle welcome-back, no negative language.
- "Sparse logger": low volume still shows honest early-estimate states.
- "Overtrainer": daily cap prevents runaway Vitality points.

**Human check:** at beta, ask testers "Does your Progress feel like you?" for each attribute.

---

## 10. Open questions (my defaults in brackets)

1. Drop the 0–99 scores from v1 UI and show lifetime points + momentum + evidence mix instead? **[Yes]**
2. Does rest count as Vitality evidence (max 2/week)? **[Yes]**
3. Are optional per-attribute log templates (decision, conversation, finished piece, reflection) in scope for beta, or do habits + free-text evidence feed those attributes for now? **[Templates, optional, ship the three simplest first]**
4. Connection: names off by default, relationship-type tag only? **[Yes]**
5. Is the 6-point daily cap and 3-point tick cap OK, or should heavy days be able to count more? **[Keep; tune after beta]**
6. Should lifetime show as plain "evidence points", or a friendlier word? **[Plain: "evidence points"]**
