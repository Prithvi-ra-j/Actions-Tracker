import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardTypeOptions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import { addDays, localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { DocumentRecord } from '../../src/db/repositories';
import {
  ExerciseEntry,
  CURATED_INDIA_FOODS,
  FoodEntry,
  MealName,
  NutritionKey,
  NutritionValues,
  NUTRITION_FIELDS,
  WorkoutEntry,
  WorkoutPlan,
  SavedMeal,
  STARTER_WORKOUT_TEMPLATES,
  ExerciseKind,
  FoodSuggestion,
  getExerciseLibrary,
  getFoodSuggestions,
  formatBodyDate,
  getWeekday,
  inferExerciseKind,
  loadBodyTrackingSettings,
  normalizeExerciseEntry,
  removeFoodEntry,
  saveBodyWellnessEntry,
  saveFoodEntry,
  saveHideNutritionNumbers,
  saveMealTemplate,
  saveNutritionTargets,
  saveWorkoutEntry,
  saveWorkoutPlan,
  updateWorkoutEntry,
} from '../../src/db/bodyTracking';
import { gymSessionsRepository, logsRepository } from '../../src/db/launchRepositories';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { BodySection, useBodySection } from '../../src/ui/bodySection';
import { MotionItem } from '../../src/ui/MotionItem';
import { MotionProgress } from '../../src/ui/MotionProgress';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MEALS: MealName[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const labelStyle = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, lineHeight: 12, letterSpacing: 1, textTransform: 'uppercase' as const };
const inputStyle = { minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 16, paddingVertical: 12, marginTop: 6, fontFamily: 'Geist_400Regular', fontSize: 14 };
const cardStyle = { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 12 };
const fieldLabelStyle = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, lineHeight: 12, letterSpacing: 0.6, textTransform: 'uppercase' as const };

type FoodDraft = {
  name: string;
  meal: MealName;
  serving: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  sodium: string;
};
type SetDraft = { reps: string; weight: string; completed?: boolean };
type ExerciseDraft = {
  name: string;
  kind: ExerciseKind;
  kindExplicit: boolean;
  sets: string;
  reps: string;
  weight: string;
  durationMinutes: string;
  distanceKm: string;
  holdSeconds: string;
  setRows: SetDraft[];
};
type WorkoutDraft = {
  title: string;
  durationMinutes: string;
  notes: string;
  isBenchmarkAttempt: boolean;
  exercises: ExerciseDraft[];
};

function emptyFood(): FoodDraft {
  return { name: '', meal: 'Snack', serving: '', calories: '', protein: '', carbs: '', fat: '', fiber: '', sodium: '' };
}

function blankExercise(name = ''): ExerciseDraft {
  const kind = inferExerciseKind(name);
  const defaultReps = kind === 'bodyweight' ? '' : '10';
  const setRows = Array.from({ length: 3 }, () => ({ reps: defaultReps, weight: '', completed: false }));
  return {
    name,
    kind,
    kindExplicit: false,
    sets: '3',
    reps: defaultReps,
    weight: '',
    durationMinutes: '',
    distanceKm: '',
    holdSeconds: '',
    setRows,
  };
}

function formatClock(seconds: number) {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  return `${String(minutes).padStart(2, '0')}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`;
}

function display(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

function numeric(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function Field({
  label,
  value,
  onChange,
  keyboardType = 'default',
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flex: 1, minWidth: 0, marginBottom: 12 }}>
      <Text style={fieldLabelStyle}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChange}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType={keyboardType}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[inputStyle, focused ? { borderColor: COLORS.accent, borderWidth: 2 } : null, multiline ? { minHeight: 96, paddingTop: 12 } : null]}
      />
    </View>
  );
}

function maxWeightRecords(sessions: WorkoutEntry[]) {
  const best = new Map<string, { name: string; weight: number; date: string; sets: number; reps: number }>();
  for (const session of sessions) {
    if (!Array.isArray(session.exercises)) continue;
    for (const exercise of session.exercises as ExerciseEntry[]) {
      if (!exercise || typeof exercise.name !== 'string') continue;
      const normalized = normalizeExerciseEntry(exercise);
      if (normalized.kind !== 'strength') continue;
      const maxSetWeight = Math.max(0, ...(normalized.setRows ?? []).map(set => set.weight));
      const weight = normalized.setRows?.length ? maxSetWeight : normalized.weight;
      const key = normalized.name.trim().toLowerCase();
      if (!key || weight <= 0) continue;
      const previous = best.get(key);
      if (!previous || weight > previous.weight) {
        best.set(key, { name: normalized.name, weight, date: session.date, sets: normalized.sets, reps: normalized.reps });
      }
    }
  }
  return [...best.values()].sort((first, second) => second.weight - first.weight);
}

function formatExerciseSummary(exercise: ExerciseEntry | Record<string, unknown>) {
  const normalized = normalizeExerciseEntry(exercise);
  if (normalized.kind === 'cardio') {
    const details = [
      normalized.durationMinutes ? `${normalized.durationMinutes} min` : '',
      normalized.distanceKm ? `${normalized.distanceKm} km` : '',
    ].filter(Boolean);
    return `${normalized.name}${details.length ? `: ${details.join(' · ')}` : ''}`;
  }
  if (normalized.kind === 'bodyweight') {
    const reps = normalized.reps || normalized.setRows?.find(set => set.reps > 0)?.reps || 0;
    const details = [
      `${normalized.sets} ${normalized.sets === 1 ? 'set' : 'sets'}`,
      reps > 0 ? `${reps} reps` : '',
      normalized.holdSeconds ? `${normalized.holdSeconds} sec hold` : '',
    ].filter(Boolean);
    return `${normalized.name}: ${details.join(' · ')}`;
  }
  const rows = normalized.setRows ?? [];
  return `${normalized.name}: ${rows.map((set, index) =>
    `S${index + 1} ${set.reps} reps${set.weight > 0 ? ` · ${set.weight} kg` : ''}${set.completed ? ' ✓' : ''}`,
  ).join(', ')}`;
}

export default function BodyScreen() {
  const tab = useBodySection();
  return <BodyContent key={tab} tab={tab} />;
}

