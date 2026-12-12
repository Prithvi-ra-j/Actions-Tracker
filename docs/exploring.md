# Exploring a Better Scoring and Behavior System

Research and design notes from the discussion beginning with the one-habit scoring caveat. This is a working proposal, not an implemented specification or a claim that the product has proven behavioral or health benefits. Research summaries below are scoped to the sources cited; proposed thresholds and examples require validation.

## 1. Why revisit scoring?

The current app projects scores from logs, quests, habits, occurrences and domain evidence. It has a legacy calculation in [`statsEngine.js`](./src/helpers/statsEngine.js) and an evidence-based projection and authority resolver in [`scoreEngine.js`](./src/core/scoring/scoreEngine.js). These paths can produce different interpretations of progress.

The immediate caveat is in the Discipline projection: one completed occurrence can yield a completion rate of 100%, which becomes a score capped at 99. Depending on the evidence-authority checks and other records, the app can display that 99 and trigger a title change or ceremony. One completion is a valid first action, but it does not establish a sustained pattern.

Recent core-loop fixes separated earlier unresolved occurrences from today's list, corrected date handling and discipline confidence counting, and refreshed scores after a habit is completed. They did **not** redesign scoring. The one-completion 99 remains a known limitation.

Other problems identified in the conversation:

- A number may be unclear about what it measures and which data contributes.
- An activity log is not necessarily proof of an outcome, skill or health.
- Sparse, missing or unavailable data should not be mistaken for failure or zero.
- Different axes are not automatically comparable just because they share a 0–99 scale.
- Checkmarks, logs and imported records can describe the same event and must not be double-counted.
- A ceremony tied to an unstable score can reward an apparent milestone that the data does not support.
- We do not have the 14-day usage data needed to infer which features people actually use.

The product goal is to support a user in choosing meaningful actions, following through when feasible, learning from experience and adjusting their plan. We want to support habits that can become easier to perform over time, **not manipulate users without their awareness**.

## 2. Proposed architecture: three distinct layers

| Layer | Question | Example | Can it change? |
|---|---|---|---|
| Current signals | What has been happening recently? | 3 of 4 resolved planned actions completed | Yes; can rise, fall or become unavailable |
| Milestones | What concrete outcome or pattern has been recorded? | Completed a personal 5K goal | An earned historical achievement remains recorded |
| Levels, optional and later | How has a longer journey progressed? | Earned a defined combination of milestones | Requirements need agreement; earned levels need not be lost after a break |

These are different concepts. A rate is not a level; an observation is not automatically an achievement. Do not introduce a global XP ledger until meaningful signals and milestones exist and have been tested. Rewarding every checkbox with XP risks encouraging trivial task multiplication and excessive interaction.

### Measurement contract

Any number or insight should answer:

1. What exactly is measured?
2. What time period does it cover?
3. What data and sources contributed?
4. How many observations are available?
5. What is excluded, missing or stale?
6. What can and cannot be inferred?

Every signal should be inspectable and correctable. The app should show **not enough data**, **no recent data**, or **sync unavailable** when appropriate, rather than silently presenting a zero.

## 3. Proposed follow-through measure

Consider retaining Discipline as a broad area while calling the observable habit measure **follow-through**. A statement such as “3 of 4 resolved actions completed” is less like a judgment of the person than “Discipline: 75.”

For a habit and a defined period:

```text
follow-through rate =
  completed occurrences / (completed + explicitly missed occurrences)
```

Proposed semantics:

- Completed occurrences contribute to numerator and denominator.
- Explicitly missed occurrences contribute to the denominator.
- Expected but unresolved occurrences are displayed separately and excluded from this rate.
- Unknown occurrences are excluded: absent or unavailable data is not evidence of failure.
- Excused occurrences and planned rest are excluded; planned rest is not a missed action.
- A rescheduled occurrence must not be counted twice.
- If there are no resolved occurrences, the rate is unavailable, not zero.
- If recent data ages out, show that it is stale or unavailable; do not invent missed actions.
- Retain the schedule applicable to the original date when users change a plan.

