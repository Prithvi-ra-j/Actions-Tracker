import { localDateStr, parseLocalDate, subtractDays } from '../core/dateHelpers';
import { aliasMatchRank } from '../core/aliasSearch';
import { notifyActivityChanged } from '../core/dataEvents';
import { DocumentRecord } from './repositories';
import { getDatabase, markSnapshotDirty } from './sqlite';
import { factsRepository, gymSessionsRepository, logsRepository, settingsRepository } from './launchRepositories';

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
  calories?: number;
  protein?: number;
  carbs?: number;
  fat?: number;
  fiber?: number;
  sodium?: number;
  createdAt: string;
};
export type ExerciseKind = 'strength' | 'bodyweight' | 'cardio';
export type SetEntry = { reps: number; weight: number; completed?: boolean; rpe?: number };
export type ExerciseEntry = {
  name: string;
  kind: ExerciseKind;
  sets: number;
  reps: number;
  weight: number;
  durationMinutes?: number;
  distanceKm?: number;
  holdSeconds?: number;
  setRows?: SetEntry[];
};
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
export type PlannedExercise = {
  name: string;
  kind: ExerciseKind;
  sets?: number;
  reps?: number;
  weight?: number;
  durationMinutes?: number;
  distanceKm?: number;
  holdSeconds?: number;
};
export type WorkoutPlanDay = {
  weekday: number;
  focus: string;
  isRest?: boolean;
  exercises: string[];
  items?: PlannedExercise[];
};
export type WorkoutPlan = {
  days: WorkoutPlanDay[];
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TARGET_SETTING = 'bodyNutritionTargets';
const PLAN_SETTING = 'bodyWeeklyWorkoutPlan';
const HIDE_NUTRITION_SETTING = 'bodyHideNutritionNumbers';
const SAVED_MEALS_SETTING = 'bodySavedMeals';
const MEAL_BUNDLES_SETTING = 'bodyMealBundles';

const COMMON_EXERCISES = [
  // Strength — Barbell & Free Weights
  'Barbell squat', 'Front squat', 'Box squat', 'Hack squat', 'Goblet squat', 'Bulgarian split squat', 'Split squat',
  'Reverse lunge', 'Walking lunge', 'Dumbbell lunge', 'Step-up', 'Conventional deadlift', 'Sumo deadlift',
  'Romanian deadlift', 'Dumbbell Romanian deadlift', 'Trap-bar deadlift', 'Good morning', 'Hip thrust',
  'Barbell bench press', 'Incline barbell press', 'Decline barbell press', 'Dumbbell bench press',
  'Incline dumbbell press', 'Dumbbell chest fly', 'Overhead press', 'Arnold press', 'Dumbbell shoulder press',
  'Lateral raise', 'Front raise', 'Rear delt fly', 'Bent-over barbell row', 'Pendlay row',
  'One-arm dumbbell row', 'Chest-supported dumbbell row', 'T-bar row', 'Barbell curl', 'Dumbbell curl',
  'Hammer curl', 'Preacher curl', 'Skull crusher', 'Overhead triceps extension', 'Shrug', 'Calf raise',
  'Seated calf raise', 'Farmer carry', 'Suitcase carry', 'Kettlebell swing', 'Turkish get-up',
  // Strength — Machines
  'Leg press', 'Leg extension', 'Seated leg curl', 'Lying leg curl', 'Hip abduction machine', 'Hip adduction machine',
  'Chest press machine', 'Incline chest press machine', 'Pec deck fly', 'Shoulder press machine',
  'Lat pulldown', 'Close-grip lat pulldown', 'Seated cable row', 'Machine row', 'Assisted pull-up',
  'Assisted dip', 'Smith machine squat', 'Smith machine bench press', 'Smith machine shoulder press',
  'Back extension machine', 'Ab crunch machine',
  // Strength — Cables
  'Cable fly', 'Low-to-high cable fly', 'High-to-low cable fly', 'Cable row', 'Single-arm cable row',
  'Cable face pull', 'Cable lateral raise', 'Cable bicep curl', 'Rope hammer curl', 'Triceps rope pushdown',
  'Straight-bar triceps pushdown', 'Overhead cable triceps extension', 'Cable woodchopper', 'Cable pull-through',
  'Cable crunch', 'Pallof press',
  // Strength — Dumbbell + Bodyweight / Hybrid Combos
  'Weighted pull-up', 'Weighted chin-up', 'Weighted dip', 'Weighted push-up', 'Dumbbell thruster',
  'Renegade row', 'Devil press', 'Man maker', 'Burpee with dumbbells', 'Weighted step-up',
  'Weighted glute bridge', 'Dumbbell clean and press',
  // Bodyweight & Calisthenics
  'Bodyweight squat', 'Jump squat', 'Glute bridge', 'Single-leg glute bridge', 'Push-up', 'Incline push-up',
  'Knee push-up', 'Diamond push-up', 'Archer push-up', 'Pike push-up', 'Pull-up', 'Chin-up',
  'Inverted row', 'Dips', 'Bench dip', 'Handstand hold', 'L-sit hold', 'Dead hang',
  'Plank', 'Side plank', 'Hollow hold', 'Wall sit', 'Dead bug', 'Bird dog',
  'Crunch', 'Bicycle crunch', 'Reverse crunch', 'Leg raise', 'Hanging knee raise', 'Hanging leg raise',
  'Russian twist', 'Mountain climber', 'Burpee', 'Jumping jack', 'High knees',
  // Cardio & Conditioning
  'Brisk walk', 'Incline treadmill walk', 'Easy jog', 'Running', 'Tempo run', 'Interval sprints',
  'Hiking', 'StairMaster', 'Stair climbing', 'Stationary bike', 'Assault bike', 'Outdoor cycling',
  'Indoor rowing', 'Swimming', 'Elliptical', 'Jump rope', 'Battle ropes', 'Sled push', 'Sled pull',
  'Dancing', 'Table tennis', 'Badminton', 'Football', 'Basketball', 'Cricket',
] as const;

export const STARTER_WORKOUT_TEMPLATES = [
  { title: 'Full body basics', exercises: ['Goblet squat', 'Push-up', 'One-arm dumbbell row', 'Glute bridge'] },
  { title: 'Upper body', exercises: ['Dumbbell bench press', 'Lat pulldown', 'Overhead press', 'Cable face pull'] },
  { title: 'Lower body', exercises: ['Barbell squat', 'Romanian deadlift', 'Leg press', 'Seated leg curl'] },
  { title: 'Gentle movement', exercises: ['Brisk walk', 'Bodyweight squat', 'Bird dog'] },
] as const;

const KNOWN_EXERCISE_MAP = new Map<string, string>(COMMON_EXERCISES.map(name => [name.toLowerCase(), name]));
const CARDIO_NAME = /\b(cardio|run|running|jog|jogging|sprint|sprints|walk|walking|bike|biking|cycle|cycling|rowing|rower|swim|swimming|elliptical|treadmill|stairmaster|stair climbing|jump rope|battle ropes|sled push|sled pull|spin class|hike|hiking|dancing|table tennis|badminton|football|basketball|cricket)\b/i;
const WEIGHTED_STRENGTH_NAME = /\b(barbell|dumbbell|kettlebell|cable|machine|smith|weighted|press|squat|deadlift|row|pulldown|curl|pushdown|extension|raise|fly|flye|lunge|step-up|hip thrust|leg press|pec deck|woodchopper|pallof|thruster|shrug|carry|clean|calf raise|rdl|ohp|turkish get-up|devil press|man maker|good morning|pull-through|face pull)\b/i;
const PURE_BODYWEIGHT_NAME = /\b(bodyweight|plank|push.?up|pull.?up|chin.?up|dip|dips|dead hang|handstand|l-sit|hollow hold|wall sit|dead bug|bird dog|jumping jack|burpee|mountain climber|crunch|leg raise|knee raise|russian twist|high knees|glute bridge|inverted row|jump squat)\b/i;

export function isKnownExercise(name: string): boolean {
  return KNOWN_EXERCISE_MAP.has(name.trim().toLowerCase());
}

export function inferExerciseKind(name: string): ExerciseKind {
  const clean = name.trim();
  if (CARDIO_NAME.test(clean) && !/cable row|barbell row|dumbbell row|machine row|inverted row|t-bar row|upright row|renegade row/i.test(clean)) return 'cardio';
  if (/bodyweight squat|jump squat|inverted row|glute bridge|burpee(?! with dumbbells)/i.test(clean) && !/weighted|dumbbell|barbell/i.test(clean)) return 'bodyweight';
  if (WEIGHTED_STRENGTH_NAME.test(clean) && !/assisted/i.test(clean)) return 'strength';
  if (/assisted pull-up|assisted dip/i.test(clean)) return 'strength';
  if (PURE_BODYWEIGHT_NAME.test(clean)) return 'bodyweight';
  return 'strength';
}

export type SavedMeal = Pick<FoodEntry, 'title' | 'meal' | 'serving' | 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sodium'>;
export type MealCopyItem = Pick<SavedMeal, 'title' | 'meal' | 'serving'> & NutritionValues;
export type MealBundle = { id: string; title: string; items: MealCopyItem[] };
export type FoodSuggestion = {
  title: string;
  serving: string;
  meal?: MealName;
  source: 'recent' | 'saved' | 'curated';
  nutrition?: Pick<FoodEntry, 'calories' | 'protein' | 'carbs' | 'fat' | 'fiber' | 'sodium'>;
};
export type BodyWellnessEntry = DocumentRecord & {
  date: string;
  axis: 'body';
  type: 'water' | 'sleep';
  amount: number;
  unit: 'ml' | 'hours';
  createdAt: string;
};

const CURATED_INDIA_FOODS = [
  'Idli', 'Plain dosa', 'Masala dosa', 'Sambar', 'Coconut chutney', 'Poha',
  'Upma', 'Roti / chapati', 'Phulka', 'Plain rice', 'Dal', 'Toor dal', 'Moong dal',
  'Rajma', 'Chole', 'Chana', 'Paneer', 'Paneer bhurji', 'Curd / dahi', 'Chaas / buttermilk',
  'Lassi', 'Khichdi', 'Aloo paratha', 'Paneer paratha', 'Besan chilla', 'Moong dal chilla',
  'Vegetable pulao', 'Lemon rice', 'Thepla', 'Sprouts chaat', 'Makhana', 'Sattu drink',
  'Egg / anda', 'Boiled eggs', 'Omelette', 'Chicken breast', 'Chicken curry', 'Fish curry',
  'Tofu', 'Oats', 'Whey protein', 'Peanut butter', 'Milk / doodh', 'Chai',
  'Banana', 'Apple', 'Almonds / badam', 'Sabzi',
] as const;

const FOOD_ALIASES: Record<string, string[]> = {
  'roti / chapati': ['roti', 'chapati', 'chappati', 'phulka', 'fulka', 'gehu'],
  'plain rice': ['rice', 'chawal', 'bhat', 'anna'],
  'dal': ['dal', 'daal', 'dahl', 'lentil'],
  'curd / dahi': ['curd', 'dahi', 'yogurt', 'perugu', 'thayir'],
  'chaas / buttermilk': ['chaas', 'chhas', 'buttermilk', 'mattha'],
  'egg / anda': ['egg', 'eggs', 'anda', 'ande', 'muttai', 'guddu'],
  'chicken breast': ['chicken', 'murgi', 'murga', 'kodi'],
  'chicken curry': ['chicken', 'murgi', 'murga'],
  'milk / doodh': ['milk', 'doodh', 'dudh', 'paal'],
  'banana': ['banana', 'kela', 'kele'],
  'almonds / badam': ['almond', 'almonds', 'badam'],
  'chole': ['chole', 'chana', 'chickpea', 'kabuli'],
  'paneer': ['paneer', 'panir', 'cottage cheese'],
  'sattu drink': ['sattu', 'satttu'],
  'whey protein': ['whey', 'protein', 'shake'],
  'sabzi': ['sabzi', 'sabji', 'subzi', 'bhaji', 'veg'],
};

const SAVED_WORKOUTS_SETTING = 'bodySavedWorkouts';
export type SavedWorkoutTemplate = { title: string; exercises: string[] };

export async function loadSavedWorkouts(): Promise<SavedWorkoutTemplate[]> {
  const record = await settingsRepository.getById(SAVED_WORKOUTS_SETTING);
  if (!Array.isArray(record?.value)) return [];
  return record.value.filter(
    (item): item is SavedWorkoutTemplate =>
      typeof item === 'object' &&
      item !== null &&
      typeof (item as SavedWorkoutTemplate).title === 'string' &&
      Array.isArray((item as SavedWorkoutTemplate).exercises),
  );
}

export async function saveWorkoutTemplate(template: SavedWorkoutTemplate): Promise<SavedWorkoutTemplate[]> {
  const title = template.title.trim();
  if (!title) throw new Error('Enter a workout name before saving.');
  const seen = new Set<string>();
  const exercises: string[] = [];
  for (const raw of template.exercises) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) throw new Error(`Duplicate exercise: ${clean}. Remove the duplicate first.`);
    seen.add(key);
    exercises.push(clean);
  }
  if (!exercises.length) throw new Error('Add at least one exercise.');
  const existing = await loadSavedWorkouts();
  if (existing.some(item => item.title.trim().toLowerCase() === title.toLowerCase())) {
    throw new Error(`A workout named "${title}" already exists. Choose a different name.`);
  }
  const next = [{ title, exercises }, ...existing].slice(0, 20);
  await settingsRepository.create({ id: SAVED_WORKOUTS_SETTING, key: SAVED_WORKOUTS_SETTING, value: next });
  return next;
}