function BodyContent({ tab }: { tab: BodySection }) {
  const [date, setDate] = useState(localDateStr());
  const [sessions, setSessions] = useState<WorkoutEntry[]>([]);
  const [logs, setLogs] = useState<DocumentRecord[]>([]);
  const [targets, setTargets] = useState<NutritionValues>({});
  const [hideNutritionNumbers, setHideNutritionNumbers] = useState(false);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [targetDraft, setTargetDraft] = useState<Partial<Record<NutritionKey, string>>>({});
  const [plan, setPlan] = useState<WorkoutPlan>({ days: DAYS.map((_, weekday) => ({ weekday, focus: '', exercises: [] })) });
  const [selectedDay, setSelectedDay] = useState(0);
  const [editingTargets, setEditingTargets] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [adding, setAdding] = useState(false);
  const [foodDraft, setFoodDraft] = useState<FoodDraft>(emptyFood);
  const [workoutDraft, setWorkoutDraft] = useState<WorkoutDraft | null>(null);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const [exercisePicker, setExercisePicker] = useState<number | null>(null);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [foodSearch, setFoodSearch] = useState('');
  const [selectedMealId, setSelectedMealId] = useState<string | null>(null);
  const [waterDraft, setWaterDraft] = useState('');
  const [sleepDraft, setSleepDraft] = useState('');
  const [activeSince, setActiveSince] = useState<number | null>(null);
  const [clockNow, setClockNow] = useState(0);
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [recordTitle, setRecordTitle] = useState('');
  const [recordDetail, setRecordDetail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [nextSessions, nextLogs, settings] = await Promise.all([
        gymSessionsRepository.getAll(),
        logsRepository.getAll(),
        loadBodyTrackingSettings(),
      ]);
      setSessions(nextSessions
        .filter((record): record is WorkoutEntry => typeof record.date === 'string')
        .sort((first, second) => second.date.localeCompare(first.date)));
      setLogs(nextLogs);
      setTargets(settings.targets);
      setPlan(settings.plan);
      setHideNutritionNumbers(settings.hideNutritionNumbers);
      setSavedMeals(settings.savedMeals);
      setSelectedDay(getWeekday(date));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load Body tracking.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    const refreshClock = () => setClockNow(Date.now());
    refreshClock();
    const timer = setInterval(refreshClock, 1000);
    return () => clearInterval(timer);
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return subscribeToActivityChanges(() => { void load(); });
  }, [load]));

  const foodEntries = useMemo(() => logs
    .filter((entry): entry is DocumentRecord & FoodEntry => entry.type === 'meal' && entry.date === date)
    .sort((first, second) => display(first.createdAt).localeCompare(display(second.createdAt))), [date, logs]);
  const todaySessions = useMemo(() => sessions.filter(session => session.date === date), [date, sessions]);
  const recentFoods = useMemo(() => {
    const seen = new Set<string>();
    return [...logs]
      .filter(entry => entry.type === 'meal' && typeof entry.meal === 'string' && NUTRITION_FIELDS.some(({ key }) => typeof entry[key] === 'number'))
      .sort((first, second) => display(second.createdAt).localeCompare(display(first.createdAt)))
      .filter(entry => {
        const key = `${display(entry.title).trim().toLowerCase()}|${display(entry.serving).trim().toLowerCase()}`;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 8);
  }, [logs]);
  const totals = useMemo(() => Object.fromEntries(
    NUTRITION_FIELDS.map(({ key }) => [key, foodEntries.reduce((sum, entry) => sum + numeric(entry[key]), 0)]),
  ) as Record<NutritionKey, number>, [foodEntries]);
  const weeklyMinutes = useMemo(() => Array.from({ length: 7 }, (_, index) => {
    const day = subtractDays(date, 6 - index);
    return {
      date: day,
      minutes: sessions
        .filter(session => session.date === day)
        .reduce((sum, session) => sum + numeric(session.durationMinutes ?? session.minutes), 0),
    };
  }), [date, sessions]);
  const maxMinutes = Math.max(1, ...weeklyMinutes.map(day => day.minutes));
  const manualRecords = logs
    .filter(entry => entry.type === 'personal_record')
    .sort((first, second) => display(second.date).localeCompare(display(first.date)));
  const bestLifts = useMemo(() => maxWeightRecords(sessions), [sessions]);
  const plannedDay = plan.days[getWeekday(date)];
  const recentExercises = useMemo(() => {
    const seen = new Set<string>();
    return sessions.flatMap(session => Array.isArray(session.exercises) ? session.exercises : [])
      .map(exercise => typeof exercise?.name === 'string' ? exercise.name : '')
      .filter(name => {
        const key = name.trim().toLowerCase();
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 12);
  }, [sessions]);
  const exerciseOptions = useMemo(() => getExerciseLibrary(exerciseSearch, recentExercises), [exerciseSearch, recentExercises]);
  const searchableFoods = useMemo(() => {
    const recent = [...logs].filter((entry): entry is DocumentRecord & FoodEntry =>
      entry.type === 'meal'
      && typeof entry.date === 'string'
      && entry.axis === 'body'
      && typeof entry.title === 'string'
      && MEALS.includes(entry.meal as MealName)
      && typeof entry.serving === 'string'
      && typeof entry.createdAt === 'string'
      && NUTRITION_FIELDS.every(({ key }) => typeof entry[key] === 'number' && Number.isFinite(entry[key])),
    )
      .sort((a, b) => display(b.createdAt).localeCompare(display(a.createdAt)))
      .filter((entry, index, entries) => entries.findIndex(candidate =>
        `${candidate.title.trim().toLocaleLowerCase()}|${candidate.serving.trim().toLocaleLowerCase()}`
        === `${entry.title.trim().toLocaleLowerCase()}|${entry.serving.trim().toLocaleLowerCase()}`,
      ) === index)
      .slice(0, 8);
    return getFoodSuggestions(foodSearch, recent, savedMeals);
  }, [foodSearch, logs, savedMeals]);
  const waterTotal = logs.filter(entry => entry.date === date && entry.type === 'water').reduce((sum, entry) => sum + numeric(entry.amount), 0);
  const sleepTotal = logs.filter(entry => entry.date === date && entry.type === 'sleep').reduce((sum, entry) => sum + numeric(entry.amount), 0);

  function setFoodField<K extends keyof FoodDraft>(key: K, value: FoodDraft[K]) {
    setFoodDraft(current => ({ ...current, [key]: value }));
  }

  function selectFoodSuggestion(suggestion: FoodSuggestion) {
    setFoodDraft(current => ({
      ...current,
      name: suggestion.title,
      ...(suggestion.meal ? { meal: suggestion.meal } : {}),
      ...(suggestion.nutrition ? {
        serving: suggestion.serving,
        calories: String(suggestion.nutrition.calories),
        protein: String(suggestion.nutrition.protein),
        carbs: String(suggestion.nutrition.carbs),
        fat: String(suggestion.nutrition.fat),
        fiber: String(suggestion.nutrition.fiber),
        sodium: String(suggestion.nutrition.sodium),
      } : {}),
    }));
    setFoodSearch('');
  }

  function setExerciseField(index: number, field: 'name' | 'sets' | 'reps' | 'weight' | 'durationMinutes' | 'distanceKm' | 'holdSeconds', value: string) {
    setWorkoutDraft(current => current ? ({
      ...current,
      exercises: current.exercises.map((exercise, exerciseIndex) => {
        if (exerciseIndex !== index) return exercise;
        if (field === 'name') {
          const kind = exercise.kindExplicit ? exercise.kind : inferExerciseKind(value);
          const changedKind = kind !== exercise.kind;
          const defaultReps = kind === 'bodyweight' ? '' : '10';
          return {
            ...exercise,
            name: value,
            kind,
            ...(changedKind ? {
              reps: defaultReps,
              setRows: exercise.setRows.map(set => ({ ...set, reps: defaultReps })),
            } : {}),
          };
        }
        if (field === 'sets') {
          const count = Math.max(1, Math.min(20, Number.parseInt(value, 10) || 1));
          const defaultReps = exercise.kind === 'bodyweight' ? '' : exercise.reps || '10';
          const setRows = Array.from({ length: count }, (_, setIndex) => exercise.setRows[setIndex] ?? { reps: defaultReps, weight: '' });
          return { ...exercise, sets: value, setRows };
        }
        return { ...exercise, [field]: value };
      }),
    }) : current);
  }

  function setExerciseKind(index: number, kind: ExerciseKind) {
    setWorkoutDraft(current => current ? ({
      ...current,
      exercises: current.exercises.map((exercise, exerciseIndex) => {
        if (exerciseIndex !== index) return exercise;
        const returningFromCardio = exercise.kind === 'cardio' && kind !== 'cardio';
        const defaultReps = kind === 'bodyweight' ? '' : '10';
        return {
          ...exercise,
          kind,
          kindExplicit: true,
          ...(returningFromCardio ? {
            sets: '3',
            reps: defaultReps,
            setRows: Array.from({ length: 3 }, () => ({ reps: defaultReps, weight: '' })),
          } : {}),
        };
      }),
    }) : current);
  }

  function setExerciseSet(index: number, setIndex: number, field: keyof SetDraft, value: string) {
    setWorkoutDraft(current => current ? ({
      ...current,
      exercises: current.exercises.map((exercise, exerciseIndex) => exerciseIndex === index
        ? { ...exercise, setRows: exercise.setRows.map((set, rowIndex) => rowIndex === setIndex ? { ...set, [field]: value } : set) }
        : exercise),
    }) : current);
  }

  function updatePlanDay(field: 'focus' | 'exercises', value: string) {
    setPlan(current => ({
      days: current.days.map((day, index) => index === selectedDay
        ? { ...day, [field]: field === 'exercises' ? value.split('\n') : value }
        : day),
    }));
  }

  function beginWorkout() {
    const todayPlan = plan.days[getWeekday(date)];
    setWorkoutDraft({
      title: todayPlan?.focus ?? '',
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: todayPlan?.exercises.length ? todayPlan.exercises.map(name => blankExercise(name)) : [blankExercise()],
    });
    setEditingWorkoutId(null);
    setError(null);
    setNotice(null);
    const startedAt = clockNow || 1;
    setActiveSince(startedAt);
    setRestUntil(null);
    setAdding(true);
  }

  function beginTemplate(title: string, exercises: readonly string[]) {
    setWorkoutDraft({ title, durationMinutes: '', notes: '', isBenchmarkAttempt: false, exercises: exercises.map(blankExercise) });
    setEditingWorkoutId(null);
    const startedAt = clockNow || 1;
    setActiveSince(startedAt);
    setRestUntil(null);
    setError(null);
    setNotice(null);
    setAdding(true);
  }

  function beginEditWorkout(session: WorkoutEntry) {
    setWorkoutDraft({
      title: session.title,
      durationMinutes: String(numeric(session.durationMinutes ?? session.minutes)),
      notes: session.notes,
      isBenchmarkAttempt: session.isBenchmarkAttempt,
      exercises: session.exercises.map(exercise => {
        const normalized = normalizeExerciseEntry(exercise);
        return {
          ...blankExercise(normalized.name),
          kind: normalized.kind,
          kindExplicit: true,
          sets: String(normalized.sets),
          reps: normalized.reps ? String(normalized.reps) : '',
          weight: normalized.weight ? String(normalized.weight) : '',
          durationMinutes: normalized.durationMinutes ? String(normalized.durationMinutes) : '',
          distanceKm: normalized.distanceKm ? String(normalized.distanceKm) : '',
          holdSeconds: normalized.holdSeconds ? String(normalized.holdSeconds) : '',
          setRows: (normalized.setRows ?? []).map(set => ({
            reps: set.reps ? String(set.reps) : '',
            weight: set.weight ? String(set.weight) : '',
            completed: set.completed,
          })),
        };
      }),
    });
    setEditingWorkoutId(session.id);
    setError(null);
    setNotice(null);
    setActiveSince(null);
    setRestUntil(null);
    setAdding(true);
  }

  async function submitFood() {
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveFoodEntry({ ...foodDraft, date });
      setFoodDraft(emptyFood());
      setAdding(false);
      await load();
      setNotice('Food entry saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Food entry could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function repeatFood(entry: DocumentRecord) {
    setError(null);
    setNotice(null);
    try {
      await saveFoodEntry({
        date,
        name: display(entry.title),
        meal: (MEALS.includes(entry.meal as MealName) ? entry.meal : 'Snack') as MealName,
        serving: display(entry.serving),
        calories: numeric(entry.calories),
        protein: numeric(entry.protein),
        carbs: numeric(entry.carbs),
        fat: numeric(entry.fat),
        fiber: numeric(entry.fiber),
        sodium: numeric(entry.sodium),
      });
      await load();
      setNotice(`${display(entry.title)} added to ${date}.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'That food could not be repeated.');
    }
  }

  async function repeatSavedMeal(meal: SavedMeal) {
    try {
      await saveFoodEntry({ date, name: meal.title, meal: meal.meal, serving: meal.serving, calories: meal.calories, protein: meal.protein, carbs: meal.carbs, fat: meal.fat, fiber: meal.fiber, sodium: meal.sodium });
      await load();
      setNotice(`${meal.title} added to ${date}.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Saved meal could not be added.');
    }
  }

  async function saveAsMeal(entry: FoodEntry) {
    try {
      setSavedMeals(await saveMealTemplate(entry));
      setNotice(`${entry.title} saved for later.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Meal could not be saved.');
    }
  }

  async function submitWellness(type: 'water' | 'sleep') {
    const amount = type === 'water' ? waterDraft : sleepDraft;
    try {
      await saveBodyWellnessEntry({ date, type, amount });
      if (type === 'water') setWaterDraft('');
      else setSleepDraft('');
      await load();
      setNotice(type === 'water' ? 'Water entry saved.' : 'Sleep entry saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Entry could not be saved.');
    }
  }

  async function toggleHideNutritionNumbers() {
    const next = !hideNutritionNumbers;
    try {
      await saveHideNutritionNumbers(next);
      setHideNutritionNumbers(next);
    } catch {
      setError('Display preference could not be saved.');
    }
  }

  async function deleteFood(id: string) {
    setError(null);
    setNotice(null);
    try {
      await removeFoodEntry(id);
      await load();
      setNotice('Food entry removed.');
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Food entry could not be removed.');
    }
  }

  async function submitTargets() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const nextTargets: NutritionValues = {};
      for (const { key, label } of NUTRITION_FIELDS) {
        const value = targetDraft[key]?.trim();
        if (!value) continue;
        const parsed = Number(value);
        if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`${label} target must be a non-negative number.`);
        nextTargets[key] = parsed;
      }
      await saveNutritionTargets(nextTargets);
      setTargets(nextTargets);
      setEditingTargets(false);
      setNotice('Personal targets saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Nutrition targets could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function submitPlan() {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveWorkoutPlan(plan);
      setEditingPlan(false);
      setNotice('Weekly routine saved.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Weekly routine could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function submitWorkout() {
    if (saving || !workoutDraft) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const elapsedMinutes = activeSince ? Math.max(1, Math.round((Date.now() - activeSince) / 60000)) : 0;
      const input = {
        ...workoutDraft,
        durationMinutes: workoutDraft.durationMinutes || elapsedMinutes,
        date,
        exercises: workoutDraft.exercises.map(exercise => ({
          name: exercise.name,
          kind: exercise.kind,
          sets: exercise.sets,
          reps: exercise.reps,
          weight: exercise.weight,
          durationMinutes: exercise.durationMinutes,
          distanceKm: exercise.distanceKm,
          holdSeconds: exercise.holdSeconds,
          setRows: exercise.setRows,
        })),
      };
      if (editingWorkoutId) await updateWorkoutEntry(editingWorkoutId, input);
      else await saveWorkoutEntry(input);
      setWorkoutDraft(null);
      setAdding(false);
      setEditingWorkoutId(null);
      setActiveSince(null);
      setRestUntil(null);
      await load();
      setNotice(editingWorkoutId ? 'Workout updated.' : 'Workout saved and added to your Body activity.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Workout could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  async function submitRecord() {
    if (!recordTitle.trim() || saving) return;
    const record = {
      id: `record_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      date,
      axis: 'body',
      type: 'personal_record',
      title: recordTitle.trim(),
      detail: recordDetail.trim(),
    };
    setSaving(true);
    setError(null);
    try {
      await logsRepository.create(record);
      setRecordTitle('');
      setRecordDetail('');
      setAdding(false);
      await load();
      setNotice('Personal record saved.');
    } catch {
      setError('Personal record could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen transitionKey={tab}>
      <Text style={labelStyle}>BODY · {tab}</Text>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginTop: 10, marginBottom: 6 }}>
        {tab === 'Train' ? 'Train, ' : tab === 'Fuel' ? 'Fuel, ' : 'Personal '}
        <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>{tab === 'Train' ? 'quietly.' : tab === 'Fuel' ? 'without scolding.' : 'bests.'}</Text>
      </Text>
      <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginBottom: 14 }}>
        Local-only tracking. Choose your own pace; rest days and optional targets are always okay.
      </Text>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 16 }}>
        <Pressable accessibilityLabel="Previous day" onPress={() => setDate(current => addDays(current, -1))} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: COLORS.surface2 }}>
          <Text style={{ color: COLORS.text, fontSize: 22 }}>‹</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{formatBodyDate(date)}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 3 }}>{date}</Text>
        </View>
        <Pressable accessibilityLabel="Next day" onPress={() => setDate(current => addDays(current, 1))} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: COLORS.surface2 }}>
          <Text style={{ color: COLORS.text, fontSize: 22 }}>›</Text>
        </Pressable>
        {date !== localDateStr() ? <Button label="Today" secondary onPress={() => setDate(localDateStr())} style={{ minHeight: 44, paddingHorizontal: 14 }} /> : null}
      </View>

      {error ? <View style={{ ...cardStyle, borderColor: COLORS.text }}><Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>{error}</Text><Button label="Retry" secondary onPress={() => void load()} /></View> : null}
      {notice ? <Text accessibilityRole="text" style={{ color: COLORS.muted, marginBottom: 12 }}>{notice}</Text> : null}
      {loading ? <View style={{ ...cardStyle, height: 72 }} /> : null}

      {tab === 'Train' ? (
        <>
          <View style={{ backgroundColor: COLORS.cream, borderRadius: 24, padding: 18, marginBottom: 18 }}>
            <Text style={{ ...labelStyle, color: COLORS.creamMuted }}>YOUR TRAINING</Text>
            <Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold', fontSize: 23, marginTop: 12 }}>{plannedDay?.focus || 'Make room to move.'}</Text>
            <Text style={{ color: COLORS.ink, fontFamily: 'Geist_400Regular', marginTop: 5 }}>
              {plannedDay?.exercises.length ? plannedDay.exercises.join(' · ') : `${todaySessions.length} workout${todaySessions.length === 1 ? '' : 's'} logged on this day.`}
            </Text>
            <Button label="Log a workout" onPress={beginWorkout} style={{ marginTop: 14, backgroundColor: COLORS.darkButton }} />
            <Text style={{ ...fieldLabelStyle, marginTop: 14, marginBottom: 8 }}>STARTER WORKOUTS</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {STARTER_WORKOUT_TEMPLATES.map(template => (
                <Button key={template.title} label={template.title} secondary onPress={() => beginTemplate(template.title, template.exercises)} style={{ minHeight: 44, paddingHorizontal: 12 }} />
              ))}
            </View>
            <Button label={editingPlan ? 'Close weekly routine' : 'Plan your week'} secondary onPress={() => {
              setEditingPlan(value => !value);
              setSelectedDay(getWeekday(date));
              setError(null);
            }} style={{ marginTop: 8 }} />
          </View>

          {editingPlan ? (
            <View style={cardStyle}>
              <Text style={{ ...labelStyle, marginBottom: 12 }}>WEEKLY ROUTINE · REST DAYS ARE FINE</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                {DAYS.map((day, index) => (
                  <Pressable key={day} accessibilityLabel={`${day} plan`} accessibilityState={{ selected: selectedDay === index }} onPress={() => setSelectedDay(index)} style={{ minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 10, borderRadius: 18, borderWidth: 1, borderColor: selectedDay === index ? COLORS.cream : COLORS.border, backgroundColor: selectedDay === index ? COLORS.cream : COLORS.surface }}>
                    <Text style={{ color: selectedDay === index ? COLORS.ink : COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>{day.slice(0, 3)}</Text>
                    <Text style={{ color: selectedDay === index ? COLORS.ink : COLORS.muted, fontSize: 12 }}>{plan.days[index]?.focus ? 'Plan' : 'Rest'}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label={`${DAYS[selectedDay]} focus (optional)`} value={plan.days[selectedDay]?.focus ?? ''} onChange={value => updatePlanDay('focus', value)} />
              <Field label="Exercises, one per line (optional)" value={(plan.days[selectedDay]?.exercises ?? []).join('\n')} onChange={value => updatePlanDay('exercises', value)} multiline />
              <Button label={saving ? 'Saving…' : 'Save weekly routine'} disabled={saving} onPress={() => void submitPlan()} />
              <Text style={{ marginTop: 14, marginBottom: 6, ...fieldLabelStyle }}>YOUR WEEK</Text>
              {DAYS.map((day, index) => (
                <View key={day} style={{ paddingVertical: 9, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                  <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{day}</Text>
                  <Text style={{ color: COLORS.muted, marginTop: 3 }}>{plan.days[index]?.focus || 'No workout planned'}{plan.days[index]?.exercises.length ? ` · ${plan.days[index].exercises.join(', ')}` : ''}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {weeklyMinutes.some(day => day.minutes > 0) ? (
            <View style={{ marginBottom: 16 }}>
              <Text style={{ ...labelStyle, marginBottom: 10 }}>TRAINING TIME · LAST 7 DAYS</Text>
              <View style={{ ...cardStyle, height: 110, flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingVertical: 12 }}>
                {weeklyMinutes.map((day, index) => (
                  <View key={day.date} accessibilityLabel={`${day.date}: ${day.minutes} minutes`} style={{ flex: 1, height: `${Math.max(4, day.minutes / maxMinutes * 100)}%`, borderRadius: 4, backgroundColor: day.minutes ? COLORS.text : COLORS.surface2 }}>
                    <Text style={{ position: 'absolute', bottom: -18, alignSelf: 'center', color: COLORS.muted, fontSize: 12 }}>{DAYS[(getWeekday(day.date))]?.slice(0, 1) ?? index}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {adding && workoutDraft ? (
            <View style={cardStyle}>
              <Text style={{ ...labelStyle, marginBottom: 10 }}>{editingWorkoutId ? 'EDIT WORKOUT' : 'WORKOUT DETAILS'}</Text>
              {!editingWorkoutId ? (
                <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 12, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text style={fieldLabelStyle}>ACTIVE WORKOUT</Text><Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 22, marginTop: 4 }}>{formatClock(Math.floor((clockNow - (activeSince ?? clockNow)) / 1000))}</Text></View>
                  {restUntil && restUntil > clockNow ? <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>Rest {formatClock(Math.ceil((restUntil - clockNow) / 1000))}</Text> : <Button label="Start 90s rest" secondary onPress={() => setRestUntil(clockNow + 90000)} style={{ minHeight: 44 }} />}
                </View>
              ) : null}
              <Field label="Workout name (optional)" value={workoutDraft.title} onChange={value => setWorkoutDraft(current => current ? { ...current, title: value } : current)} />
              <Field label="Duration in minutes (optional)" value={workoutDraft.durationMinutes} onChange={value => setWorkoutDraft(current => current ? { ...current, durationMinutes: value } : current)} keyboardType="decimal-pad" />
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', marginVertical: 10 }}>Exercises</Text>
              {workoutDraft.exercises.map((exercise, index) => (
                <View key={index} style={{ borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12, marginBottom: 4 }}>
                  <Text style={{ ...fieldLabelStyle, marginBottom: 8 }}>EXERCISE {index + 1}</Text>
                  <Field label="Exercise name" value={exercise.name} onChange={value => setExerciseField(index, 'name', value)} />
                  <Button label="Choose from exercise library" secondary onPress={() => { setExercisePicker(exercisePicker === index ? null : index); setExerciseSearch(''); }} style={{ marginBottom: 10 }} />
                  {exercisePicker === index ? (
                    <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 10, marginBottom: 10 }}>
                      <Field label="Search movements" value={exerciseSearch} onChange={setExerciseSearch} />
                      {exerciseOptions.map(name => <Pressable key={name} accessibilityRole="button" onPress={() => { setExerciseField(index, 'name', name); setExercisePicker(null); }} style={{ minHeight: 44, justifyContent: 'center', borderTopWidth: 1, borderTopColor: COLORS.border }}><Text style={{ color: COLORS.text }}>{name}{recentExercises.includes(name) ? ' · Recent' : ''}</Text></Pressable>)}
                      {exerciseOptions.length === 0 ? <Text style={{ color: COLORS.muted, padding: 8 }}>No matching movement. You can enter a custom name.</Text> : null}
                    </View>
                  ) : null}
                  <View accessibilityRole="radiogroup" accessibilityLabel={`Exercise ${index + 1} type`} style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                    {([
                      ['strength', 'Strength'],
                      ['bodyweight', 'Bodyweight'],
                      ['cardio', 'Cardio'],
                    ] as const).map(([kind, label]) => {
                      const selected = exercise.kind === kind;
                      return (
                        <Pressable key={kind} accessibilityRole="button" accessibilityState={{ checked: selected }} onPress={() => setExerciseKind(index, kind)} style={{ minHeight: 44, flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: 14, borderWidth: 1, borderColor: selected ? COLORS.accent : COLORS.border, backgroundColor: selected ? COLORS.accent : COLORS.surface2 }}>
                          <Text numberOfLines={1} style={{ color: selected ? COLORS.onAccent : COLORS.muted, fontFamily: 'Geist_600SemiBold', fontSize: 11 }}>{label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {exercise.kind === 'cardio' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Field label="Time (min, optional)" value={exercise.durationMinutes} onChange={value => setExerciseField(index, 'durationMinutes', value)} keyboardType="decimal-pad" />
                      <Field label="Distance (km, optional)" value={exercise.distanceKm} onChange={value => setExerciseField(index, 'distanceKm', value)} keyboardType="decimal-pad" />
                    </View>
                  ) : (
                    <>
                      <Field label="Sets" value={exercise.sets} onChange={value => setExerciseField(index, 'sets', value)} keyboardType="number-pad" />
                      {exercise.kind === 'bodyweight' ? (
                        <Field label="Hold per set (sec, optional)" value={exercise.holdSeconds} onChange={value => setExerciseField(index, 'holdSeconds', value)} keyboardType="number-pad" />
                      ) : null}
                      <View style={{ gap: 8 }}>
                        {exercise.setRows.map((set, setIndex) => (
                          <View key={setIndex} style={{ backgroundColor: COLORS.surface2, borderRadius: 14, padding: 10 }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                              <Text style={fieldLabelStyle}>SET {setIndex + 1}</Text>
                              <Button label={set.completed ? 'Done' : 'Set done'} secondary onPress={() => {
                                const completed = !set.completed;
                                setWorkoutDraft(current => current ? ({ ...current, exercises: current.exercises.map((item, i) => i === index ? { ...item, setRows: item.setRows.map((row, r) => r === setIndex ? { ...row, completed } : row) } : item) }) : current);
                                if (completed) {
                                  const restStartedAt = Date.now();
                                  setRestUntil(restStartedAt + 90000);
                                }
                              }} style={{ minHeight: 44, paddingHorizontal: 12 }} />
                            </View>
                            <View style={{ flexDirection: 'row', gap: 8 }}>
                              <Field label={exercise.kind === 'bodyweight' ? 'Reps (optional)' : 'Reps'} value={set.reps} onChange={value => setExerciseSet(index, setIndex, 'reps', value)} keyboardType="number-pad" />
                              {exercise.kind === 'strength' ? <Field label="Weight (kg)" value={set.weight} onChange={value => setExerciseSet(index, setIndex, 'weight', value)} keyboardType="decimal-pad" /> : null}
                            </View>
                          </View>
                        ))}
                      </View>
                    </>
                  )}
                  {workoutDraft.exercises.length > 1 ? <Button label={`Remove exercise ${index + 1}`} secondary onPress={() => setWorkoutDraft(current => current ? { ...current, exercises: current.exercises.filter((_, itemIndex) => itemIndex !== index) } : current)} style={{ marginBottom: 8 }} /> : null}
                </View>
              ))}
              <Button label="Add exercise" secondary onPress={() => setWorkoutDraft(current => current ? { ...current, exercises: [...current.exercises, blankExercise()] } : current)} style={{ marginBottom: 12 }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Mark as a benchmark attempt" accessibilityState={{ checked: workoutDraft.isBenchmarkAttempt }} onPress={() => setWorkoutDraft(current => current ? { ...current, isBenchmarkAttempt: !current.isBenchmarkAttempt } : current)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, backgroundColor: workoutDraft.isBenchmarkAttempt ? COLORS.cream : COLORS.surface, alignItems: 'center', justifyContent: 'center' }}>
                  {workoutDraft.isBenchmarkAttempt ? <Text style={{ color: COLORS.ink }}>✓</Text> : null}
                </View>
                <Text style={{ color: COLORS.text }}>Mark as a benchmark attempt</Text>
              </Pressable>
              <Field label="Notes (optional)" value={workoutDraft.notes} onChange={value => setWorkoutDraft(current => current ? { ...current, notes: value } : current)} multiline />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button label="Cancel" secondary onPress={() => { setWorkoutDraft(null); setEditingWorkoutId(null); setAdding(false); setActiveSince(null); setRestUntil(null); }} /></View>
                <View style={{ flex: 1 }}><Button label={saving ? 'Saving…' : editingWorkoutId ? 'Save changes' : 'Save workout'} disabled={saving} onPress={() => void submitWorkout()} /></View>
              </View>
            </View>
          ) : null}

          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>WORKOUTS · {date}</Text>
          {todaySessions.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No workouts logged for this day yet.</Text></View> : todaySessions.map((session, index) => {
            const exercises = Array.isArray(session.exercises) ? session.exercises as ExerciseEntry[] : [];
            const setCount = exercises.reduce((count, exercise) => count + normalizeExerciseEntry(exercise).sets, 0);
            return (
              <MotionItem key={session.id} index={index} style={cardStyle}>
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{session.title || 'Workout'}{session.isBenchmarkAttempt ? ' · Benchmark' : ''}</Text>
                <Text style={{ color: COLORS.muted, marginTop: 5 }}>{numeric(session.durationMinutes ?? session.minutes) ? `${numeric(session.durationMinutes ?? session.minutes)} min · ` : ''}{exercises.length ? exercises.map(formatExerciseSummary).join(' · ') : display(session.detail)}</Text>
                <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 6 }}>{setCount ? `${setCount} ${setCount === 1 ? 'set' : 'sets'} recorded` : `${exercises.length} ${exercises.length === 1 ? 'activity' : 'activities'} recorded`}</Text>
                {session.notes ? <Text style={{ color: COLORS.muted, marginTop: 6 }}>{session.notes}</Text> : null}
                <Button label="Edit workout" secondary onPress={() => beginEditWorkout(session)} style={{ marginTop: 8 }} />
              </MotionItem>
            );
          })}
        </>
      ) : null}

      {tab === 'Fuel' ? (
        <>
          <View style={{ ...cardStyle, marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={labelStyle}>NUTRITION TOTALS</Text>
              <Pressable accessibilityLabel={editingTargets ? 'Close nutrition targets' : 'Set personal nutrition targets'} onPress={() => {
                setTargetDraft(Object.fromEntries(NUTRITION_FIELDS.map(({ key }) => [key, targets[key] === undefined ? '' : String(targets[key])])) as Partial<Record<NutritionKey, string>>);
                setEditingTargets(value => !value);
                setError(null);
              }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>{editingTargets ? 'Close targets' : 'Set targets'}</Text>
              </Pressable>
            </View>
            <Text style={{ color: COLORS.muted, marginBottom: 12 }}>Targets are optional and self-chosen. This tracker does not prescribe nutrition goals.</Text>
            <Pressable accessibilityRole="button" accessibilityState={{ checked: hideNutritionNumbers }} onPress={() => void toggleHideNutritionNumbers()} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <Text style={{ color: COLORS.text }}>{hideNutritionNumbers ? 'Show nutrition numbers' : 'Hide nutrition numbers'}</Text>
            </Pressable>
            {foodEntries.length ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {NUTRITION_FIELDS.slice(0, 4).map(({ key, label, unit }) => {
                    const target = targets[key];
                    const progress = target && target > 0 ? Math.min(100, Math.round(totals[key] / target * 100)) : null;
                    return (
                      <View key={key} style={{ width: '48%', flexGrow: 1, backgroundColor: COLORS.surface2, borderRadius: 16, padding: 12 }}>
                        <Text style={fieldLabelStyle}>{label}</Text>
                        <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 18, marginTop: 5 }}>{hideNutritionNumbers ? 'Hidden' : <>{Math.round(totals[key] * 10) / 10}<Text style={{ color: COLORS.muted, fontSize: 12 }}> {unit}</Text></>}</Text>
                        {!hideNutritionNumbers && target !== undefined && target > 0 ? <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 3 }}>of {target} {unit} · {progress}%</Text> : null}
                        {!hideNutritionNumbers && progress !== null ? <View accessibilityRole="progressbar" accessibilityLabel={`${label} progress`} accessibilityValue={{ min: 0, max: target ?? 0, now: Math.min(totals[key], target ?? 0) }}><MotionProgress progress={progress / 100} style={{ marginTop: 8 }} /></View> : null}
                      </View>
                    );
                  })}
                </View>
                <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 10 }}>{hideNutritionNumbers ? 'Additional nutrition values hidden' : `Fiber ${Math.round(totals.fiber * 10) / 10} g · Sodium ${Math.round(totals.sodium * 10) / 10} mg`}</Text>
              </>
            ) : <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 21 }}>Your totals will take shape as you log food.</Text>}
            {editingTargets ? (
              <View style={{ marginTop: 12 }}>
                <Text style={{ color: COLORS.muted, marginBottom: 10 }}>Leave a field blank if you do not want to track that target.</Text>
                {NUTRITION_FIELDS.map(({ key, label, unit }) => (
                  <Field key={key} label={`${label} target (${unit})`} value={targetDraft[key] ?? ''} onChange={value => setTargetDraft(current => ({ ...current, [key]: value }))} keyboardType="decimal-pad" />
                ))}
                <Button label={saving ? 'Saving…' : 'Save personal targets'} disabled={saving} onPress={() => void submitTargets()} />
              </View>
            ) : null}
          </View>

          <Button label="Log food" onPress={() => { setFoodDraft(emptyFood()); setAdding(true); setError(null); }} style={{ marginBottom: 12 }} />
          {adding ? (
            <View style={cardStyle}>
              <Text style={{ ...labelStyle, marginBottom: 12 }}>LOG FOOD</Text>
              <Field label="Food name" value={foodDraft.name} onChange={value => setFoodField('name', value)} />
              <Field label="Search recent, saved & curated foods" value={foodSearch} onChange={setFoodSearch} />
              <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, paddingHorizontal: 10, marginBottom: 10 }}>
                {searchableFoods.map((suggestion, index) => {
                  const source = suggestion.source === 'recent' ? 'Recent' : suggestion.source === 'saved' ? 'Saved meal' : 'Curated name';
                  const detail = suggestion.serving ? `${source} · ${suggestion.serving}` : suggestion.source === 'curated' ? `${source} · add nutrition values` : source;
                  return (
                    <Pressable key={`${suggestion.title}-${suggestion.serving}-${suggestion.source}-${index}`} accessibilityRole="button" accessibilityLabel={`${suggestion.title}, ${detail}`} onPress={() => selectFoodSuggestion(suggestion)} style={{ minHeight: 52, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
                      <Text style={{ color: COLORS.text }}>{suggestion.title}</Text>
                      <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{detail}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={fieldLabelStyle}>Meal</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 }}>
                {MEALS.map(meal => <Pressable key={meal} accessibilityLabel={meal} accessibilityState={{ selected: foodDraft.meal === meal }} onPress={() => setFoodField('meal', meal)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 18, borderWidth: 1, borderColor: foodDraft.meal === meal ? COLORS.cream : COLORS.border, backgroundColor: foodDraft.meal === meal ? COLORS.cream : COLORS.surface }}><Text style={{ color: foodDraft.meal === meal ? COLORS.ink : COLORS.text, fontFamily: foodDraft.meal === meal ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 13 }}>{meal}</Text></Pressable>)}
              </View>
              <Field label="Serving size (optional)" value={foodDraft.serving} onChange={value => setFoodField('serving', value)} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {NUTRITION_FIELDS.map(({ key, label, unit }) => (
                  <View key={key} style={{ width: '48%', flexGrow: 1 }}>
                    <Field label={`${label} (${unit})${['fiber', 'sodium'].includes(key) ? ' · optional' : ''}`} value={foodDraft[key]} onChange={value => setFoodField(key, value)} keyboardType="decimal-pad" />
                  </View>
                ))}
              </View>
              <Text style={{ color: COLORS.muted, fontSize: 12, marginBottom: 12 }}>Use package values or your own estimate. Nothing is sent to an external food service. Curated India food suggestions are names only; nutrition values are not provided or verified. No licensed external food dataset is bundled.</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button label="Cancel" secondary onPress={() => setAdding(false)} /></View>
                <View style={{ flex: 1 }}><Button label={saving ? 'Saving…' : 'Save food'} disabled={saving} onPress={() => void submitFood()} /></View>
              </View>
            </View>
          ) : null}

          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>FOOD LOG · {date}</Text>
          {foodEntries.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No food logged for this date yet.</Text></View> : foodEntries.map((entry, index) => (
            <MotionItem key={entry.id} index={index} style={[cardStyle, { flexDirection: 'row', gap: 8 }]}>
              <View style={{ flex: 1 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Meal details for ${entry.title}`} onPress={() => setSelectedMealId(selectedMealId === entry.id ? null : entry.id)}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{entry.title}</Text></Pressable>
                <Text style={{ color: COLORS.muted, marginTop: 4 }}>{entry.meal || 'Meal'}{entry.serving ? ` · ${entry.serving}` : ''}</Text>
                {!hideNutritionNumbers ? <Text style={{ color: COLORS.text, marginTop: 6, lineHeight: 20 }}>{numeric(entry.calories)} kcal · P {numeric(entry.protein)} g · C {numeric(entry.carbs)} g · F {numeric(entry.fat)} g</Text> : null}
                {selectedMealId === entry.id && !hideNutritionNumbers ? <Text style={{ color: COLORS.muted, fontSize: 12 }}>Fiber {numeric(entry.fiber)} g · Sodium {numeric(entry.sodium)} mg · Serving {entry.serving || 'not specified'}</Text> : null}
                {selectedMealId === entry.id ? <Button label="Save this meal" secondary onPress={() => void saveAsMeal(entry)} style={{ marginTop: 8, minHeight: 40 }} /> : null}
              </View>
              <Button label="Remove" secondary onPress={() => void deleteFood(entry.id)} style={{ alignSelf: 'flex-start', minHeight: 44, paddingHorizontal: 12 }} />
            </MotionItem>
          ))}

          {recentFoods.length ? (
            <>
              <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>RECENT FOODS · ADD AGAIN</Text>
              {recentFoods.map((entry, index) => (
                <MotionItem key={entry.id} index={index} style={{ ...cardStyle, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{display(entry.title)}</Text>
                    <Text style={{ color: COLORS.muted, marginTop: 3 }}>{display(entry.serving) || display(entry.meal)}</Text>
                  </View>
                  <Button label="Add" onPress={() => void repeatFood(entry)} style={{ minHeight: 44, paddingHorizontal: 16 }} />
                </MotionItem>
              ))}
            </>
          ) : null}
          {savedMeals.length ? (
            <>
              <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>SAVED MEALS</Text>
              {savedMeals.map((meal, index) => (
                <MotionItem key={`${meal.title}-${meal.serving}`} index={index} style={{ ...cardStyle, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1 }}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{meal.title}</Text><Text style={{ color: COLORS.muted, marginTop: 3 }}>{meal.serving || meal.meal}{hideNutritionNumbers ? '' : ` · ${meal.calories} kcal`}</Text></View>
                  <Button label="Add" onPress={() => void repeatSavedMeal(meal)} style={{ minHeight: 44, paddingHorizontal: 16 }} />
                </MotionItem>
              ))}
            </>
          ) : null}
          <View style={cardStyle}>
            <Text style={{ ...labelStyle, marginBottom: 10 }}>WATER & SLEEP · OPTIONAL</Text>
            <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Entries are descriptive only; no targets or judgments.</Text>
            <Text style={{ color: COLORS.text, marginBottom: 10 }}>Water logged: {waterTotal} ml · Sleep logged: {sleepTotal} h</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Field label="Water (ml)" value={waterDraft} onChange={setWaterDraft} keyboardType="decimal-pad" /><Button label="Add water" onPress={() => void submitWellness('water')} /></View>
              <View style={{ flex: 1 }}><Field label="Sleep (hours)" value={sleepDraft} onChange={setSleepDraft} keyboardType="decimal-pad" /><Button label="Log sleep" onPress={() => void submitWellness('sleep')} /></View>
            </View>
          </View>
          <View style={{ ...cardStyle, marginTop: 4 }}>
            <Text style={{ ...labelStyle, marginBottom: 8 }}>OFFLINE CURATED INDIA FOOD NAMES</Text>
            <Text style={{ color: COLORS.text, lineHeight: 21 }}>{CURATED_INDIA_FOODS.join(' · ')}</Text>
            <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 10, lineHeight: 18 }}>About food data & licensing: these are name-only suggestions curated in this app; no nutrition values are claimed. No external food database is bundled because a redistributable licence could not be verified. Enter values from your own package or estimate if you choose.</Text>
          </View>
        </>
      ) : null}

      {tab === 'Records' ? (
        <>
          <View style={cardStyle}>
            <Text style={{ ...labelStyle, marginBottom: 12 }}>BEST RECORDED LIFTS</Text>
            {bestLifts.length === 0 ? <Text style={{ color: COLORS.muted }}>Log a strength workout with a load to build your records.</Text> : bestLifts.map(record => (
              <View key={record.name} style={{ minHeight: 52, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{record.name}</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 3 }}>{record.date} · {record.sets}×{record.reps}</Text></View>
                <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{record.weight} kg</Text>
              </View>
            ))}
          </View>
          <Button label="Add a personal record" onPress={() => setAdding(value => !value)} style={{ marginBottom: 12 }} />
          {adding ? (
            <View style={cardStyle}>
              <Text style={{ ...labelStyle, marginBottom: 10 }}>PERSONAL RECORD</Text>
              <Field label="Exercise or activity" value={recordTitle} onChange={setRecordTitle} />
              <Field label="Result (for example 60 kg)" value={recordDetail} onChange={setRecordDetail} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button label="Cancel" secondary onPress={() => setAdding(false)} /></View>
                <View style={{ flex: 1 }}><Button label={saving ? 'Saving…' : 'Save record'} disabled={!recordTitle.trim() || saving} onPress={() => void submitRecord()} /></View>
              </View>
            </View>
          ) : null}
          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>BENCHMARK ATTEMPTS</Text>
          {sessions.filter(session => session.isBenchmarkAttempt).length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No benchmark attempts marked yet.</Text></View> : sessions.filter(session => session.isBenchmarkAttempt).map(session => (
            <View key={session.id} style={cardStyle}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{session.title || 'Workout'}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{session.date} · {Array.isArray(session.exercises) ? session.exercises.map(formatExerciseSummary).join(' · ') : ''}</Text></View>
          ))}
          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>PERSONAL RECORDS</Text>
          {manualRecords.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No manually recorded bests yet.</Text></View> : manualRecords.map(record => (
            <View key={record.id} style={cardStyle}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{display(record.title)}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{display(record.date)} · {display(record.detail)}</Text></View>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