This definition is a proposal to validate, not a claim that the app currently implements all these semantics. If users rarely explicitly mark actions as missed, a resolved-only rate can look artificially high. Show resolved and unresolved counts together, investigate that selection bias, and consider alternatives before using the rate as a headline score.

### One completion

Instead of a mature stat or level-up, show the observation and its limited scope:

```text
Follow-through
1 of 1 resolved actions completed
Recorded over 1 week
Too early to describe a longer-term pattern.
```

The completion rate is accurate for that sample; the app must not imply it proves sustained discipline.

### Frequency and multiple habits

A once-a-week habit should have a fair way to show progress without requiring daily actions. For multiple habits, calculating an individual rate first and averaging eligible habit rates with equal default weight is one candidate; simply pooling all occurrences can make a daily habit dominate a weekly one. Eligibility, aggregation, partial weeks, schedule changes and sparse histories all require simulations and user testing. Display the included habits and counts rather than concealing a composite.

An earlier discussion suggested illustrative evidence-maturity thresholds, such as a minimum number of resolved occurrences across separate weeks. **Those were product hypotheses, not research-derived thresholds.** Showing raw counts and time coverage without maturity categories may be clearer and should be tested as an alternative.

## 4. Honest signals for each area

Do not force all six areas into a single invented 0–99 scale.

| Area | Initial signals to explore | What not to claim |
|---|---|---|
| Discipline / follow-through | Resolved habit outcomes, schedule and unresolved counts | That the app measures the user's character |
| Body | Recorded activity, planned training follow-through and supported sleep or nutrition data | That steps alone establish health, fitness or recovery |
| Knowledge | Reading and practice sessions; user-defined learning milestones | That pages read measure understanding or intelligence |
| Creativity | Practice sessions and project milestones | That output quantity measures creative ability |
| Strategy | User-defined planning, reflection or decision reviews | That the app knows whether decisions were wise |
| Social | User-chosen relationship actions and reflections | That messages or contact counts measure relationship quality |

For Body, distinguish recorded activity from self-reported measures and disclose days covered. In-app food and workout tracking is planned, not yet available. Do not infer physiological recovery from steps or prescribe restrictive eating.

The radar is an optional presentation, not a reason to manufacture six comparable numbers. Options to evaluate: hide it until defensible measures exist, or display an explicitly incomplete chart without drawing missing data as zero.

## 5. Milestones and possible levels

Milestones should be specific, understandable and durable. They can support:

- **Starting:** first chosen action or first plan.
- **Repeated participation:** a pattern across distinct weeks, with rules that work for weekly as well as daily schedules.
- **Personal outcomes:** a user-defined benchmark such as finishing a project, explaining an idea, running a chosen distance or completing a goal.

Example:

```text
Goal: Run a 5K
  1. Run for 10 minutes
  2. Complete 3 km
  3. Complete 5 km
```

The user defines or approves the outcome. A milestone can store its description, optional target date, status, completion date and source or supporting note. Label data as self-reported or device-recorded as appropriate; a device reading is not automatically proof of every claimed outcome.

Specific consistency thresholds discussed earlier—such as five scheduled days, 80% over four weeks or eight weeks of follow-through—are **examples only**. They have not been validated and must account for frequency, unresolved data, rest and accessibility.

If levels are added later, make requirements visible, use meaningful milestones rather than raw app interaction, avoid duplicate-log rewards, and do not require a wearable or AI. Preserve earned milestones during breaks. Suppress retroactive or spurious ceremonies when switching scoring versions.

## 6. WHOOP: what to borrow and what not to copy

The inspiration is WHOOP's feedback loop: **measurement → context → feedback → adjustment**, not a copy of its proprietary algorithm or user interface.

### Personal baselines