export function getFoodSuggestions(
  query: string,
  recent: readonly SavedMeal[],
  savedMeals: readonly SavedMeal[],
): FoodSuggestion[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const loggedOptions: FoodSuggestion[] = [
    ...recent.map(entry => ({
      title: entry.title,
      serving: entry.serving,
      meal: entry.meal,
      source: 'recent' as const,
      nutrition: {
        calories: entry.calories,
        protein: entry.protein,
        carbs: entry.carbs,
        fat: entry.fat,
        fiber: entry.fiber,
        sodium: entry.sodium,
      },
    })),
    ...savedMeals.map(entry => ({
      title: entry.title,
      serving: entry.serving,
      meal: entry.meal,
      source: 'saved' as const,
      nutrition: {
        calories: entry.calories,
        protein: entry.protein,
        carbs: entry.carbs,
        fat: entry.fat,
        fiber: entry.fiber,
        sodium: entry.sodium,
      },
    })),
  ];
  const knownTitles = new Set(loggedOptions.map(option => option.title.trim().toLocaleLowerCase()));
  const curatedOptions: FoodSuggestion[] = CURATED_INDIA_FOODS
    .filter(title => !knownTitles.has(title.toLocaleLowerCase()))
    .map(title => ({ title, serving: '', source: 'curated' }));
  const seen = new Set<string>();
  return [...loggedOptions, ...curatedOptions]
    .map(option => ({ option, rank: normalizedQuery ? aliasMatchRank(normalizedQuery, option.title, FOOD_ALIASES[option.title.toLocaleLowerCase()]) : 0 }))
    .filter(item => Number.isFinite(item.rank))
    .sort((a, b) => a.rank - b.rank)
    .map(item => item.option)
    .filter(option => {
      const key = `${option.title.trim().toLocaleLowerCase()}|${option.serving.trim().toLocaleLowerCase()}`;
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 12);
}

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
  return { days: WEEKDAYS.map((_, weekday) => ({ weekday, focus: '', isRest: false, exercises: [], items: [] })) };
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
  const kind: ExerciseKind = raw.kind === 'strength' || raw.kind === 'bodyweight' || raw.kind === 'cardio'
    ? raw.kind
    : inferExerciseKind(name);
  const finiteNumber = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
  const legacySets = kind === 'cardio' ? 0 : Math.max(1, Math.min(20, Math.floor(finiteNumber(raw.sets, 1))));
  const legacyReps = kind === 'cardio'
    ? 0
    : kind === 'bodyweight'
      ? Math.floor(finiteNumber(raw.reps, 0))
      : Math.max(1, Math.floor(finiteNumber(raw.reps, 1)));
  const legacyWeight = kind === 'strength' ? finiteNumber(raw.weight, 0) : 0;
  const sourceRows = kind === 'cardio' || !Array.isArray(raw.setRows) ? [] : raw.setRows;
  const setRows = sourceRows.slice(0, 20).map(row => {
    const set = row && typeof row === 'object' ? row as Record<string, unknown> : {};
    return {
      reps: kind === 'bodyweight'
        ? Math.floor(finiteNumber(set.reps, legacyReps))
        : Math.max(1, Math.floor(finiteNumber(set.reps, legacyReps))),
      weight: kind === 'strength' ? finiteNumber(set.weight, legacyWeight) : 0,
      ...(typeof set.completed === 'boolean' ? { completed: set.completed } : {}),
      ...(typeof set.rpe === 'number' && Number.isFinite(set.rpe) && set.rpe >= 1 && set.rpe <= 10 ? { rpe: set.rpe } : {}),
    };
  });
  while (setRows.length < legacySets) setRows.push({ reps: legacyReps, weight: legacyWeight });
  return {
    name,
    kind,
    sets: setRows.length,
    reps: legacyReps,
    weight: legacyWeight,
    ...(kind === 'cardio' ? {
      ...(finiteNumber(raw.durationMinutes, 0) > 0 ? { durationMinutes: finiteNumber(raw.durationMinutes, 0) } : {}),
      ...(finiteNumber(raw.distanceKm, 0) > 0 ? { distanceKm: finiteNumber(raw.distanceKm, 0) } : {}),
    } : {}),
    ...(kind === 'bodyweight' && finiteNumber(raw.holdSeconds, 0) > 0
      ? { holdSeconds: finiteNumber(raw.holdSeconds, 0) }
      : {}),
    setRows,
  };
}

