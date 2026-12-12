import { localDateStr, parseLocalDate } from '../core/dateHelpers';
import { notifyActivityChanged } from '../core/dataEvents';
import { DocumentRecord } from './repositories';
import { getDatabase } from './sqlite';
import { settingsRepository } from './launchRepositories';

export const NUTRITION_FIELDS = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbohydrates', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'fiber', label: 'Fiber', unit: 'g' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' },
] as const;

export type NutritionKey = (typeof NUTRITION_FIELDS)[number]['key'];
export type NutritionValues = Partial<Record<NutritionKey, number>>;
export type MealName = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
export type FoodEntry = DocumentRecord & {
  date: string;
  axis: 'body';
  type: 'meal';
  title: string;
  meal: MealName;
  serving: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber: number;
  sodium: number;
  createdAt: string;
};
export type SetEntry = { reps: number; weight: number; completed?: boolean; rpe?: number };
export type ExerciseEntry = { name: string; sets: number; reps: number; weight: number; setRows?: SetEntry[] };
export type WorkoutEntry = DocumentRecord & {
  date: string;
  axis: 'body';
  title: string;
  exercises: ExerciseEntry[];
  durationMinutes: number;
  notes: string;
  isBenchmarkAttempt: boolean;
  supportingFactIds: string[];
  createdAt: string;
};
export type WorkoutPlan = {
  days: { weekday: number; focus: string; exercises: string[] }[];
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TARGET_SETTING = 'bodyNutritionTargets';
const PLAN_SETTING = 'bodyWeeklyWorkoutPlan';
const HIDE_NUTRITION_SETTING = 'bodyHideNutritionNumbers';
const SAVED_MEALS_SETTING = 'bodySavedMeals';

export const COMMON_EXERCISES = [
  'Bodyweight squat', 'Goblet squat', 'Barbell squat', 'Reverse lunge', 'Step-up',
  'Push-up', 'Dumbbell bench press', 'Barbell bench press', 'Overhead press',
  'One-arm dumbbell row', 'Bent-over row', 'Lat pulldown', 'Assisted pull-up',
  'Romanian deadlift', 'Glute bridge', 'Hip thrust', 'Calf raise',
  'Plank', 'Dead bug', 'Bird dog', 'Jumping jack', 'Brisk walk', 'Easy jog',
] as const;

export const STARTER_WORKOUT_TEMPLATES = [
  { title: 'Full body basics', exercises: ['Bodyweight squat', 'Push-up', 'One-arm dumbbell row', 'Glute bridge'] },
  { title: 'Upper body', exercises: ['Push-up', 'One-arm dumbbell row', 'Overhead press', 'Plank'] },
  { title: 'Lower body', exercises: ['Goblet squat', 'Romanian deadlift', 'Reverse lunge', 'Calf raise'] },
  { title: 'Gentle movement', exercises: ['Brisk walk', 'Bodyweight squat', 'Bird dog'] },
] as const;

export type SavedMeal = Pick<FoodEntry, 'title' | 'meal' | 'serving' | 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sodium'>;
export type BodyWellnessEntry = DocumentRecord & {
  date: string;
  axis: 'body';
  type: 'water' | 'sleep';
  amount: number;
  unit: 'ml' | 'hours';
  createdAt: string;
};

export const CURATED_INDIA_FOODS = [
  'Idli', 'Plain dosa', 'Masala dosa', 'Sambar', 'Coconut chutney', 'Poha',
  'Upma', 'Roti / chapati', 'Plain rice', 'Dal', 'Rajma', 'Chole',
  'Paneer bhurji', 'Curd / dahi', 'Khichdi', 'Aloo paratha', 'Besan chilla',
  'Vegetable pulao', 'Lemon rice', 'Thepla', 'Sprouts chaat', 'Banana',
] as const;

function requireDate(value: string) {
  if (!parseLocalDate(value)) throw new Error('Choose a valid date.');
}

function parseAmount(value: string | number | undefined, label: string, required = false): number {
  if (value === '' || value === undefined) {
    if (required) throw new Error(`${label} is required.`);
    return 0;
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`${label} must be a non-negative number.`);
  return parsed;
}

function emptyPlan(): WorkoutPlan {
  return { days: WEEKDAYS.map((_, weekday) => ({ weekday, focus: '', exercises: [] })) };
}

function validateTargets(value: unknown): NutritionValues {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Saved nutrition targets are invalid.');
  }
  const result: NutritionValues = {};
  for (const { key } of NUTRITION_FIELDS) {
    const target = (value as Record<string, unknown>)[key];
    if (target === undefined || target === null) continue;
    if (typeof target !== 'number' || !Number.isFinite(target) || target < 0) {
      throw new Error(`Saved ${key} target is invalid.`);
    }
    result[key] = target;
  }
  return result;
}

