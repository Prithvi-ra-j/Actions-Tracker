import { localDateStr, subtractDays } from '../core/dateHelpers';
import { notifyActivityChanged } from '../core/dataEvents';
import { STARTER_HABITS } from '../data/habitTemplates';
import { DEMO_DB_NAME, setActiveDatabase } from './sqlite';
import {
  appMetaRepository,
  axisConfigRepository,
  evidenceRepository,
  factsRepository,
  goalsRepository,
  gymSessionsRepository,
  habitsRepository,
  learningsRepository,
  logsRepository,
  occurrencesRepository,
  settingsRepository,
} from './launchRepositories';
import type { GoalRecord, HabitRecord, LearningRecord, OccurrenceRecord } from './launchRepositories';
import type { FoodEntry, MealName, SavedMeal, WorkoutEntry, WorkoutPlan } from './bodyTracking';

const SAMPLE_MEALS: {
  title: string;
  meal: MealName;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sodium: number;
}[] = [
  { title: 'Idli & sambar', meal: 'Breakfast', serving: '3 idli · 1 bowl', calories: 320, protein: 11, carbs: 58, fat: 4, fiber: 6, sodium: 420 },
  { title: 'Poha with peanuts', meal: 'Breakfast', serving: '1 bowl', calories: 340, protein: 9, carbs: 52, fat: 10, fiber: 5, sodium: 390 },
  { title: 'Besan chilla', meal: 'Breakfast', serving: '2 chilla', calories: 290, protein: 15, carbs: 34, fat: 9, fiber: 7, sodium: 350 },
  { title: 'Dal, roti & sabzi', meal: 'Lunch', serving: '2 roti · 1 katori dal', calories: 480, protein: 18, carbs: 68, fat: 13, fiber: 10, sodium: 540 },
  { title: 'Rajma chawal', meal: 'Lunch', serving: '1 plate', calories: 520, protein: 20, carbs: 78, fat: 12, fiber: 11, sodium: 510 },
  { title: 'Chole & 2 roti', meal: 'Lunch', serving: '1 bowl · 2 roti', calories: 510, protein: 19, carbs: 72, fat: 14, fiber: 12, sodium: 580 },
  { title: 'Paneer bhurji & roti', meal: 'Dinner', serving: '1 bowl · 2 roti', calories: 490, protein: 27, carbs: 42, fat: 22, fiber: 6, sodium: 460 },
  { title: 'Khichdi & curd', meal: 'Dinner', serving: '1 bowl · 1 katori', calories: 410, protein: 14, carbs: 62, fat: 10, fiber: 6, sodium: 380 },
  { title: 'Sprouts chaat', meal: 'Snack', serving: '1 small bowl', calories: 180, protein: 11, carbs: 26, fat: 3, fiber: 6, sodium: 220 },
  { title: 'Banana & handful of almonds', meal: 'Snack', serving: '1 banana · 10 almonds', calories: 210, protein: 5, carbs: 28, fat: 9, fiber: 4, sodium: 10 },
];

const SAMPLE_SAVED_MEALS: SavedMeal[] = [
  SAMPLE_MEALS[0]!,
  SAMPLE_MEALS[3]!,
  SAMPLE_MEALS[6]!,
];

