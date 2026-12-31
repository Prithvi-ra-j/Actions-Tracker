# UX_RULES.md — Actions app (Expo / React Native)

Read this before writing or changing ANY screen or component. These rules are the product. If a rule conflicts with a quick implementation, the rule wins.

**Priority:** MUST = never break. SHOULD = break only with a written reason in the commit.

**Every rule carries a tag:**
- **[STD]** = comes from a platform guideline, accessibility standard, or established research. Do not bend without asking the user.
- **[TUNED]** = a starting default chosen by judgment. Keep it consistent app-wide, but it is expected to be tuned by feel on a real phone. Change values in ONE place (theme/config), never per screen.

No document can prove a UX is good. Section 14 lists what must be measured, and section 15 lists what only a real device and real people can tell you.

---

## 0. Prime directive

This is a **native mobile app, not a website.** Every screen must feel like it was built for a thumb on glass.

### Banned (MUST NOT appear)
- Dropdowns / `<select>`-style pickers for short lists (use chips, segmented controls, or native pickers)
- Visible scrollbars, hover states, focus rings on touch, text-selection highlights on UI chrome
- Modal dialogs for things undo could handle
- Desktop idioms: Escape-to-close, right-click, tooltips, breadcrumbs
- Centered clusters of mixed-width buttons ("web toolbar" layout)
- Spinners on blank screens, or any blank/white flash
- Raw HTML-style disclosure triangles; use a custom row with an animated chevron
- Layout built for wide screens that is merely "shrunk"

---

## 1. Stack

- Expo (latest stable SDK), TypeScript, Expo Router or React Navigation **native stack + bottom tabs**
- `react-native-reanimated` (touch-driven motion, runs on the UI thread)
- `react-native-gesture-handler` (swipes, drags)
- `@gorhom/bottom-sheet` (sheets)
- `@shopify/flash-list` (every list longer than ~20 rows)
- `expo-haptics`, `react-native-safe-area-context`, `expo-sqlite`
- Lottie / Rive / Skia: see section 8
- Verify current API names against each library's docs before use; do not guess.

---

## 2. Speed and feedback

- **MUST** show visual response to any tap within **100 ms**. [STD] (response-time research: about 0.1 s feels instant)
- **MUST** show immediate press or pending feedback. Confirm the saved change after the SQLite commit and offer Undo when supported. [TUNED]
- **MUST** use skeleton placeholders matching the final layout. No blank screens, no lone spinners. [STD]
- **MUST** show a pressed state on every pressable (scale 0.97 and/or opacity change). [STD that feedback exists; the 0.97 is TUNED]
- **MUST** open to a usable Today screen in about **1 second** on a mid-range phone. [TUNED] Anything heavier loads after first paint.
- **SHOULD** prefetch the next likely screen's data. [TUNED]

---

## 3. Motion system (one style everywhere)

Define once in `theme/motion.ts` and import everywhere. Never hardcode.

```ts
export const DURATION = { fast: 150, base: 220, slow: 350 }; // ms; [TUNED]; never exceed 500
export const SPRING = { damping: 20, stiffness: 220, mass: 1 }; // [TUNED]; tune once, globally
export const PRESS_SCALE = 0.97; // [TUNED]
```

- **MUST** prefer springs over linear/ease curves for movement. [TUNED]
- **MUST** animate *meaning*: where something came from, where it went, what changed. No decorative motion. [STD design principle]
- **MUST** respect the OS "reduce motion" setting (replace movement with a fade). [STD]
- **MUST** animate only `transform` and `opacity` where possible. [STD performance practice]
- **SHOULD** keep list-item enter/exit, sheet open/close, and tab changes on the same tokens. [TUNED]

---

## 4. Gestures and navigation

- **MUST** support: swipe-to-complete on habit rows, drag-down to close sheets, and the native back gesture/button on every pushed screen. [STD for back; swipe-to-complete is TUNED]
- **MUST** use real screen transitions for push/pop. Settings and detail views are **pushed screens**, not swapped content. [STD]
- **SHOULD** add pull-to-refresh only where data can actually refresh. [STD]
- **MUST** keep gestures discoverable (first-use hint or visible affordance: peek, handle, chevron). [STD]
- **MUST** give every gesture a non-gesture alternative (visible button or accessibility action). [STD]
- **MUST** use **undo toasts** (about 5 s) instead of confirmation dialogs. [undo principle STD; 5 s TUNED] Only truly destructive, irreversible actions (delete all data, delete goal) use **hold-to-confirm** (600 ms, with progress). [TUNED]

---

## 5. Layout and touch

- **MUST** tap targets >= **48 dp** (visual size may be smaller; extend with `hitSlop`). [STD: Apple 44 pt, Material 48 dp]
- **MUST** respect safe areas (notch, home indicator) and avoid the keyboard; the focused input stays visible. [STD]
- **MUST** put the single primary action of each screen in the **thumb zone** (bottom third): a floating "+" or fixed bottom bar. [TUNED]
- **MUST** have **one primary action per screen.** Secondary actions go in an overflow menu or a quieter row. [TUNED]
- **SHOULD** use an 8-pt spacing grid and consistent 16 px screen padding. [TUNED]
- **SHOULD** remember in-progress input if the user leaves a form. [TUNED]