export function normalizeExerciseEntry(exercise: ExerciseEntry | Record<string, unknown>): ExerciseEntry {
  const raw = exercise && typeof exercise === 'object' ? exercise as Record<string, unknown> : {};
  const name = typeof raw.name === 'string' ? raw.name : 'Exercise';
  const finiteNumber = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
  const legacySets = Math.max(1, Math.min(20, Math.floor(finiteNumber(raw.sets, 1))));
  const legacyReps = Math.max(1, Math.floor(finiteNumber(raw.reps, 1)));
  const legacyWeight = finiteNumber(raw.weight, 0);
  const sourceRows = Array.isArray(raw.setRows) ? raw.setRows : [];
  const setRows = sourceRows.slice(0, 20).map(row => {
    const set = row && typeof row === 'object' ? row as Record<string, unknown> : {};
    return {
      reps: Math.max(1, Math.floor(finiteNumber(set.reps, legacyReps))),
      weight: finiteNumber(set.weight, legacyWeight),
      ...(typeof set.completed === 'boolean' ? { completed: set.completed } : {}),
      ...(typeof set.rpe === 'number' && Number.isFinite(set.rpe) && set.rpe >= 1 && set.rpe <= 10 ? { rpe: set.rpe } : {}),
    };
  });
  while (setRows.length < legacySets) setRows.push({ reps: legacyReps, weight: legacyWeight });
  return { name, sets: setRows.length, reps: legacyReps, weight: legacyWeight, setRows };
}