const SAMPLE_WEEK_PLAN: WorkoutPlan = {
  days: [
    { weekday: 0, focus: 'Rest day', isRest: true, exercises: [], items: [] },
    {
      weekday: 1,
      focus: 'Upper body',
      exercises: ['Push-up', 'One-arm dumbbell row', 'Overhead press', 'Plank'],
      items: [
        { name: 'Push-up', kind: 'bodyweight', sets: 3, reps: 12 },
        { name: 'One-arm dumbbell row', kind: 'strength', sets: 3, reps: 10 },
        { name: 'Overhead press', kind: 'strength', sets: 3, reps: 10 },
        { name: 'Plank', kind: 'bodyweight', sets: 3, holdSeconds: 45 },
      ],
    },
    {
      weekday: 2,
      focus: 'Easy run + Core',
      exercises: ['Easy jog', 'Dead bug'],
      items: [
        { name: 'Easy jog', kind: 'cardio', distanceKm: 3, durationMinutes: 22 },
        { name: 'Dead bug', kind: 'bodyweight', sets: 3, reps: 10 },
      ],
    },
    {
      weekday: 3,
      focus: 'Lower body',
      exercises: ['Goblet squat', 'Romanian deadlift', 'Reverse lunge', 'Calf raise'],
      items: [
        { name: 'Goblet squat', kind: 'strength', sets: 3, reps: 12 },
        { name: 'Romanian deadlift', kind: 'strength', sets: 3, reps: 10 },
        { name: 'Reverse lunge', kind: 'strength', sets: 3, reps: 10 },
        { name: 'Calf raise', kind: 'strength', sets: 3, reps: 15 },
      ],
    },
    {
      weekday: 4,
      focus: 'Mobility & core',
      exercises: ['Bird dog', 'Side plank', 'Dead bug'],
      items: [
        { name: 'Bird dog', kind: 'bodyweight', sets: 3, reps: 10 },
        { name: 'Side plank', kind: 'bodyweight', sets: 2, holdSeconds: 35 },
        { name: 'Dead bug', kind: 'bodyweight', sets: 3, reps: 10 },
      ],
    },
    {
      weekday: 5,
      focus: 'Full body',
      exercises: ['Dumbbell bench press', 'Lat pulldown', 'Bulgarian split squat', 'Plank'],
      items: [
        { name: 'Dumbbell bench press', kind: 'strength', sets: 3, reps: 10 },
        { name: 'Lat pulldown', kind: 'strength', sets: 3, reps: 10 },
        { name: 'Bulgarian split squat', kind: 'strength', sets: 3, reps: 8 },
        { name: 'Plank', kind: 'bodyweight', sets: 3, holdSeconds: 45 },
      ],
    },
    {
      weekday: 6,
      focus: 'Longer cardio',
      exercises: ['Running', 'Brisk walk'],
      items: [
        { name: 'Running', kind: 'cardio', distanceKm: 5, durationMinutes: 35 },
        { name: 'Brisk walk', kind: 'cardio', distanceKm: 1.5, durationMinutes: 15 },
      ],
    },
  ],
};

function isoAt(date: string, hour: number, minute = 0) {
  return `${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`;
}