---

## 6. Content and states

Every screen MUST define all of these states: **empty, loading (skeleton), error (with retry), offline, first-time, "all done".** [STD]

- **Empty states:** one sentence + one clear action. Never a blank area. [STD]
- **Progressive disclosure:** show the simple version; hide advanced options behind a tap. [STD]
- **Smart defaults:** new habits arrive pre-filled (time, frequency); at most one required field. [TUNED]
- **Logging takes 2 taps or fewer.** Count taps for every logging flow and record the count in `PROGRESS.md`. [TUNED]
- **Day one:** never show a wall of zeros. Show one hero element and a ghosted preview of what will appear. [TUNED]
- **Copy voice:** short, kind, plain. Match: "Rest is part of discipline." "Empty days do not mean missed." No lectures, jargon, or paragraphs where a line works. [TUNED]

---

## 7. Haptics map (`expo-haptics`)

| Moment | Call |
|---|---|
| Light tap on chips, toggles, tabs | `impactAsync(ImpactFeedbackStyle.Light)` |
| Picker / chip selection change | `selectionAsync()` |
| Habit completed, goal milestone | `notificationAsync(NotificationFeedbackType.Success)` |
| Hold-to-confirm reaches threshold | `impactAsync(ImpactFeedbackStyle.Heavy)` |
| Blocked / error | `notificationAsync(NotificationFeedbackType.Error)` |

- **MUST** wrap haptic calls so failure never breaks the action. **MUST** allow disabling haptics in Settings. [STD]
- Haptic hardware varies by Android device; never rely on haptics as the only feedback. [STD]
- The mapping itself is [TUNED].

---

## 8. Animation tools and budget

| Tool | Use for |
|---|---|
| **Reanimated** | Everything touch-driven: press, drag, swipe, springs, layout transitions |
| **Lottie** | Pre-made one-shot vector animations (checkmark, level-up burst). Check each file's license |
| **Rive** | Interactive state-machine animations (streak flame that reacts to value or touch). Needs a development build. Check Rive's current React Native docs before installing |
| **Skia** | Custom drawing: radar chart, progress rings |

- **MUST:** at most **1-2 heavy animations (Lottie/Rive/Skia) visible on a screen at once.** [TUNED]
- **MUST:** test every heavy animation on a low-end Android device; hold 60 fps (16 ms/frame). If it drops, simplify it. [STD frame budget]
- **MUST:** lazy-load animation assets; keep files small. [STD]

---

## 9. Moments that matter (spend the animation budget here)