export function getExerciseLibrary(query = '', recent: string[] = []): string[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const seen = new Set<string>();
  const ordered = [...recent, ...COMMON_EXERCISES].filter(name => {
    const key = name.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return ordered.filter(name => !normalizedQuery || name.toLocaleLowerCase().includes(normalizedQuery));
}

function validateSavedMeals(value: unknown): SavedMeal[] {
  if (!Array.isArray(value)) return [];
  return value.filter((candidate): candidate is SavedMeal => {
    if (!candidate || typeof candidate !== 'object') return false;
    const meal = candidate as Record<string, unknown>;
    return typeof meal.title === 'string'
      && typeof meal.serving === 'string'
      && ['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(String(meal.meal))
      && NUTRITION_FIELDS.every(({ key }) => typeof meal[key] === 'number' && Number.isFinite(meal[key]) && (meal[key] as number) >= 0);
  });
}

function validatePlan(value: unknown): WorkoutPlan {
  if (!value || typeof value !== 'object' || !Array.isArray((value as WorkoutPlan).days) || (value as WorkoutPlan).days.length !== 7) {
    throw new Error('Saved weekly routine is invalid.');
  }
  const days = (value as WorkoutPlan).days.map((day: unknown, weekday) => {
    if (!day || typeof day !== 'object' || Array.isArray(day)) {
      throw new Error('Saved weekly routine is invalid.');
    }
    const candidate = day as { weekday?: unknown; focus?: unknown; exercises?: unknown };
    if (
      candidate.weekday !== weekday
      || typeof candidate.focus !== 'string'
      || !Array.isArray(candidate.exercises)
    ) {
      throw new Error('Saved weekly routine is invalid.');
    }
    const rawExercises: unknown[] = candidate.exercises;
    if (rawExercises.some(name => typeof name !== 'string')) throw new Error('Saved weekly routine is invalid.');
    const exercises = rawExercises.filter((name): name is string => typeof name === 'string').map(name => name.trim()).filter(Boolean);
    const focus = candidate.focus.trim();
    if (focus.length > 100 || exercises.length > 30 || exercises.some(name => name.length > 100)) {
      throw new Error('Saved weekly routine is invalid.');
    }
    return {
      weekday,
      focus,
      exercises,
    };
  });
  return { days };
}

export async function loadBodyTrackingSettings() {
  const [targetSetting, planSetting, hiddenSetting, mealsSetting] = await Promise.all([
    settingsRepository.getById(TARGET_SETTING),
    settingsRepository.getById(PLAN_SETTING),
    settingsRepository.getById(HIDE_NUTRITION_SETTING),
    settingsRepository.getById(SAVED_MEALS_SETTING),
  ]);
  return {
    targets: targetSetting?.value === undefined ? {} : validateTargets(targetSetting.value),
    plan: planSetting?.value === undefined ? emptyPlan() : validatePlan(planSetting.value),
    hideNutritionNumbers: hiddenSetting?.value === true,
    savedMeals: validateSavedMeals(mealsSetting?.value),
  };
}

export async function saveNutritionTargets(targets: NutritionValues) {
  await settingsRepository.create({ id: TARGET_SETTING, key: TARGET_SETTING, value: validateTargets(targets) });
}

export async function saveWorkoutPlan(plan: WorkoutPlan) {
  await settingsRepository.create({ id: PLAN_SETTING, key: PLAN_SETTING, value: validatePlan(plan) });
}

export async function saveHideNutritionNumbers(hide: boolean) {
  await settingsRepository.create({ id: HIDE_NUTRITION_SETTING, key: HIDE_NUTRITION_SETTING, value: hide });
}

export async function saveMealTemplate(entry: FoodEntry) {
  const settings = await loadBodyTrackingSettings();
  const meal: SavedMeal = {
    title: entry.title, meal: entry.meal, serving: entry.serving, calories: entry.calories,
    protein: entry.protein, carbs: entry.carbs, fat: entry.fat, fiber: entry.fiber, sodium: entry.sodium,
  };
  const key = `${meal.title.trim().toLocaleLowerCase()}|${meal.serving.trim().toLocaleLowerCase()}`;
  const savedMeals = [meal, ...settings.savedMeals.filter(saved =>
    `${saved.title.trim().toLocaleLowerCase()}|${saved.serving.trim().toLocaleLowerCase()}` !== key,
  )].slice(0, 30);
  await settingsRepository.create({ id: SAVED_MEALS_SETTING, key: SAVED_MEALS_SETTING, value: savedMeals });
  return savedMeals;
}

export async function saveBodyWellnessEntry(input: {
  date: string;
  type: 'water' | 'sleep';
  amount: string | number;
}) {
  requireDate(input.date);
  const amount = parseAmount(input.amount, input.type === 'water' ? 'Water' : 'Sleep', true);
  if (amount <= 0) throw new Error('Enter an amount greater than zero.');
  if (input.type === 'sleep' && amount > 24) throw new Error('Sleep must be 24 hours or less.');
  const entry: BodyWellnessEntry = {
    id: `${input.type}_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    date: input.date,
    axis: 'body',
    type: input.type,
    amount,
    unit: input.type === 'water' ? 'ml' : 'hours',
    createdAt: new Date().toISOString(),
  };
  const db = await getDatabase();
  await db.runAsync('INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)', entry.id, entry.date, entry.axis, entry.type, JSON.stringify(entry));
  notifyActivityChanged();
  return entry;
}

export async function saveFoodEntry(input: {
  date: string;
  name: string;
  meal: MealName;
  serving: string;
  calories: string | number;
  protein: string | number;
  carbs: string | number;
  fat: string | number;
  fiber?: string | number;
  sodium?: string | number;
}): Promise<FoodEntry> {
  const title = input.name.trim();
  if (!title) throw new Error('Enter a food name.');
  if (title.length > 100) throw new Error('Food name must be 100 characters or fewer.');
  requireDate(input.date);
  if (!['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(input.meal)) {
    throw new Error('Choose a meal.');
  }
  const createdAt = new Date().toISOString();
  const id = `food_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const entry: FoodEntry = {
    id,
    date: input.date,
    axis: 'body',
    type: 'meal',
    title,
    meal: input.meal,
    serving: input.serving.trim().slice(0, 80),
    calories: parseAmount(input.calories, 'Calories', true),
    protein: parseAmount(input.protein, 'Protein', true),
    carbs: parseAmount(input.carbs, 'Carbohydrates', true),
    fat: parseAmount(input.fat, 'Fat', true),
    fiber: parseAmount(input.fiber, 'Fiber'),
    sodium: parseAmount(input.sodium, 'Sodium'),
    createdAt,
  };
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)',
    entry.id,
    entry.date,
    entry.axis,
    entry.type,
    JSON.stringify(entry),
  );
  notifyActivityChanged();
  return entry;
}

export async function removeFoodEntry(id: string) {
  if (!id) throw new Error('A food entry ID is required.');
  const db = await getDatabase();
  await db.runAsync('DELETE FROM logs WHERE id = ? AND type = ?', id, 'meal');
  notifyActivityChanged();
}

export async function saveWorkoutEntry(input: {
  date: string;
  title: string;
  durationMinutes: string | number;
  notes: string;
  isBenchmarkAttempt: boolean;
  exercises: {
    name: string;
    sets: string | number;
    reps: string | number;
    weight: string | number;
    setRows?: { reps: string | number; weight: string | number; completed?: boolean; rpe?: string | number }[];
  }[];
}): Promise<WorkoutEntry> {
  requireDate(input.date);
  if (!input.exercises.length) throw new Error('Add at least one exercise.');
  const exercises = input.exercises.map((exercise, index) => {
    const name = exercise.name.trim();
    if (!name) throw new Error(`Exercise ${index + 1} needs a name.`);
    const sets = parseAmount(exercise.sets, `Exercise ${index + 1} sets`, true);
    const reps = parseAmount(exercise.reps, `Exercise ${index + 1} reps`, true);
    if (!Number.isInteger(sets) || sets < 1 || !Number.isInteger(reps) || reps < 1) {
      throw new Error(`Exercise ${index + 1} sets and reps must be whole numbers greater than zero.`);
    }
    const setRows = exercise.setRows?.map((set, setIndex) => {
      const setReps = parseAmount(set.reps, `Exercise ${index + 1} set ${setIndex + 1} reps`, true);
      if (!Number.isInteger(setReps) || setReps < 1) {
        throw new Error(`Exercise ${index + 1} set ${setIndex + 1} reps must be a whole number greater than zero.`);
      }
      const rpe = set.rpe === undefined ? undefined : parseAmount(set.rpe, `Exercise ${index + 1} set ${setIndex + 1} effort`);
      if (rpe !== undefined && (rpe < 1 || rpe > 10)) throw new Error(`Exercise ${index + 1} set ${setIndex + 1} effort must be between 1 and 10.`);
      return {
        reps: setReps,
        weight: parseAmount(set.weight, `Exercise ${index + 1} set ${setIndex + 1} weight`),
        ...(typeof set.completed === 'boolean' ? { completed: set.completed } : {}),
        ...(rpe === undefined ? {} : { rpe }),
      };
    });
    if (setRows && setRows.length !== sets) throw new Error(`Exercise ${index + 1} needs one entry for each set.`);
    return {
      name: name.slice(0, 100),
      sets,
      reps,
      weight: parseAmount(exercise.weight, `Exercise ${index + 1} weight`),
      ...(setRows?.length ? { setRows } : {}),
    };
  });
  const now = new Date();
  const createdAt = now.toISOString();
  const id = `workout_${now.getTime()}_${Math.random().toString(36).slice(2)}`;
  const factId = `${id}_fact`;
  const title = input.title.trim().slice(0, 100);
  const durationMinutes = parseAmount(input.durationMinutes, 'Duration');
  const notes = input.notes.trim().slice(0, 1000);
  const session: WorkoutEntry = {
    id,
    date: input.date,
    axis: 'body',
    title,
    exercises,
    durationMinutes,
    minutes: durationMinutes,
    notes,
    isBenchmarkAttempt: input.isBenchmarkAttempt,
    supportingFactIds: [factId],
    createdAt,
  };
  const log = {
    id: `${id}_log`,
    axis: 'body',
    type: 'gym_session',
    value: 1,
    date: input.date,
    title: title || 'Workout',
    sessionId: id,
    meta: { sessionId: id, exercises, notes, isBenchmarkAttempt: input.isBenchmarkAttempt },
    createdAt,
  };
  const fact = {
    id: factId,
    schemaVersion: 1,
    type: 'body.training.session',
    objectId: id,
    value: 1,
    meta: {
      domain: 'body',
      sessionId: id,
      sessionType: title || 'workout',
      durationMinutes,
      exerciseCount: exercises.length,
      exercises,
      isBenchmarkAttempt: input.isBenchmarkAttempt,
    },
    context: {},
    source: { type: 'manual' },
    occurredAt: new Date(`${input.date}T12:00:00`).toISOString(),
    recordedAt: createdAt,
    localDate: input.date,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    correctionOf: null,
    supersedes: null,
  };
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    await transaction.runAsync(
      'INSERT INTO gymSessions (id, date, axis, data) VALUES (?, ?, ?, ?)',
      session.id,
      session.date,
      session.axis,
      JSON.stringify(session),
    );
    await transaction.runAsync(
      'INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)',
      log.id,
      input.date,
      'body',
      'gym_session',
      JSON.stringify(log),
    );
    await transaction.runAsync(
      'INSERT INTO facts (id, type, objectId, localDate, data) VALUES (?, ?, ?, ?, ?)',
      fact.id,
      fact.type,
      fact.objectId,
      fact.localDate,
      JSON.stringify(fact),
    );
  });
  notifyActivityChanged();
  return session;
}

export function getWeekday(date: string): number {
  requireDate(date);
  return new Date(`${date}T12:00:00`).getDay();
}

export function formatBodyDate(date: string): string {
  if (date === localDateStr()) return 'Today';
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}