[WHOOP's Recovery documentation](https://support.whoop.com/s/article/WHOOP-Recovery) describes a personalized recovery estimate using overnight signals including heart-rate variability and resting heart rate. Compare our users primarily with their own relevant history and chosen goals where valid data exists, rather than relying on universal judgments or default leaderboards.

Our current inputs do not justify presenting a WHOOP-equivalent Recovery score. Steps or a food log alone cannot establish readiness, recovery or overall health.

### Load and rest

[WHOOP describes Strain](https://support.whoop.com/s/article/WHOOP-Strain) as a personalized, nonlinear 0–21 measure involving cardiovascular and muscular effort. The useful idea for us is to recognize rest and changing capacity, not to invent a physical or mental strain score from checkboxes. Users should be able to plan rest, use a lighter version, pause and change schedules without punishment.

### Journal and personal questions

[WHOOP's Journal description](https://www.whoop.com/us/en/thelocker/the-whoop-journal/) describes behavior associations and says its Behavior Impacts view requires at least five “yes” and five “no” entries in 90 days. That threshold is an inspiration, **not a validated threshold for our product**. Observational comparisons can be noisy, confounded and affected by missing data; association is not causation.

Example optional question:

> On days I place my book beside my bed, do I also report reading?

Show the yes/no sample sizes, dates, missingness and limitations. Do not claim the cue caused a change. Health-related self-experiments should not replace professional advice or encourage unsafe changes.

## 7. Research categories and how they inform the product

The product spans behavioral science, health psychology, habit formation, motivation, cognitive psychology and learning science, neuroscience, human–computer interaction, digital behavior change, measurement and statistics, accessibility, and ethics.

### COM-B and behavior change

The [Behaviour Change Wheel and COM-B framework](https://link.springer.com/article/10.1186/1748-5908-6-42) considers capability, opportunity and motivation. A missed action can reflect any of these or changing circumstances; it is not automatically a lack of willpower.

Design implication: offer choices such as making a task smaller, changing the cue or schedule, pausing, or abandoning a goal. Do not infer the reason for a miss.

The [Behavior Change Technique Taxonomy](https://link.springer.com/article/10.1007/s12160-013-9486-6) provides a vocabulary for describing techniques such as goal setting, action planning, self-monitoring, feedback and cues. A named technique is not proof that our implementation works.

### Habit formation and context

A [2024 systematic review and meta-analysis](https://pubmed.ncbi.nlm.nih.gov/39685110/) reported substantial variation in the time needed to develop health-related habits. The underlying evidence has limitations, and no universal “21 days” or exact number applies to everyone.

Design implication: support repetition in a user-selected context and show patterns over time. Do not count down to “habit formed,” claim a fixed formation date or equate completion counts with automaticity.

### Implementation intentions

An if–then plan links an action to a situation, for example: “After breakfast, I will read one page.” Research has evaluated such plans and goal attainment; see [Gollwitzer and Sheeran's meta-analysis](https://www.sciencedirect.com/science/chapter/bookseries/pii/S0065260106380021).

Design implication: optionally let users specify a cue, small version and alternative plan. Do not force a long form or assume a cue solves barriers such as fatigue or changing priorities.

### Motivation and autonomy

[Self-determination-theory research in physical activity](https://pubmed.ncbi.nlm.nih.gov/40383282/) considers autonomy, competence and relatedness. This is a useful lens rather than a guarantee that a particular UI will produce lasting motivation.

Design implication: users choose the goal and schedule, can pause or revise a plan, can opt into reminders and celebrations, and receive understandable feedback. Avoid shame, pressure and mandatory social comparison.

### Self-regulation and digital interventions

Research on [apps and activity trackers](https://bjsm.bmj.com/content/55/8/422) and a [review of digital habit-formation designs](https://www.jmir.org/2024/1/e54375) discuss self-monitoring, goal setting, prompts, cues and feedback. The latter identifies commonly used techniques; common usage does not independently establish effectiveness for our app.

Design implication: make a cycle of choosing a goal, making a plan, recording behavior, understanding feedback and adjusting the plan easy and low-friction. Test whether our particular implementation helps.

### Learning science

Research on [retrieval and distributed practice](https://link.springer.com/article/10.1007/s10648-026-10225-5) offers ideas for knowledge-related goals in relevant educational contexts. Consider optional prompts such as “What idea do you remember without looking?” and a later revisit. Reading for enjoyment or reference should not automatically become homework; pages are exposure, not proof of understanding.

### Neuroplasticity

Neuroplasticity broadly describes changes in the nervous system associated with experience, learning, development or injury. It is relevant background for learning and adaptation, but it does not establish that a specific tracker feature produces a beneficial brain change. Human plasticity research requires careful measurement and interpretation; see [Lindenberger, Wenger and Lövdén](https://www.nature.com/articles/nrn.2017.44).

We can study practice, context and feedback using observable behavior and user reports. We cannot infer a neural change, diagnose a brain state or promise to “rewire” a person from checkmarks. An optional question such as “Does starting this feel easier?” captures a reported experience, not a neural measurement.

### Adaptive suggestions

A [scoping review of just-in-time adaptive interventions](https://pubmed.ncbi.nlm.nih.gov/39542743/) reports that approaches are promising but results vary by behavior and study. Future context-sensitive reminders may be worth researching, but should be opt-in, transparent, controllable and evaluated for burden and unwanted effects. Do not infer hidden motives or health conditions from app behavior.

## 8. Other inspiration and source quality

### Products

Study WHOOP for baselines and its journal; habit trackers for scheduling and return-after-break experiences; training logs for personal benchmarks and rest; learning tools for retrieval and review; journaling apps for reflection and privacy; and accessibility-focused products for low cognitive burden. Start with the problem each feature solves rather than copying the feature.

### Reddit and user communities

Reddit can reveal language and contrasting experiences, but posts are self-selected anecdotes—not representative user research or proof of effectiveness.

- A [WHOOP user review](https://www.reddit.com/r/whoop/comments/nm9ty2/whoop_half_year_review/) describes finding trends useful and also becoming preoccupied with checking recovery. This is an individual account.
- A [discussion of visual checkmarks and streaks](https://www.reddit.com/r/theXeffect/comments/191two3/would_actual_x_marks_help_with_consistency_is_the/) shows that users can experience tracking differently.

Use these as questions for interviews: Who benefits from a streak? Who feels pressure? What happens after a break? Seek people who stopped using trackers as well as enthusiastic users. Avoid collecting unnecessary personal or health data.

### Books to explore

- **Good Habits, Bad Habits**, Wendy Wood: context, repetition and habit research.
- **Tiny Habits**, BJ Fogg: small actions and prompts; evaluate individual claims rather than assuming guaranteed results.
- **Atomic Habits**, James Clear: accessible language for practical behavior design; not a substitute for primary research.
- **The Behavior Change Wheel**, Susan Michie and colleagues: a structured intervention-design framework.
- **Thinking, Fast and Slow**, Daniel Kahneman: a starting point for questions about judgment and attention; check later replication and interpretation work for specific claims.

Record a book's claim, supporting studies, later reviews, limitations and the proposed product implication. Avoid presenting a popular framework as established proof.

### Evidence hierarchy

Systematic reviews and randomized studies can inform whether and when interventions work; observational and qualitative studies help reveal patterns and context; frameworks organize design; official product documentation explains the product's claims; books translate ideas; and Reddit suggests questions. All have limitations and may not transfer to our users.

For each design decision label its support as **supported**, **promising**, **untested**, or **unsupported**, with the source and scope. Even well-supported general techniques require validation in this product.

## 9. Product experience to prototype

### Today

The earlier proposed Today screen contains a date and settings, a quick-log field, one row per current-day habit, a challenge card, and earlier unresolved occurrences separately. Hide Jarvis until an agreed unlock; first-run core use should not depend on AI.

The quick-log field records an observation quickly. It should not automatically award progress:

```text
“Went for a 20-minute walk.”
Link this to Walk?  [Link] [Not now]
```

If a user also checks the habit or a device imports the activity, preserve source references and make linking or deduplication explicit. Do not treat the three records as three achievements.

The challenge card and quick-log replacement for the existing evidence button remain proposals. Their schema and behavior need decisions, including how challenges relate to existing quests.

### Stats and axis details

Prefer clear signal cards over fabricated completeness:

```text
Follow-through: 3 of 4 resolved actions
1 action still unresolved
Period: last 4 weeks

Body: activity data available; nutrition not connected
Creativity: no recent recorded activity
```

Axis details should explain inputs, period, counts, source, limitations, changes only where periods are comparable, and how to inspect or correct records. The radar can remain an optional visual identity feature once its values have defensible meaning.

### Mirror insights

Start with deterministic, inspectable statements:

1. **Descriptive:** “3 of 4 resolved reading actions were completed.”
2. **Trend:** Compare two explicitly defined periods with their counts.
3. **Association:** For an optional tracked question, show both groups, sample sizes, missing data and “association, not proof of cause.”

Do not diagnose mental health, infer personality or motives, invent facts, or treat unrecorded actions as failures. AI may later help phrase a result, but deterministic code must determine eligible data and calculations. Users should be able to dismiss, correct or stop tracking an insight.

## 10. Research and validation plan

1. **Agree on the outcome.** For example: users can choose a feasible action, understand what happened and adjust without feeling punished for a break. App opens or retention alone are not proof of well-being.
2. **Interview a varied set of people.** Include users who abandoned trackers, people with irregular or weekly schedules, no wearable, differing accessibility needs and different reasons for tracking. Ask about actual past experiences, not just hypothetical preferences.
3. **Investigate relevant contexts.** For the future Indian food log, research regional foods, mixed meals and family meals rather than assuming one generic database covers them.
4. **Map problem → possible mechanism → candidate intervention → alternative explanation → test.** Do not assume one model explains every missed action.
5. **Prototype comparable displays.** Compare a 0–99 score, raw counts, trends with uncertainty and milestones-only views. Ask users what the numbers mean, what they would do next and whether anything feels unfair.
6. **Simulate histories before deployment.** Include one completion, a weekly habit, several daily habits, planned rest, illness, unknown and pending records, a month away, schedule changes, late corrections, time zones and duplicate records.
7. **Build a versioned shadow projection.** Run the new logic alongside the existing system without silently altering the visible score. Compare explanations and preserve source records.
8. **Roll out deliberately.** Use a flag, explain that old and new measures may not be comparable, preserve history, prevent retroactive ceremonies and gather feedback before retiring the old path.
9. **Evaluate benefit and harm.** With informed consent and privacy controls, assess comprehension, correction of data, feasible plans, user-chosen outcomes, return after breaks, burden and pressure—not retention alone.

For personal associations, define the question, observation window and missing-data handling before analysis. Small or biased samples can yield misleading patterns. A casual self-tracking comparison is not automatically a randomized N-of-1 trial.

## 11. Open decisions

- What is the primary purpose of a headline number, and do we need one?
- Which signals can each area support with current, verified data?
- How should the product handle unresolved actions without making a resolved-only rate misleading?
- Should maturity use plain counts, qualitative labels or a validated uncertainty method?
- How should multiple habits be aggregated fairly across schedules?
- Which milestones are user-defined and which, if any, are built in?
- Should levels exist at all, and what would they represent?
- Should the radar be hidden or shown incomplete when some axes lack data?
- What should trigger an optional reflection, reminder or ceremony?
- How will existing scores, snapshots, titles, goals and quests be migrated without implying old and new values are comparable?
- What privacy, consent, accessibility and safety controls are required for integrations, insights and future analytics?

## 12. Suggested next steps

1. Define and test follow-through and missing-data semantics; stop treating one completion as a mature 99.
2. Make Today, Stats and goal-setting useful without AI or a wearable.
3. Test user-defined milestones and a fair return-after-break experience.
4. Add descriptive and carefully qualified Mirror insights when the data supports them.
5. Decide on levels and the radar only after validating their meaning and user impact.

No scoring, milestone or neuroscience claim in this document should be treated as validated merely because it appears here.