People remember the peak and the end of an experience (peak-end rule). [STD: research-backed] Invest in:
1. **Completing a habit** (checkmark morph + success haptic + undo toast)
2. **Day complete** (a short, tasteful close of the day's progress)
3. **Level-up / threshold crossing** (skippable with one tap)
4. **First launch** (a warm, short welcome)

Everything else stays quiet and fast.

---

## 10. Performance

- **MUST** virtualize long lists (`FlashList`) with stable `keyExtractor` and `estimatedItemSize`. [STD]
- **MUST** memoize rows; no inline object/function props on list items. [STD]
- **MUST** cache derived values (scores, snapshots) in SQLite; **never recompute from the full log history at launch.** [STD]
- **MUST** keep JS-thread work off interactions (defer heavy work with `InteractionManager` or a background task). [STD]
- **MUST** unmount or freeze offscreen tab content that holds large trees. [STD]
- **SHOULD** hold 60 fps everywhere; profile before shipping any list or animation. [STD]

---

## 11. Accessibility

- **MUST** set `accessibilityRole`, `accessibilityLabel`, and `accessibilityState` on every interactive element. [STD]
- **MUST** keep contrast >= 4.5:1 for body text; never convey state by color alone. [STD: WCAG AA]
- **MUST** support dynamic text scaling without clipping. [STD]
- **MUST** provide a non-gesture alternative for every gesture. [STD]

---

## 12. Notifications and reminders (make-or-break for a habit app)

- **MUST** ask for notification permission at a meaningful moment (after the user has set a reminder or completed a first habit), never on first launch. First show a one-line reason ("Remind you at 7:30?"), then the system prompt. Check current Android and iOS permission rules in the docs. [STD]
- **MUST** let the user control reminder times per habit, and set global **quiet hours**. Default 22:00-07:00, configurable. [default TUNED]
- **MUST** cap proactive notifications: default max **3 per day** across all habits, configurable. [TUNED]
- **MUST** offer a **Snooze** action and a **Done** action on the notification itself. [TUNED]
- **MUST** back off: if the user ignores a habit's reminder 3 times in a row, stop nudging that habit and ask once whether to change the time or pause it. [TUNED]
- **MUST NOT** use guilt, shame, urgency, or streak-loss threats in copy. Tone: calm, specific, optional. [TUNED: project voice]
- **MUST** deep-link a notification tap to the relevant habit with the complete action one tap away. [TUNED]
- Notification channels (Android) are named in plain language, so users can tune them in system settings. [STD]

---

## 13. Lapse recovery and returning users

This matters more for retention than any animation. Streaks are **forgiving**: rest days preserve them, gaps are neutral. Never red, never shaming. [TUNED: project decision]

- After **1 missed day:** show nothing different. Today looks like any other day.
- After **3+ days away:** open to a short, warm "Welcome back" state. Show **only one** habit (the user's easiest) as the first task; the rest of the list is collapsed behind a "See everything" row.
- Offer a **light plan** for a week (fewer habits, tiny versions) with one tap. Never auto-delete or auto-reset anything.
- **Never display a broken-streak number.** Show the longest streak or total days instead.
- All of the above is [TUNED]; the principle "never punish absence" is the rule.

---

## 14. Measure it (what "good" is judged by)

Privacy first: the product promise is that user data stays with the user. **Do not add any analytics SDK without asking the user.** Prefer on-device counters the user can see, and opt-in anonymous sharing later.

Track these (on-device counters now; adopt targets as starting goals, [TUNED]):

| Metric | Why | Starting target |
|---|---|---|
| Median time to log a habit (open app → logged) | The core loop | 5 s or less |
| Taps to log | Friction | 2 or fewer |
| Undo rate after completion | High rate = accidental taps or confusing gestures | investigate if above ~10% |
| Cold start to usable Today | Feels fast or not | about 1 s on mid-range phone |
| Frame rate on list scroll / key animation (low-end device) | Smoothness | 60 fps |
| Day-1 / Day-7 / Day-30 return rate | Whether it's valuable | set a baseline from the first 50 testers, then improve |
| Notification action rate (done / snooze / ignored) | Whether reminders help or annoy | ignored rate trending down |
| Crash-free sessions | Trust | as high as possible; fix every crash |

---

## 15. What rules cannot tell you (do this by hand)

- **Test on a physical phone every phase**, including a low-end Android device. Rules prevent obvious mistakes; only holding the app tells you how it feels.
- **Watch 5 real people** use it for 10 minutes, saying nothing. Note every hesitation, mis-tap, and "how do I...?". Do this before launch and after each major change.
- **Platform differences (Android first, iOS later):** keep one visual design, but follow each platform's behavior. Android: system back button and predictive back, ripple feedback on press, notification channels, per-device haptic differences. iOS: swipe-from-left-edge to go back, the one-shot permission prompt (so pre-explain first), home indicator safe area. Do not ship an iOS build without testing these on a real iPhone.

---

## 16. Project design tokens (dark)

The visual source of truth is [Actions Design System.html](../design-system/Actions%20Design%20System.html). Expo tokens below mirror its foundations.

```ts
export const COLORS = {
  bg: '#0d0d0c', surface: '#151514', surface2: '#1d1d1b',
  border: '#2b2b28', text: '#efe9dd', muted: '#8c877d',
  accent: '#ff5b36', cream: '#efe6d9', ink: '#171310',
};
export const RADII = { chip: 14, row: 18, card: 20, hero: 24, sheet: 28, pill: 999 };
```
Use Geist for functional headings, controls, forms, and reading. Reserve Instrument Serif for editorial headings and milestones. Use Geist Mono for short data and timers. The semantic roles are in [20 — Typography](local/actions-pack/source/Actions-Tracker/20-typography-system.md) and the copy rules are in [21 — Product language](local/actions-pack/source/Actions-Tracker/21-product-language-and-ux-writing.md). Attributes stay monochrome and ember signals what is actionable now or next.

Project decisions: streaks are **forgiving**; one accent color only. *(AI, Ved, Jarvis, and Audits removed 2026-12-24.)*

---

## 17. Definition of done (check before every merge)

- [ ] Every tap has visible feedback in under 100 ms
- [ ] Logging flows take 2 taps or fewer (count recorded)
- [ ] All six states implemented (empty, loading, error, offline, first-time, all done)
- [ ] Primary action in the thumb zone; one per screen
- [ ] Gestures work and have a non-gesture alternative
- [ ] Back gesture/button works; transitions are native
- [ ] No banned pattern from section 0 appears anywhere
- [ ] 60 fps on a low-end Android device (list scroll + the main animation)
- [ ] Reduce-motion honored; haptics wrapped and toggleable
- [ ] Safe areas and keyboard handled
- [ ] Notifications follow section 12 (if the change touches reminders)
- [ ] Returning-user flow follows section 13 (if the change touches Today or streaks)
- [ ] Tested on a physical device, not only the simulator
- [ ] Any new tuned value lives in theme/config, not inline