const EXERCISE_ALIASES: Record<string, string[]> = {
  'romanian deadlift': ['rdl', 'stiff leg', 'sldl'],
  'dumbbell romanian deadlift': ['db rdl', 'rdl'],
  'conventional deadlift': ['dl', 'deadlift'],
  'overhead press': ['ohp', 'military press', 'shoulder press'],
  'barbell bench press': ['bp', 'bench', 'flat bench'],
  'dumbbell bench press': ['db bench', 'bench'],
  'incline barbell press': ['incline bench'],
  'incline dumbbell press': ['incline db'],
  'lat pulldown': ['lat pull', 'pulldown', 'pull down'],
  'one-arm dumbbell row': ['db row', 'dumbbell row', 'single arm row'],
  'bulgarian split squat': ['bss', 'split squat'],
  'push-up': ['pushup', 'push up'],
  'pull-up': ['pullup', 'pull up', 'chin up', 'chinup'],
  'badminton': ['baddy', 'shuttle'],
  'table tennis': ['tt', 'ping pong'],
  'running': ['run', 'jog'],
  'brisk walk': ['walk', 'walking'],
};

export function getExerciseLibrary(query = '', recent: string[] = []): string[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const seen = new Set<string>();
  const ordered = [...recent, ...COMMON_EXERCISES].filter(name => {
    const key = name.trim().toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!normalizedQuery) return ordered.slice(0, 12);
  return ordered
    .map(name => ({ name, rank: aliasMatchRank(normalizedQuery, name, EXERCISE_ALIASES[name.toLocaleLowerCase()]) }))
    .filter(item => Number.isFinite(item.rank))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 12)
    .map(item => item.name);
}