export async function seedThirtyDaySampleData(today = localDateStr()): Promise<{
  days: number;
  workouts: number;
  meals: number;
  habits: number;
}> {
  if (!__DEV__) throw new Error('Sample data is only available in development builds.');
  // Seed into an isolated demo database so real data and backups are never polluted.
  await setActiveDatabase(DEMO_DB_NAME);
  // Clear any leftover rest-day flags for today so Demo DB opens clean without split-brain UI.
  await settingsRepository.delete('restDay').catch(() => undefined);
  await settingsRepository.delete(`restDay:${today}`).catch(() => undefined);
  await settingsRepository.delete(`restReason:${today}`).catch(() => undefined);

  // 1. Axis config & profile metadata
  for (const key of ['body', 'knowledge', 'strategy']) {
    await axisConfigRepository.create({ id: `axis_${key}`, key, enabled: true });
  }
  // FUTURE USE (hidden — undecided whether to add Creation / Connection yet; not dead code):
  // await axisConfigRepository.create({ id: 'axis_creativity', key: 'creativity', enabled: false });
  // await axisConfigRepository.create({ id: 'axis_social', key: 'social', enabled: false });
  await appMetaRepository.create({ id: 'onboarded', key: 'onboarded', value: true });
  await settingsRepository.create({ id: 'identityLine', key: 'identityLine', value: 'shows up calmly, even on busy weeks' });
  await settingsRepository.create({ id: 'bodyNutritionTargets', key: 'bodyNutritionTargets', value: { calories: 2000, protein: 95, carbs: 240, fat: 65, fiber: 28, sodium: 2000 } });
  await settingsRepository.create({ id: 'bodySavedMeals', key: 'bodySavedMeals', value: SAMPLE_SAVED_MEALS });
  await settingsRepository.create({ id: 'bodyWeeklyWorkoutPlan', key: 'bodyWeeklyWorkoutPlan', value: SAMPLE_WEEK_PLAN });
  await settingsRepository.create({ id: 'bodyHideNutritionNumbers', key: 'bodyHideNutritionNumbers', value: false });

  // 2. Goals (one per active axis)
  const goals: GoalRecord[] = [
    {
      id: 'sample_goal_vitality',
      title: 'Run a comfortable 5K & lift 3x weekly',
      domain: 'body',
      status: 'active',
      targets: [
        { id: 'sgv_1', text: 'Complete 3 consistent training weeks', completed: true, completedOn: subtractDays(today, 9), completedAxis: 'body', completionId: 'sample_ms_1' },
        { id: 'sgv_2', text: 'Run 4 km without stopping', completed: true, completedOn: subtractDays(today, 4), completedAxis: 'body', completionId: 'sample_ms_2' },
        { id: 'sgv_3', text: 'Run a steady 5K under 32 min', completed: false },
      ],
    },
    {
      id: 'sample_goal_intellect',
      title: 'Finish 2 deep books with real notes',
      domain: 'knowledge',
      status: 'active',
      targets: [
        { id: 'sgi_1', text: 'Read Atomic Habits & capture 5 ideas', completed: true, completedOn: subtractDays(today, 14), completedAxis: 'knowledge', completionId: 'sample_ms_3' },
        { id: 'sgi_2', text: 'Explain 3 mental models in my own words', completed: false },
      ],
    },
    {
      id: 'sample_goal_clarity',
      title: 'Keep a calm Sunday weekly review',
      domain: 'strategy',
      status: 'active',
      targets: [
        { id: 'sgc_1', text: 'Write 1 clear priority each morning for 2 weeks', completed: true, completedOn: subtractDays(today, 6), completedAxis: 'strategy', completionId: 'sample_ms_4' },
        { id: 'sgc_2', text: 'Review 4 decisions after 30 days', completed: false },
      ],
    },
    // FUTURE USE (hidden — undecided whether to add Creation yet; not dead code):
    // {
    //   id: 'sample_goal_creation',
    //   title: 'Ship 4 small creative projects',
    //   domain: 'creativity',
    //   status: 'paused',
    //   targets: [
    //     { id: 'sgcr_1', text: 'Sketch first UI concept', completed: true, completedOn: subtractDays(today, 18), completedAxis: 'creativity', completionId: 'sample_ms_5' },
    //     { id: 'sgcr_2', text: 'Publish weekend mini-essay', completed: false },
    //   ],
    // },
  ];
  for (const goal of goals) await goalsRepository.create(goal);

  // 3. Remove matching starter onboarding habits so sample habits don't duplicate them
  const starterNames = new Set(STARTER_HABITS.map(item => item.name.toLowerCase()));
  const existingHabits = await habitsRepository.getAll();
  const removedHabitIds = new Set<string>();
  for (const existing of existingHabits) {
    if (!existing.id.startsWith('sample_habit_') && starterNames.has(existing.name.trim().toLowerCase())) {
      await habitsRepository.delete(existing.id);
      removedHabitIds.add(existing.id);
    }
  }
  if (removedHabitIds.size > 0) {
    const existingOccurrences = await occurrencesRepository.getAll();
    for (const occ of existingOccurrences) {
      if (removedHabitIds.has(occ.habitId)) {
        await occurrencesRepository.delete(occ.id);
      }
    }
  }

  // 3b. Habits across active axes (plus 1 paused for Manage Habits)
  const habits: HabitRecord[] = [
    { id: 'sample_habit_walk', name: 'Morning walk or run', domain: 'body', status: 'active', frequency: { type: 'daily' }, cue: 'After I drink a glass of water', tinyVersion: 'Walk 5 minutes outside', reminderEnabled: true, reminderTime: '07:15', createdAt: isoAt(subtractDays(today, 30), 7) },
    { id: 'sample_habit_lift', name: 'Strength session', domain: 'body', status: 'active', frequency: { type: 'weekly', days: [1, 3, 5] }, cue: 'After finishing work at 6 PM', tinyVersion: '2 sets of push-ups & squats', reminderEnabled: true, reminderTime: '18:15', createdAt: isoAt(subtractDays(today, 30), 7) },
    { id: 'sample_habit_read', name: 'Read 15 pages', domain: 'knowledge', status: 'active', frequency: { type: 'daily' }, cue: 'After brushing teeth at night', tinyVersion: 'Read 2 pages', reminderEnabled: true, reminderTime: '21:30', createdAt: isoAt(subtractDays(today, 30), 7) },
    { id: 'sample_habit_plan', name: 'Pick today’s main priority', domain: 'strategy', status: 'active', frequency: { type: 'daily' }, cue: 'With morning coffee', tinyVersion: 'Write 1 sentence', reminderEnabled: true, reminderTime: '08:30', createdAt: isoAt(subtractDays(today, 30), 7) },
    // FUTURE USE (hidden — undecided whether to add Creation yet; not dead code):
    // { id: 'sample_habit_create', name: 'Build or sketch 20 min', domain: 'creativity', status: 'active', frequency: { type: 'weekly', days: [0, 2, 4, 6] }, cue: 'Before opening social apps', tinyVersion: 'Open file & draft 3 lines', reminderEnabled: false, reminderTime: '19:30', createdAt: isoAt(subtractDays(today, 30), 7) },
    { id: 'sample_habit_stretch', name: 'Evening mobility', domain: 'body', status: 'paused', frequency: { type: 'daily' }, cue: 'Before dinner', tinyVersion: '1 minute hip stretch', reminderEnabled: false, reminderTime: '20:00', createdAt: isoAt(subtractDays(today, 30), 7) },
  ];
  for (const habit of habits) await habitsRepository.create(habit);

  // 4. Learnings
  const learnings: LearningRecord[] = [
    { id: 'sample_learn_1', title: 'Progressive overload basics', topic: 'Training', status: 'active', practiceCount: 5, lastPracticedAt: isoAt(subtractDays(today, 2), 20) },
    { id: 'sample_learn_2', title: 'Implementation intentions (if–then)', topic: 'Behavior', status: 'active', practiceCount: 4, lastPracticedAt: isoAt(subtractDays(today, 4), 21) },
    { id: 'sample_learn_3', title: 'Zone 2 aerobic running', topic: 'Endurance', status: 'active', practiceCount: 3, lastPracticedAt: isoAt(subtractDays(today, 6), 19) },
    { id: 'sample_learn_4', title: 'Decision journals & pre-mortems', topic: 'Clarity', status: 'active', practiceCount: 2, lastPracticedAt: isoAt(subtractDays(today, 9), 10) },
  ];
  for (const learning of learnings) await learningsRepository.create(learning);

  // 5. Personal records (manual)
  const records = [
    { id: 'sample_pr_1', date: subtractDays(today, 4), axis: 'body', type: 'personal_record', title: '5K tempo benchmark', detail: '31:45 · felt strong and steady' },
    { id: 'sample_pr_2', date: subtractDays(today, 8), axis: 'body', type: 'personal_record', title: 'Forearm plank hold', detail: '1 min 45 sec' },
    { id: 'sample_pr_3', date: subtractDays(today, 12), axis: 'body', type: 'personal_record', title: 'Dead hang', detail: '58 sec unbroken' },
    { id: 'sample_pr_4', date: subtractDays(today, 21), axis: 'body', type: 'personal_record', title: 'Sunday hill hike', detail: '8.4 km · 340m climb' },
  ];
  for (const record of records) await logsRepository.create(record);

  // 6. Generate 30 days of realistic occurrences, workouts, meals, water, sleep, notes & evidence
  const restDaysAgo = new Set([5, 13, 20, 27]);
  let workoutCount = 0;
  let mealCount = 0;

  for (let daysAgo = 29; daysAgo >= 0; daysAgo--) {
    const date = subtractDays(today, daysAgo);
    const weekday = new Date(`${date}T12:00:00`).getDay();
    const isToday = daysAgo === 0;
    const isRest = restDaysAgo.has(daysAgo);

    if (isRest) {
      await settingsRepository.create({ id: `restDay:${date}`, key: `restDay:${date}`, value: true });
    }

    // Habit occurrences (human rhythm — not fake 100%)
    for (let hIdx = 0; hIdx < habits.length; hIdx++) {
      const habit = habits[hIdx]!;
      if (habit.status !== 'active') continue;
      const due = habit.frequency.type === 'daily' || habit.frequency.days.includes(weekday);
      if (!due) continue;

      let status: OccurrenceRecord['status'] = 'completed';
      let version: 'full' | 'tiny' = 'full';
      let reason: string | null = null;

      if (isToday) {
        status = hIdx === 0 ? 'completed' : 'expected';
      } else if (isRest) {
        status = 'excused';
        reason = 'rest_day';
      } else if ((daysAgo + hIdx) % 7 === 0) {
        status = 'unknown';
      } else if ((daysAgo + hIdx) % 4 === 0) {
        version = 'tiny';
      }

      const occ: OccurrenceRecord = {
        id: `sample_occ_${habit.id}_${date}`,
        habitId: habit.id,
        scheduledFor: date,
        status,
        completedAt: status === 'completed' ? isoAt(date, 7 + hIdx * 2, 15) : null,
        ...(status === 'completed' ? { completionVersion: version, completionVersionText: version === 'tiny' ? habit.tinyVersion : habit.name } : {}),
        reason,
        attribution: { primary: habit.domain },
      };
      await occurrencesRepository.create(occ);
    }

    // Workouts (~3–4x per week with real progressive overload!)
    if (!isRest && !isToday && (weekday === 1 || weekday === 3 || weekday === 5 || (weekday === 6 && daysAgo % 2 === 0))) {
      workoutCount += 1;
      const weekStep = Math.floor((29 - daysAgo) / 7);
      const isBenchmark = daysAgo === 4 || daysAgo === 18;
      let workout: WorkoutEntry;

      if (weekday === 1) {
        const bench = 35 + weekStep * 2.5;
        const row = 12 + weekStep * 2;
        workout = {
          id: `sample_workout_${date}`,
          date,
          axis: 'body',
          title: 'Upper body strength',
          durationMinutes: 42 + (weekStep * 2),
          notes: weekStep >= 3 ? 'Felt solid on last set, controlled tempo.' : 'Steady focus on form.',
          isBenchmarkAttempt: isBenchmark,
          supportingFactIds: [`sample_fact_wo_${date}`],
          createdAt: isoAt(date, 18, 30),
          exercises: [
            { name: 'Dumbbell bench press', kind: 'strength', sets: 3, reps: 10, weight: bench, setRows: [{ reps: 10, weight: bench, completed: true }, { reps: 10, weight: bench, completed: true }, { reps: 9, weight: bench, completed: true }] },
            { name: 'One-arm dumbbell row', kind: 'strength', sets: 3, reps: 10, weight: row, setRows: [{ reps: 10, weight: row, completed: true }, { reps: 10, weight: row, completed: true }, { reps: 10, weight: row, completed: true }] },
            { name: 'Overhead press', kind: 'strength', sets: 3, reps: 8, weight: 20 + weekStep * 2.5, setRows: [{ reps: 8, weight: 20 + weekStep * 2.5, completed: true }, { reps: 8, weight: 20 + weekStep * 2.5, completed: true }, { reps: 8, weight: 20 + weekStep * 2.5, completed: true }] },
            { name: 'Plank', kind: 'bodyweight', sets: 3, reps: 0, weight: 0, holdSeconds: 45 + weekStep * 10, setRows: [{ reps: 0, weight: 0, completed: true }, { reps: 0, weight: 0, completed: true }, { reps: 0, weight: 0, completed: true }] },
          ],
        };
      } else if (weekday === 3) {
        const squat = 16 + weekStep * 2;
        const rdl = 40 + weekStep * 2.5;
        workout = {
          id: `sample_workout_${date}`,
          date,
          axis: 'body',
          title: 'Lower body & hinge',
          durationMinutes: 46,
          notes: 'Deep controlled squats, relaxed breathing.',
          isBenchmarkAttempt: false,
          supportingFactIds: [`sample_fact_wo_${date}`],
          createdAt: isoAt(date, 18, 45),
          exercises: [
            { name: 'Goblet squat', kind: 'strength', sets: 3, reps: 10, weight: squat, setRows: [{ reps: 10, weight: squat, completed: true }, { reps: 10, weight: squat, completed: true }, { reps: 10, weight: squat, completed: true }] },
            { name: 'Romanian deadlift', kind: 'strength', sets: 3, reps: 8, weight: rdl, setRows: [{ reps: 8, weight: rdl, completed: true }, { reps: 8, weight: rdl, completed: true }, { reps: 8, weight: rdl, completed: true }] },
            { name: 'Reverse lunge', kind: 'strength', sets: 3, reps: 8, weight: 8 + weekStep, setRows: [{ reps: 8, weight: 8 + weekStep, completed: true }, { reps: 8, weight: 8 + weekStep, completed: true }, { reps: 8, weight: 8 + weekStep, completed: true }] },
            { name: 'Calf raise', kind: 'strength', sets: 3, reps: 12, weight: 10, setRows: [{ reps: 12, weight: 10, completed: true }, { reps: 12, weight: 10, completed: true }, { reps: 12, weight: 10, completed: true }] },
          ],
        };
      } else if (weekday === 5) {
        const bp = 45 + weekStep * 2.5;
        workout = {
          id: `sample_workout_${date}`,
          date,
          axis: 'body',
          title: 'Full body mix',
          durationMinutes: 50,
          notes: isBenchmark ? 'Benchmark check — felt strong and steady.' : 'Great energy after work.',
          isBenchmarkAttempt: isBenchmark,
          supportingFactIds: [`sample_fact_wo_${date}`],
          createdAt: isoAt(date, 19, 0),
          exercises: [
            { name: 'Barbell bench press', kind: 'strength', sets: 3, reps: 6, weight: bp, setRows: [{ reps: 6, weight: bp, completed: true }, { reps: 6, weight: bp, completed: true }, { reps: 6, weight: bp, completed: true }] },
            { name: 'Lat pulldown', kind: 'strength', sets: 3, reps: 10, weight: 35 + weekStep * 2.5, setRows: [{ reps: 10, weight: 35 + weekStep * 2.5, completed: true }, { reps: 10, weight: 35 + weekStep * 2.5, completed: true }, { reps: 10, weight: 35 + weekStep * 2.5, completed: true }] },
            { name: 'Push-up', kind: 'bodyweight', sets: 3, reps: 12 + weekStep, weight: 0, setRows: [{ reps: 12 + weekStep, weight: 0, completed: true }, { reps: 12 + weekStep, weight: 0, completed: true }, { reps: 11 + weekStep, weight: 0, completed: true }] },
          ],
        };
      } else {
        const dist = 3.2 + weekStep * 0.45;
        workout = {
          id: `sample_workout_${date}`,
          date,
          axis: 'body',
          title: isBenchmark ? '5K tempo benchmark' : 'Easy outdoor run',
          durationMinutes: Math.round(dist * (isBenchmark ? 6.2 : 6.8)),
          notes: 'Conversational pace, calm finish.',
          isBenchmarkAttempt: isBenchmark,
          supportingFactIds: [`sample_fact_wo_${date}`],
          createdAt: isoAt(date, 7, 30),
          exercises: [
            { name: 'Running', kind: 'cardio', sets: 0, reps: 0, weight: 0, durationMinutes: Math.round(dist * (isBenchmark ? 6.2 : 6.6)), distanceKm: Math.round(dist * 10) / 10 },
            { name: 'Brisk walk', kind: 'cardio', sets: 0, reps: 0, weight: 0, durationMinutes: 6, distanceKm: 0.5 },
          ],
        };
      }

      await gymSessionsRepository.create(workout);
      await factsRepository.create({ id: `sample_fact_wo_${date}`, type: 'body.workout.logged', localDate: date, objectId: workout.id, value: workout.durationMinutes, createdAt: workout.createdAt });
    }

    // Meals (3–4 per day across Breakfast / Lunch / Dinner / Snack)
    const dayMeals = [
      SAMPLE_MEALS[daysAgo % 3]!,
      SAMPLE_MEALS[3 + (daysAgo % 3)]!,
      SAMPLE_MEALS[6 + (daysAgo % 2)]!,
      ...(daysAgo % 2 === 0 ? [SAMPLE_MEALS[8 + (daysAgo % 2)]!] : []),
    ];
    for (let mIdx = 0; mIdx < dayMeals.length; mIdx++) {
      const m = dayMeals[mIdx]!;
      mealCount += 1;
      const food: FoodEntry = {
        id: `sample_meal_${date}_${mIdx}`,
        date,
        axis: 'body',
        type: 'meal',
        title: m.title,
        meal: m.meal,
        serving: m.serving,
        calories: m.calories,
        protein: m.protein,
        carbs: m.carbs,
        fat: m.fat,
        fiber: m.fiber,
        sodium: m.sodium,
        createdAt: isoAt(date, 8 + mIdx * 4, 15),
      };
      await logsRepository.create(food);
    }

    // Water & Sleep
    const waterMl = 1750 + (daysAgo % 4) * 250;
    const sleepHrs = isRest ? 8 : Math.round((6.5 + (daysAgo % 4) * 0.4) * 10) / 10;
    await logsRepository.create({ id: `sample_water_${date}`, date, axis: 'body', type: 'water', amount: waterMl, unit: 'ml', createdAt: isoAt(date, 21, 0) });
    await logsRepository.create({ id: `sample_sleep_${date}`, date, axis: 'body', type: 'sleep', amount: sleepHrs, unit: 'hours', createdAt: isoAt(date, 7, 0) });

    // Rich activity across Vitality, Intellect, and Clarity
    if (daysAgo % 3 === 0) {
      const learn = learnings[daysAgo % learnings.length]!;
      const id = `sample_learn_log_${date}`;
      await logsRepository.create({ id, date, axis: 'knowledge', type: 'learning_practice', title: `Practised ${learn.title}`, value: '20 min notes & recall', createdAt: isoAt(date, 20, 30) });
      await evidenceRepository.create({ id: `sample_ev_k_${date}`, type: 'learning_practice', axis: 'knowledge', date, title: learn.title, objectId: learn.id });
    }
    if (daysAgo % 4 === 1) {
      await logsRepository.create({ id: `sample_clarity_log_${date}`, date, axis: 'strategy', type: 'journal_entry', title: 'Weekly focus note', value: 'Dropped two noisy tasks and kept deep work before noon.', createdAt: isoAt(date, 9, 0) });
    }
    // FUTURE USE (hidden — undecided whether to add Creation yet; not dead code):
    // if (daysAgo % 6 === 2) {
    //   await logsRepository.create({ id: `sample_create_log_${date}`, date, axis: 'creativity', type: 'finished_piece', title: `Weekend sketch #${Math.floor((30 - daysAgo) / 6) + 1}`, value: 'Shipped a rough draft instead of polishing forever.', createdAt: isoAt(date, 16, 0) });
    // }
  }

  notifyActivityChanged();
  return { days: 30, workouts: workoutCount, meals: mealCount, habits: habits.length };
}