function validateSavedMeals(value: unknown): SavedMeal[] {
  if (!Array.isArray(value)) return [];
  return value.filter((candidate): candidate is SavedMeal => {
    if (!candidate || typeof candidate !== 'object') return false;
    const meal = candidate as Record<string, unknown>;
    return typeof meal.title === 'string'
      && typeof meal.serving === 'string'
      && ['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(String(meal.meal))
      && NUTRITION_FIELDS.every(({ key }) => meal[key] === undefined || (typeof meal[key] === 'number' && Number.isFinite(meal[key]) && (meal[key] as number) >= 0))
      && NUTRITION_FIELDS.some(({ key }) => typeof meal[key] === 'number' && Number.isFinite(meal[key]) && (meal[key] as number) >= 0);
  });
}

export function normalizePlannedExercise(raw: unknown): PlannedExercise | null {
  if (typeof raw === 'string') {
    const name = raw.trim().slice(0, 100);
    if (!name) return null;
    const kind = inferExerciseKind(name);
    return kind === 'cardio'
      ? { name, kind }
      : { name, kind, sets: 3, reps: kind === 'bodyweight' ? 10 : 10 };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 100) : '';
  if (!name) return null;
  const kind: ExerciseKind = obj.kind === 'strength' || obj.kind === 'bodyweight' || obj.kind === 'cardio'
    ? obj.kind
    : inferExerciseKind(name);
  const posNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
  const posInt = (v: unknown, max: number) => {
    const n = posNum(v);
    return n !== undefined ? Math.min(max, Math.max(1, Math.round(n))) : undefined;
  };
  if (kind === 'cardio') {
    const distanceKm = posNum(obj.distanceKm);
    const durationMinutes = posNum(obj.durationMinutes);
    return {
      name,
      kind,
      ...(distanceKm !== undefined ? { distanceKm: Math.round(distanceKm * 100) / 100 } : {}),
      ...(durationMinutes !== undefined ? { durationMinutes: Math.round(durationMinutes * 10) / 10 } : {}),
    };
  }
  const sets = posInt(obj.sets, 20);
  const reps = posInt(obj.reps, 500);
  const weight = kind === 'strength' ? posNum(obj.weight) : undefined;
  const holdSeconds = kind === 'bodyweight' ? posInt(obj.holdSeconds, 3600) : undefined;
  return {
    name,
    kind,
    ...(sets !== undefined ? { sets } : { sets: 3 }),
    ...(reps !== undefined ? { reps } : {}),
    ...(weight !== undefined ? { weight } : {}),
    ...(holdSeconds !== undefined ? { holdSeconds } : {}),
  };
}

export function validatePlan(value: unknown): WorkoutPlan {
  if (!value || typeof value !== 'object' || !Array.isArray((value as WorkoutPlan).days) || (value as WorkoutPlan).days.length !== 7) {
    throw new Error('Saved weekly routine is invalid.');
  }
  const days: WorkoutPlanDay[] = (value as WorkoutPlan).days.map((day: unknown, weekday) => {
    if (!day || typeof day !== 'object' || Array.isArray(day)) {
      throw new Error('Saved weekly routine is invalid.');
    }
    const candidate = day as { weekday?: unknown; focus?: unknown; isRest?: unknown; exercises?: unknown; items?: unknown };
    if (
      candidate.weekday !== weekday
      || typeof candidate.focus !== 'string'
      || !Array.isArray(candidate.exercises)
    ) {
      throw new Error('Saved weekly routine is invalid.');
    }
    const focus = candidate.focus.trim();
    if (focus.length > 100) throw new Error('Saved weekly routine is invalid.');
    const rawExercises: unknown[] = candidate.exercises;
    if (rawExercises.some(name => typeof name !== 'string')) throw new Error('Saved weekly routine is invalid.');
    const legacyExercises = rawExercises.filter((name): name is string => typeof name === 'string').map(name => name.trim()).filter(Boolean);
    if (legacyExercises.length > 30 || legacyExercises.some(name => name.length > 100)) {
      throw new Error('Saved weekly routine is invalid.');
    }

    const rawItems = Array.isArray(candidate.items) ? candidate.items : null;
    const items = (rawItems ?? legacyExercises)
      .map(normalizePlannedExercise)
      .filter((item): item is PlannedExercise => item !== null)
      .slice(0, 30);
    const exercises = items.map(item => item.name);
    const isRest = candidate.isRest === true;

    return {
      weekday,
      focus,
      isRest,
      exercises,
      items,
    };
  });
  return { days };
}

export async function loadBodyTrackingSettings() {
  const db = await getDatabase();
  const [targetSetting, planSetting, hiddenSetting, mealsSetting, bundlesSetting] = await Promise.all([
    settingsRepository.read(db, TARGET_SETTING),
    settingsRepository.read(db, PLAN_SETTING),
    settingsRepository.read(db, HIDE_NUTRITION_SETTING),
    settingsRepository.read(db, SAVED_MEALS_SETTING),
    settingsRepository.read(db, MEAL_BUNDLES_SETTING),
  ]);
  return {
    targets: targetSetting?.value === undefined ? {} : validateTargets(targetSetting.value),
    plan: planSetting?.value === undefined ? emptyPlan() : validatePlan(planSetting.value),
    hideNutritionNumbers: hiddenSetting?.value === true,
    savedMeals: validateSavedMeals(mealsSetting?.value),
    mealBundles: readMealBundles(bundlesSetting?.value),
  };
}

export async function readVitalityHistory(date: string, section: 'Train' | 'Fuel' | 'Records') {
  const db = await getDatabase();
  if (section === 'Train') {
    const sessions = await db.getAllAsync<{ data: string }>(
      `SELECT data FROM gymSessions WHERE date BETWEEN ? AND ?
       UNION ALL
       SELECT data FROM (SELECT data FROM gymSessions WHERE date < ? ORDER BY date DESC LIMIT 24)`,
      subtractDays(date, 6), date, subtractDays(date, 6),
    );
    return { sessions: sessions.map(row => JSON.parse(row.data) as DocumentRecord), logs: [] };
  }
  if (section === 'Fuel') {
    const first = subtractDays(date, 1);
    const rows = await db.getAllAsync<{ data: string }>(
      `SELECT data FROM logs WHERE date BETWEEN ? AND ? AND type IN ('meal', 'water', 'sleep')
       UNION ALL
       SELECT data FROM (SELECT data FROM logs WHERE (date < ? OR date > ?) AND type = 'meal' ORDER BY date DESC LIMIT 120)`,
      first, date, first, date,
    );
    return { sessions: [], logs: rows.map(row => JSON.parse(row.data) as DocumentRecord) };
  }
  const [sessions, rows] = await Promise.all([
    gymSessionsRepository.readAll(db),
    db.getAllAsync<{ data: string }>("SELECT data FROM logs WHERE type IN ('meal', 'water', 'sleep', 'personal_record')"),
  ]);
  return { sessions, logs: rows.map(row => JSON.parse(row.data) as DocumentRecord) };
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
  replaceExisting?: boolean;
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
  if (input.replaceExisting) {
    await db.runAsync('DELETE FROM logs WHERE date = ? AND type = ?', input.date, input.type);
  }
  await db.runAsync('INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)', entry.id, entry.date, entry.axis, entry.type, JSON.stringify(entry));
  notifyActivityChanged();
  return entry;
}

type FoodEntryInput = {
  date: string;
  name: string;
  meal: MealName;
  serving: string;
  calories?: string | number;
  protein?: string | number;
  carbs?: string | number;
  fat?: string | number;
  fiber?: string | number;
  sodium?: string | number;
};

function buildFoodEntry(input: FoodEntryInput): FoodEntry {
  const title = input.name.trim();
  if (!title) throw new Error('Enter a food name.');
  if (title.length > 100) throw new Error('Food name must be 100 characters or fewer.');
  requireDate(input.date);
  if (!['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(input.meal)) {
    throw new Error('Choose a meal.');
  }
  const createdAt = new Date().toISOString();
  const id = `food_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const nutrition: NutritionValues = {};
  for (const { key, label } of NUTRITION_FIELDS) {
    const value = input[key];
    if (value !== undefined && String(value).trim()) nutrition[key] = parseAmount(value, label);
  }
  return {
    id,
    date: input.date,
    axis: 'body',
    type: 'meal',
    title,
    meal: input.meal,
    serving: input.serving.trim().slice(0, 80),
    ...nutrition,
    createdAt,
  };
}

export async function saveFoodEntry(input: FoodEntryInput): Promise<FoodEntry> {
  const entry = buildFoodEntry(input);
  const db = await getDatabase();
  await db.runAsync(
    'INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)',
    entry.id,
    entry.date,
    entry.axis,
    entry.type,
    JSON.stringify(entry),
  );
  markSnapshotDirty(db);
  notifyActivityChanged();
  return entry;
}

export function mealItems(entries: readonly DocumentRecord[], date: string, meal: MealName): MealCopyItem[] {
  return entries.filter(item => item.type === 'meal' && item.date === date &&
    (item.meal === meal || (meal === 'Snack' && item.meal == null)) && typeof item.title === 'string' && item.title.trim())
    .map(item => ({
      title: String(item.title), meal, serving: typeof item.serving === 'string' ? item.serving : '',
      ...recordedNutrition(item),
    }));
}

function recordedNutrition(item: Record<string, unknown>): NutritionValues {
  const amounts: NutritionValues = {};
  for (const { key } of NUTRITION_FIELDS) {
    const value = item[key];
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) amounts[key] = value;
  }
  return amounts;
}

function readMealBundles(value: unknown): MealBundle[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) => {
    if (!item || typeof item !== 'object') return [];
    const { id, title, items: raw } = item as Record<string, unknown>;
    if (typeof id !== 'string' || typeof title !== 'string' || !Array.isArray(raw) || !raw.length) return [];
    const candidates: unknown[] = raw;
    const items = candidates.filter((meal): meal is Pick<MealCopyItem, 'title' | 'serving' | 'meal'> & Record<string, unknown> => {
      if (!meal || typeof meal !== 'object') return false;
      const entry = meal as Record<string, unknown>;
      return typeof entry.title === 'string' && typeof entry.serving === 'string' &&
        typeof entry.meal === 'string' && ['Breakfast', 'Lunch', 'Dinner', 'Snack'].includes(entry.meal);
    });
    return items.length === candidates.length
      ? [{ id, title, items: items.map(meal => ({
          title: meal.title, serving: meal.serving, meal: meal.meal, ...recordedNutrition(meal),
        })) }]
      : [];
  });
}

export async function changeMealBundle(change: { title: string; items: MealCopyItem[] } | { removeId: string }) {
  const db = await getDatabase();
  let bundles: MealBundle[] = [];
  await db.withExclusiveTransactionAsync(async transaction => {
    const existing = readMealBundles((await settingsRepository.read(transaction, MEAL_BUNDLES_SETTING))?.value);
    bundles = 'removeId' in change
      ? existing.filter(bundle => bundle.id !== change.removeId)
      : [{ id: `bundle_${Date.now()}_${Math.random().toString(36).slice(2)}`, ...change }, ...existing];
    await settingsRepository.write(transaction, { id: MEAL_BUNDLES_SETTING, key: MEAL_BUNDLES_SETTING, value: bundles });
  });
  markSnapshotDirty(db);
  return bundles;
}

function scaleMealItem(item: MealCopyItem, portion: number): MealCopyItem {
  if (!Number.isFinite(portion) || portion < 0.5 || portion > 2) throw new Error('Choose a portion between ½× and 2×.');
  if (portion === 1) return item;
  const amounts: NutritionValues = {};
  for (const { key } of NUTRITION_FIELDS) {
    const value = item[key];
    if (value !== undefined) amounts[key] = Math.round(value * portion * 100) / 100;
  }
  const serving = /^(\d+(?:\.\d+)?)(\s+.*)?$/.exec(item.serving.trim());
  const scaledServing = serving
    ? `${Math.round(Number(serving[1]) * portion * 100) / 100}${serving[2] ?? ''}`
    : `${portion}× ${item.serving || 'original portion'}`;
  return { ...item, ...amounts, serving: scaledServing };
}

export async function repeatMealItems(date: string, items: readonly MealCopyItem[], portion: number) {
  requireDate(date);
  const createdAt = new Date().toISOString();
  const entries = items.map(item => ({
    id: `food_${Date.now()}_${Math.random().toString(36).slice(2)}`,
    date, axis: 'body', type: 'meal', createdAt, ...scaleMealItem(item, portion),
  }));
  if (!entries.length) return;
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    for (const entry of entries) await logsRepository.write(transaction, entry);
  });
  markSnapshotDirty(db);
  notifyActivityChanged();
}

export async function removeFoodEntry(id: string) {
  if (!id) throw new Error('A food entry ID is required.');
  const db = await getDatabase();
  await db.runAsync('DELETE FROM logs WHERE id = ? AND type = ?', id, 'meal');
  notifyActivityChanged();
}

export type WorkoutEntryInput = {
  date: string;
  title: string;
  durationMinutes: string | number;
  notes: string;
  isBenchmarkAttempt: boolean;
  exercises: {
    name: string;
    kind?: ExerciseKind;
    sets: string | number;
    reps: string | number;
    weight: string | number;
    durationMinutes?: string | number;
    distanceKm?: string | number;
    holdSeconds?: string | number;
    setRows?: { reps: string | number; weight: string | number; completed?: boolean; rpe?: string | number }[];
  }[];
};

function normalizeWorkoutExercises(input: WorkoutEntryInput['exercises']): ExerciseEntry[] {
  if (!input.length) throw new Error('Add at least one exercise.');
  return input.map((exercise, index) => {
    const name = exercise.name.trim();
    if (!name) throw new Error(`Exercise ${index + 1} needs a name.`);
    const kind: ExerciseKind = exercise.kind === 'strength' || exercise.kind === 'bodyweight' || exercise.kind === 'cardio'
      ? exercise.kind
      : inferExerciseKind(name);
    if (kind === 'cardio') {
      return {
        name: name.slice(0, 100),
        kind,
        sets: 0,
        reps: 0,
        weight: 0,
        ...(parseAmount(exercise.durationMinutes, `Exercise ${index + 1} duration`) > 0
          ? { durationMinutes: parseAmount(exercise.durationMinutes, `Exercise ${index + 1} duration`) }
          : {}),
        ...(parseAmount(exercise.distanceKm, `Exercise ${index + 1} distance`) > 0
          ? { distanceKm: parseAmount(exercise.distanceKm, `Exercise ${index + 1} distance`) }
          : {}),
      };
    }

    const sets = parseAmount(exercise.sets, `Exercise ${index + 1} sets`, true);
    const reps = parseAmount(exercise.reps, `Exercise ${index + 1} reps`, kind === 'strength');
    const holdSeconds = kind === 'bodyweight'
      ? parseAmount(exercise.holdSeconds, `Exercise ${index + 1} hold time`)
      : 0;
    if (!Number.isInteger(sets) || sets < 1 || sets > 20 || !Number.isInteger(reps) || reps < (kind === 'strength' ? 1 : 0)) {
      throw new Error(`Exercise ${index + 1} needs 1–20 sets and a valid rep count.`);
    }
    const setRows = exercise.setRows?.map((set, setIndex) => {
      const setReps = parseAmount(set.reps, `Exercise ${index + 1} set ${setIndex + 1} reps`, kind === 'strength');
      if (!Number.isInteger(setReps) || setReps < (kind === 'strength' ? 1 : 0)) {
        throw new Error(`Exercise ${index + 1} set ${setIndex + 1} reps must be a whole number.`);
      }
      const rpe = set.rpe === undefined ? undefined : parseAmount(set.rpe, `Exercise ${index + 1} set ${setIndex + 1} effort`);
      if (rpe !== undefined && (rpe < 1 || rpe > 10)) throw new Error(`Exercise ${index + 1} set ${setIndex + 1} effort must be between 1 and 10.`);
      return {
        reps: setReps,
        weight: kind === 'strength' ? parseAmount(set.weight, `Exercise ${index + 1} set ${setIndex + 1} weight`) : 0,
        ...(typeof set.completed === 'boolean' ? { completed: set.completed } : {}),
        ...(rpe === undefined ? {} : { rpe }),
      };
    });
    if (setRows && setRows.length !== sets) throw new Error(`Exercise ${index + 1} needs one entry for each set.`);
    const hasReps = setRows ? setRows.some(set => set.reps > 0) : reps > 0;
    if (kind === 'bodyweight' && !hasReps && holdSeconds === 0) {
      throw new Error(`${name} needs reps or a hold time (or remove it before saving).`);
    }
    return {
      name: name.slice(0, 100),
      kind,
      sets,
      reps,
      weight: kind === 'strength' ? parseAmount(exercise.weight, `Exercise ${index + 1} weight`) : 0,
      ...(kind === 'bodyweight' && holdSeconds > 0 ? { holdSeconds } : {}),
      ...(setRows?.length ? { setRows } : {}),
    };
  });
}

function createWorkoutRecords(input: WorkoutEntryInput, id: string, createdAt: string, exercises: ExerciseEntry[], factId: string) {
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
  return { session, log, fact };
}

export async function saveWorkoutEntry(input: WorkoutEntryInput, options: { finishActiveDraft?: boolean } = {}): Promise<WorkoutEntry> {
  requireDate(input.date);
  const exercises = normalizeWorkoutExercises(input.exercises);
  const now = new Date();
  const createdAt = now.toISOString();
  const id = `workout_${now.getTime()}_${Math.random().toString(36).slice(2)}`;
  const factId = `${id}_fact`;
  const { session, log, fact } = createWorkoutRecords(input, id, createdAt, exercises, factId);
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
    if (options.finishActiveDraft) await settingsRepository.remove(transaction, 'activeWorkoutDraft');
  });
  markSnapshotDirty(db);
  notifyActivityChanged();
  return session;
}

export async function updateWorkoutEntry(id: string, input: WorkoutEntryInput): Promise<WorkoutEntry> {
  if (!id) throw new Error('A workout ID is required.');
  requireDate(input.date);
  const exercises = normalizeWorkoutExercises(input.exercises);
  const logId = `${id}_log`;
  const db = await getDatabase();
  let session!: WorkoutEntry;
  await db.withExclusiveTransactionAsync(async transaction => {
    const existing = await gymSessionsRepository.read(transaction, id) as WorkoutEntry | null;
    if (!existing) throw new Error('This workout is no longer available.');
    const factId = existing.supportingFactIds?.[0] || `${id}_fact`;
    const legacyLog = await logsRepository.read(transaction, id);
    const existingLog = legacyLog?.type === 'gym_session' ? legacyLog : await logsRepository.read(transaction, logId);
    const existingFact = await factsRepository.read(transaction, factId);
    const createdAt = typeof existing.createdAt === 'string' ? existing.createdAt : new Date().toISOString();
    const { session: updatedSession, log, fact } = createWorkoutRecords(input, id, createdAt, exercises, factId);
    session = { ...existing, ...updatedSession };
    const logRecord = { ...existingLog, ...log, id: existingLog?.id ?? logId };
    const factRecord = { ...existingFact, ...fact };
    const result = await transaction.runAsync(
      'UPDATE gymSessions SET date = ?, axis = ?, data = ? WHERE id = ?',
      session.date,
      session.axis,
      JSON.stringify(session),
      id,
    );
    if (!result.changes) throw new Error('This workout is no longer available.');
    await transaction.runAsync(
      'INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET date = excluded.date, axis = excluded.axis, type = excluded.type, data = excluded.data',
      logRecord.id,
      input.date,
      'body',
      'gym_session',
      JSON.stringify(logRecord),
    );
    await transaction.runAsync(
      'INSERT INTO facts (id, type, objectId, localDate, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET type = excluded.type, objectId = excluded.objectId, localDate = excluded.localDate, data = excluded.data',
      factRecord.id,
      factRecord.type,
      factRecord.objectId,
      factRecord.localDate,
      JSON.stringify(factRecord),
    );
  });
  markSnapshotDirty(db);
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
