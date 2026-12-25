import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, KeyboardTypeOptions, Modal, ScrollView, Switch, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../../src/theme/colors';
import { DURATION, MOTION_EASING } from '../../src/theme/motion';
import { useMotionPreference } from '../../src/theme/MotionPreference';
import { RADII } from '../../src/theme/radii';
import { SPACE } from '../../src/theme/spacing';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import { addDays, localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { DocumentRecord } from '../../src/db/repositories';
import {
  ExerciseEntry,
  FoodEntry,
  MealName,
  NutritionKey,
  NutritionValues,
  NUTRITION_FIELDS,
  WorkoutEntry,
  WorkoutPlan,
  SavedMeal,
  SavedWorkoutTemplate,
  STARTER_WORKOUT_TEMPLATES,
  ExerciseKind,
  FoodSuggestion,
  getExerciseLibrary,
  getFoodSuggestions,
  formatBodyDate,
  getWeekday,
  inferExerciseKind,
  isKnownExercise,
  loadBodyTrackingSettings,
  loadSavedWorkouts,
  normalizeExerciseEntry,
  removeFoodEntry,
  saveBodyWellnessEntry,
  saveFoodEntry,
  saveHideNutritionNumbers,
  saveMealTemplate,
  saveNutritionTargets,
  saveWorkoutEntry,
  saveWorkoutPlan,
  saveWorkoutTemplate,
  updateWorkoutEntry,
} from '../../src/db/bodyTracking';
import { gymSessionsRepository, logsRepository } from '../../src/db/launchRepositories';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { Screen, ScreenScrollRef } from '../../src/ui/Screen';
import { BodySection, setBodySection, useBodySection } from '../../src/ui/bodySection';
import {
  clearActiveWorkoutSnapshot,
  hydrateActiveWorkoutSnapshot,
  setActiveWorkoutSnapshot,
  startActiveWorkout,
  useActiveWorkout,
} from '../../src/ui/activeWorkoutStore';
import { MotionItem } from '../../src/ui/MotionItem';
import { MotionProgress } from '../../src/ui/MotionProgress';
import { ExerciseInfoModal } from '../../src/ui/ExerciseInfoModal';
import { summarizePlanDayItems, WeeklyPlanEditor } from '../../src/ui/WeeklyPlanEditor';
import { RestTimerRing } from '../../src/ui/RestTimerRing';
import { Skeleton } from '../../src/ui/Skeleton';
import { Toast } from '../../src/ui/Toast';
import { ExerciseGuide, getExerciseGuide } from '../../src/data/exerciseLibrary';
import { computeSessionVolume, formatCompactExerciseSummary } from '../../src/core/bodyVolume';
import { OnlineFoodMatch, searchOpenFoodFacts } from '../../src/core/foodLookup';
import { recordNetworkOp } from '../../src/core/flightRecorder';
import { successHaptic } from '../../src/native/haptics';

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
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  keyboardType?: KeyboardTypeOptions;
  multiline?: boolean;
  placeholder?: string;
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
        placeholder={placeholder}
        placeholderTextColor={COLORS.muted}
        textAlignVertical={multiline ? 'top' : 'center'}
        style={[inputStyle, focused ? { borderColor: COLORS.accent, borderWidth: 2 } : null, multiline ? { minHeight: 96, paddingTop: 12 } : null]}
      />
    </View>
  );
}

function maxWeightRecords(sessions: WorkoutEntry[]) {
  const best = new Map<string, { name: string; weight: number; date: string; exercise: ExerciseEntry }>();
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
        best.set(key, { name: normalized.name, weight, date: session.date, exercise: normalized });
      }
    }
  }
  return [...best.values()].sort((first, second) => second.weight - first.weight);
}

function recordRepSummary(exercise: ExerciseEntry, weight: number) {
  const summary = formatCompactExerciseSummary(exercise);
  return summary
    .replace(` @ ${weight} kg`, '')
    .replace(` · ${weight} kg`, '');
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
  const [savedWorkouts, setSavedWorkouts] = useState<SavedWorkoutTemplate[]>([]);
  const [targetDraft, setTargetDraft] = useState<Partial<Record<NutritionKey, string>>>({});
  const [plan, setPlan] = useState<WorkoutPlan>({ days: DAYS.map((_, weekday) => ({ weekday, focus: '', exercises: [] })) });
  const [selectedDay, setSelectedDay] = useState(0);
  const [editingTargets, setEditingTargets] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [addingFood, setAddingFood] = useState(false);
  const [foodDraft, setFoodDraft] = useState<FoodDraft>(emptyFood);
  const activeWorkout = useActiveWorkout();
  const [editWorkoutDraft, setEditWorkoutDraft] = useState<WorkoutDraft | null>(null);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const workoutDraft: WorkoutDraft | null = editingWorkoutId
    ? editWorkoutDraft
    : (activeWorkout.workoutDraft as WorkoutDraft | null);
  const setWorkoutDraft = useCallback((updater: WorkoutDraft | null | ((prev: WorkoutDraft | null) => WorkoutDraft | null)) => {
    if (editingWorkoutId) {
      setEditWorkoutDraft(prev => typeof updater === 'function' ? updater(prev) : updater);
      return;
    }
    setActiveWorkoutSnapshot(prev => {
      const prevDraft = prev.workoutDraft as WorkoutDraft | null;
      const nextDraft = typeof updater === 'function' ? updater(prevDraft) : updater;
      return nextDraft
        ? { ...prev, workoutDraft: nextDraft, date: prev.date ?? date }
        : { workoutDraft: null, activeSince: null, restUntil: null, restPausedSeconds: null, date: null };
    });
  }, [date, editingWorkoutId]);
  const [exercisePicker, setExercisePicker] = useState<number | null>(null);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [foodSearch, setFoodSearch] = useState('');
  const [onlineFoods, setOnlineFoods] = useState<OnlineFoodMatch[]>([]);
  const [onlineLookupBusy, setOnlineLookupBusy] = useState(false);
  const [onlineLookupError, setOnlineLookupError] = useState<string | null>(null);
  const [selectedMealId, setSelectedMealId] = useState<string | null>(null);
  const [waterDraft, setWaterDraft] = useState('');
  const [sleepDraft, setSleepDraft] = useState('');
  const activeSince = editingWorkoutId ? null : activeWorkout.activeSince;
  const [clockNow, setClockNow] = useState(() => Date.now());
  const restUntil = editingWorkoutId ? null : activeWorkout.restUntil;
  const setRestUntil = useCallback((updater: number | null | ((prev: number | null) => number | null)) => {
    setActiveWorkoutSnapshot(prev => ({
      ...prev,
      restUntil: typeof updater === 'function' ? updater(prev.restUntil) : updater,
    }));
  }, []);
  const restPausedSeconds = editingWorkoutId ? null : activeWorkout.restPausedSeconds;
  const setRestPausedSeconds = useCallback((updater: number | null | ((prev: number | null) => number | null)) => {
    setActiveWorkoutSnapshot(prev => ({
      ...prev,
      restPausedSeconds: typeof updater === 'function' ? updater(prev.restPausedSeconds) : updater,
    }));
  }, []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeGuide, setActiveGuide] = useState<ExerciseGuide | null>(null);
  const [selectedLiftHistory, setSelectedLiftHistory] = useState<string | null>(null);
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const scrollRef = useRef<ScreenScrollRef | null>(null);
  const workoutFormY = useRef<number | null>(null);
  const pendingScrollToWorkout = useRef(false);
  const foodFormY = useRef<number | null>(null);
  const pendingScrollToFood = useRef(false);
  const insets = useSafeAreaInsets();
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;

  const scrollToWorkoutForm = useCallback(() => {
    if (workoutFormY.current !== null) {
      pendingScrollToWorkout.current = false;
      scrollRef.current?.scrollTo({ y: Math.max(0, workoutFormY.current - 12), animated: true });
    } else {
      pendingScrollToWorkout.current = true;
    }
  }, []);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [nextSessions, nextLogs, settings, routines] = await Promise.all([
        gymSessionsRepository.getAll(),
        logsRepository.getAll(),
        loadBodyTrackingSettings(),
        loadSavedWorkouts(),
      ]);
      setSessions(nextSessions
        .filter((record): record is WorkoutEntry => typeof record.date === 'string')
        .sort((first, second) => second.date.localeCompare(first.date)));
      setLogs(nextLogs);
      setTargets(settings.targets);
      setPlan(settings.plan);
      setHideNutritionNumbers(settings.hideNutritionNumbers);
      setSavedMeals(settings.savedMeals);
      setSavedWorkouts(routines);
      setSelectedDay(getWeekday(date));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load Body tracking.');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void hydrateActiveWorkoutSnapshot();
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
  const weeklyTotalMinutes = weeklyMinutes.reduce((sum, day) => sum + day.minutes, 0);
  const weeklySessionCount = weeklyMinutes.reduce((sum, day) => sum + sessions.filter(session => session.date === day.date).length, 0);
  const peakDay = weeklyMinutes.reduce((best, day) => day.minutes > best.minutes ? day : best, weeklyMinutes[0] ?? { date, minutes: 0 });
  const maxMinutes = Math.max(1, peakDay.minutes);
  const manualRecords = logs
    .filter(entry => entry.type === 'personal_record')
    .sort((first, second) => display(second.date).localeCompare(display(first.date)));
  const bestLifts = useMemo(() => maxWeightRecords(sessions), [sessions]);
  const autoRecords = useMemo(() => {
    let bestCardioDistance: { name: string; value: number; date: string } | null = null;
    let bestCardioDuration: { name: string; value: number; date: string } | null = null;
    let bestBodyweightReps: { name: string; value: number; date: string } | null = null;
    let bestBodyweightHold: { name: string; value: number; date: string } | null = null;
    for (const session of sessions) {
      for (const raw of Array.isArray(session.exercises) ? session.exercises : []) {
        const ex = normalizeExerciseEntry(raw);
        if (ex.kind === 'cardio') {
          if ((ex.distanceKm ?? 0) > (bestCardioDistance?.value ?? 0)) {
            bestCardioDistance = { name: ex.name, value: ex.distanceKm ?? 0, date: session.date };
          }
          if ((ex.durationMinutes ?? 0) > (bestCardioDuration?.value ?? 0)) {
            bestCardioDuration = { name: ex.name, value: ex.durationMinutes ?? 0, date: session.date };
          }
        } else if (ex.kind === 'bodyweight') {
          const maxSetReps = Math.max(ex.reps, ...(ex.setRows ?? []).map(s => s.reps));
          if (maxSetReps > (bestBodyweightReps?.value ?? 0)) {
            bestBodyweightReps = { name: ex.name, value: maxSetReps, date: session.date };
          }
          if ((ex.holdSeconds ?? 0) > (bestBodyweightHold?.value ?? 0)) {
            bestBodyweightHold = { name: ex.name, value: ex.holdSeconds ?? 0, date: session.date };
          }
        }
      }
    }
    const proteinByDay = new Map<string, number>();
    const waterByDay = new Map<string, number>();
    let bestSleep: { value: number; date: string } | null = null;
    for (const entry of logs) {
      const d = display(entry.date);
      if (!d) continue;
      if (entry.type === 'meal') {
        proteinByDay.set(d, (proteinByDay.get(d) ?? 0) + numeric(entry.protein));
      } else if (entry.type === 'water') {
        waterByDay.set(d, (waterByDay.get(d) ?? 0) + numeric(entry.amount));
      } else if (entry.type === 'sleep' && numeric(entry.amount) > (bestSleep?.value ?? 0)) {
        bestSleep = { value: numeric(entry.amount), date: d };
      }
    }
    const topProtein = [...proteinByDay.entries()].sort((a, b) => b[1] - a[1])[0];
    const topWater = [...waterByDay.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      bestCardioDistance,
      bestCardioDuration,
      bestBodyweightReps,
      bestBodyweightHold,
      bestProtein: topProtein && topProtein[1] > 0 ? { value: Math.round(topProtein[1] * 10) / 10, date: topProtein[0] } : null,
      bestWater: topWater && topWater[1] > 0 ? { value: Math.round(topWater[1]), date: topWater[0] } : null,
      bestSleep,
    };
  }, [logs, sessions]);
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

  const waterAmount = Number(waterDraft);
  const sleepAmount = Number(sleepDraft);
  const waterValid = waterDraft.trim().length > 0 && Number.isFinite(waterAmount) && waterAmount > 0;
  const sleepValid = sleepDraft.trim().length > 0 && Number.isFinite(sleepAmount) && sleepAmount > 0;
  const hasActiveWorkout = workoutDraft !== null && !editingWorkoutId;
  const restSecondsLeft = restPausedSeconds !== null
    ? restPausedSeconds
    : restUntil && restUntil > clockNow
      ? Math.ceil((restUntil - clockNow) / 1000)
      : 0;

  function discardWorkoutState() {
    if (editingWorkoutId) {
      setEditWorkoutDraft(null);
      setEditingWorkoutId(null);
    } else {
      clearActiveWorkoutSnapshot();
    }
  }

  function hasWorkoutProgress() {
    if (!workoutDraft) return false;
    const elapsedSeconds = activeSince ? Math.floor((clockNow - activeSince) / 1000) : 0;
    if (elapsedSeconds > 0) return true;
    if (workoutDraft.notes.trim() || workoutDraft.durationMinutes.trim() || workoutDraft.isBenchmarkAttempt) return true;
    return workoutDraft.exercises.some(ex =>
      ex.name.trim()
      || ex.durationMinutes.trim()
      || ex.distanceKm.trim()
      || ex.holdSeconds.trim()
      || ex.setRows.some(set => set.completed || set.weight.trim()),
    );
  }

  const requestCancelWorkout = useCallback(() => {
    if (hasWorkoutProgress()) {
      setDiscardDialogOpen(true);
    } else {
      discardWorkoutState();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workoutDraft, activeSince, clockNow]);

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (discardDialogOpen) {
        setDiscardDialogOpen(false);
        return true;
      }
      if (tab === 'Train' && workoutDraft) {
        requestCancelWorkout();
        return true;
      }
      if (tab === 'Fuel' && addingFood) {
        setAddingFood(false);
        return true;
      }
      if (editingPlan) {
        setEditingPlan(false);
        return true;
      }
      if (editingTargets) {
        setEditingTargets(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [discardDialogOpen, tab, addingFood, workoutDraft, editingPlan, editingTargets, requestCancelWorkout]));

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

  function addSet(index: number) {
    setWorkoutDraft(current => current ? ({
      ...current,
      exercises: current.exercises.map((exercise, exerciseIndex) => {
        if (exerciseIndex !== index || exercise.setRows.length >= 20) return exercise;
        const last = exercise.setRows[exercise.setRows.length - 1];
        const nextRow: SetDraft = {
          reps: last?.reps ?? (exercise.kind === 'bodyweight' ? '' : '10'),
          weight: last?.weight ?? '',
          completed: false,
        };
        const setRows = [...exercise.setRows, nextRow];
        return { ...exercise, sets: String(setRows.length), setRows };
      }),
    }) : current);
  }

  function removeSet(index: number) {
    setWorkoutDraft(current => current ? ({
      ...current,
      exercises: current.exercises.map((exercise, exerciseIndex) => {
        if (exerciseIndex !== index || exercise.setRows.length <= 1) return exercise;
        const setRows = exercise.setRows.slice(0, -1);
        return { ...exercise, sets: String(setRows.length), setRows };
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

  function beginWorkout() {
    if (hasActiveWorkout) {
      scrollToWorkoutForm();
      return;
    }
    const todayPlan = plan.days[getWeekday(date)];
    const planItems = summarizePlanDayItems(todayPlan).items;
    const prefilledExercises: ExerciseDraft[] = planItems.length > 0
      ? planItems.map(item => {
          const base = blankExercise(item.name);
          const sets = item.kind === 'cardio' ? 0 : Math.max(1, Math.min(20, item.sets ?? 3));
          const defaultReps = item.reps ? String(item.reps) : (item.kind === 'bodyweight' ? '' : '10');
          const defaultWeight = item.kind === 'strength' && item.weight ? String(item.weight) : '';
          return {
            ...base,
            kind: item.kind,
            kindExplicit: true,
            sets: item.kind === 'cardio' ? '0' : String(sets),
            reps: item.kind === 'cardio' ? '' : defaultReps,
            weight: defaultWeight,
            durationMinutes: item.durationMinutes ? String(item.durationMinutes) : '',
            distanceKm: item.distanceKm ? String(item.distanceKm) : '',
            holdSeconds: item.holdSeconds ? String(item.holdSeconds) : '',
            setRows: item.kind === 'cardio'
              ? []
              : Array.from({ length: sets }, () => ({ reps: defaultReps, weight: defaultWeight, completed: false })),
          };
        })
      : [blankExercise()];
    setEditingWorkoutId(null);
    setEditWorkoutDraft(null);
    const startedAt = startActiveWorkout({
      title: todayPlan?.isRest ? '' : (todayPlan?.focus ?? ''),
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: prefilledExercises,
    }, date);
    setClockNow(startedAt);
    setError(null);
    setNotice(null);
    workoutFormY.current = null;
    pendingScrollToWorkout.current = true;
  }

  function beginTemplate(title: string, exercises: readonly string[]) {
    setEditingWorkoutId(null);
    setEditWorkoutDraft(null);
    const startedAt = startActiveWorkout(
      { title, durationMinutes: '', notes: '', isBenchmarkAttempt: false, exercises: exercises.map(blankExercise) },
      date,
    );
    setClockNow(startedAt);
    setError(null);
    setNotice(null);
    workoutFormY.current = null;
    pendingScrollToWorkout.current = true;
  }

  function beginEditWorkout(session: WorkoutEntry) {
    setEditWorkoutDraft({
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
    workoutFormY.current = null;
    pendingScrollToWorkout.current = true;
  }

  async function runOnlineFoodLookup() {
    const q = foodDraft.name.trim();
    if (q.length < 2 || onlineLookupBusy) return;
    setOnlineLookupBusy(true);
    setOnlineLookupError(null);
    const started = Date.now();
    try {
      const matches = await searchOpenFoodFacts(q);
      recordNetworkOp('open_food_facts', Date.now() - started, true, `${matches.length} hits`);
      setOnlineFoods(matches);
      if (matches.length === 0) setOnlineLookupError('No matching food found online. Enter values manually below.');
    } catch (caught) {
      recordNetworkOp('open_food_facts', Date.now() - started, false, caught instanceof Error ? caught.message : 'fetch_error');
      setOnlineFoods([]);
      setOnlineLookupError('Could not reach Open Food Facts right now. Check connection or enter values manually.');
    } finally {
      setOnlineLookupBusy(false);
    }
  }

  function applyOnlineFood(match: OnlineFoodMatch) {
    setFoodDraft(current => ({
      ...current,
      name: match.brand ? `${match.title} (${match.brand})` : match.title,
      serving: match.serving,
      calories: String(match.calories),
      protein: String(match.protein),
      carbs: String(match.carbs),
      fat: String(match.fat),
      fiber: String(match.fiber),
      sodium: String(match.sodium),
    }));
    setOnlineFoods([]);
    setOnlineLookupError(null);
    void successHaptic();
  }

  async function submitFood() {
    if (saving) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await saveFoodEntry({ ...foodDraft, date });
      setFoodDraft(emptyFood());
      setAddingFood(false);
      await successHaptic();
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
      await successHaptic();
      await load();
      setNotice(`${display(entry.title)} added to ${formatBodyDate(date)}.`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'That food could not be repeated.');
    }
  }

  async function repeatSavedMeal(meal: SavedMeal) {
    try {
      await saveFoodEntry({ date, name: meal.title, meal: meal.meal, serving: meal.serving, calories: meal.calories, protein: meal.protein, carbs: meal.carbs, fat: meal.fat, fiber: meal.fiber, sodium: meal.sodium });
      await successHaptic();
      await load();
      setNotice(`${meal.title} added to ${formatBodyDate(date)}.`);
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

  async function submitWellness(type: 'water' | 'sleep', presetAmount?: number) {
    const amount = presetAmount !== undefined ? String(presetAmount) : (type === 'water' ? waterDraft : sleepDraft);
    const numericVal = Number(amount);
    if (!amount.trim() || !Number.isFinite(numericVal) || numericVal <= 0) {
      setError(type === 'water' ? 'Enter a water amount greater than 0 ml.' : 'Enter sleep hours greater than 0.');
      return;
    }
    setError(null);
    try {
      await saveBodyWellnessEntry({ date, type, amount, replaceExisting: type === 'sleep' });
      if (presetAmount === undefined) {
        if (type === 'water') setWaterDraft('');
        else setSleepDraft('');
      }
      await successHaptic();
      await load();
      setNotice(type === 'water' ? `Added ${numericVal} ml water.` : `Sleep set to ${numericVal} h.`);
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

  async function saveCurrentAsRoutine() {
    if (!workoutDraft || saving) return;
    setError(null);
    setNotice(null);
    try {
      const next = await saveWorkoutTemplate({
        title: workoutDraft.title,
        exercises: workoutDraft.exercises.map(ex => ex.name),
      });
      setSavedWorkouts(next);
      await successHaptic();
      setNotice(`Saved routine "${workoutDraft.title.trim()}".`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Routine could not be saved.');
    }
  }

  async function submitWorkout() {
    if (saving || !workoutDraft) return;
    const cleanTitle = workoutDraft.title.trim();
    if (!cleanTitle) {
      setError('Enter a workout name.');
      return;
    }
    const seenExercises = new Set<string>();
    for (const ex of workoutDraft.exercises) {
      const key = ex.name.trim().toLowerCase();
      if (!key) continue;
      if (seenExercises.has(key)) {
        setError(`Duplicate exercise: ${ex.name.trim()}. Remove the duplicate before saving.`);
        return;
      }
      seenExercises.add(key);
    }
    if (!editingWorkoutId) {
      const duplicateToday = sessions.some(item => item.date === date && item.title.trim().toLowerCase() === cleanTitle.toLowerCase());
      if (duplicateToday && !savedWorkouts.some(item => item.title.trim().toLowerCase() === cleanTitle.toLowerCase())) {
        setError(`You already have a workout named "${cleanTitle}" today. Pick a distinct name.`);
        return;
      }
    }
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
      if (editingWorkoutId) {
        await updateWorkoutEntry(editingWorkoutId, input);
        setEditWorkoutDraft(null);
        setEditingWorkoutId(null);
      } else {
        await saveWorkoutEntry(input);
        clearActiveWorkoutSnapshot();
      }
      await successHaptic();
      await load();
      setNotice(editingWorkoutId ? 'Workout updated.' : 'Workout saved and added to your Body activity.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Workout could not be saved.');
    } finally {
      setSaving(false);
    }
  }

  const isToday = date === localDateStr();
  const isPast = date < localDateStr();
  const hasLoggedSessions = todaySessions.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
    <Screen transitionKey={tab} scrollRef={scrollRef}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {(['Train', 'Fuel', 'Records'] as const).map(section => (
          <Pressable key={section} accessibilityRole="tab" accessibilityLabel={section}
            accessibilityState={{ selected: tab === section }}
            onPress={() => setBodySection(section)}
            style={{ flexGrow: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12, backgroundColor: tab === section ? COLORS.selectedSurface : COLORS.surface, borderRadius: RADII.row }}
          ><Text style={{ color: COLORS.text }}>{section}</Text></Pressable>
        ))}
      </View>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginTop: 4, marginBottom: 14 }}>
        {tab === 'Train' ? 'Train.' : tab === 'Fuel' ? 'Fuel.' : 'Records.'}
      </Text>

      {tab !== 'Records' ? (
        <View style={{ marginBottom: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <Pressable accessibilityLabel="Previous day" onPress={() => setDate(current => addDays(current, -1))} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: COLORS.surface2 }}>
              <Text style={{ color: COLORS.text, fontSize: 22 }}>‹</Text>
            </Pressable>
            <View style={{ flex: 1, alignItems: 'center' }}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 15 }}>{formatBodyDate(date)}</Text>
            </View>
            <Pressable accessibilityLabel="Next day" onPress={() => setDate(current => addDays(current, 1))} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: COLORS.surface2 }}>
              <Text style={{ color: COLORS.text, fontSize: 22 }}>›</Text>
            </Pressable>
          </View>
          {date !== localDateStr() ? (
            <View style={{ alignItems: 'center', marginTop: 8 }}>
              <Pressable accessibilityLabel="Jump to today" hitSlop={2} onPress={() => setDate(localDateStr())} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: 'center' }}>
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>Back to Today</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {error ? <View style={{ ...cardStyle, borderColor: COLORS.accent }}><Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>{error}</Text><Button label="Retry" secondary onPress={() => void load()} /></View> : null}
      {notice ? <Text accessibilityRole="text" style={{ color: COLORS.muted, marginBottom: 12 }}>{notice}</Text> : null}
      {loading ? <View style={{ ...cardStyle, height: 72 }} /> : null}

      {tab === 'Train' ? (
        <>
          <View style={{ backgroundColor: COLORS.surface, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, padding: 18, marginBottom: 18 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text style={labelStyle}>{isToday ? 'TODAY’S FOCUS' : isPast ? 'DAY’S FOCUS' : 'PLANNED FOCUS'}</Text>
              {hasLoggedSessions ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: COLORS.selectedSurface, borderWidth: 1, borderColor: COLORS.creamMuted }}>
                  <Text style={{ color: COLORS.cream, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Completed</Text>
                </View>
              ) : plannedDay?.isRest ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border }}>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Rest</Text>
                </View>
              ) : plannedDay?.focus ? (
                <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder }}>
                  <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Planned</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 30, lineHeight: 34 }}>{plannedDay?.focus || (plannedDay?.isRest ? 'Rest day.' : 'Ready when you are.')}</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 14, lineHeight: 20, marginTop: 6 }}>
              {(() => {
                if (plannedDay?.isRest) return 'Recovery day. Move gently if you feel like it.';
                const meta = summarizePlanDayItems(plannedDay);
                if (meta.items.length === 0) {
                  return `${todaySessions.length} session${todaySessions.length === 1 ? '' : 's'} recorded ${isToday ? 'today' : 'on this day'}.`;
                }
                const names = meta.items.map(it => {
                  if (it.kind === 'cardio') {
                    const bits = [it.distanceKm ? `${it.distanceKm} km` : '', it.durationMinutes ? `${it.durationMinutes} min` : ''].filter(Boolean);
                    return bits.length ? `${it.name} (${bits.join(' · ')})` : it.name;
                  }
                  return it.name;
                });
                return names.join(' · ');
              })()}
            </Text>
            <Button
              label={hasActiveWorkout ? 'Resume workout' : 'Start workout'}
              onPress={beginWorkout}
              style={{ marginTop: 16 }}
            />
            <Text style={{ ...fieldLabelStyle, marginTop: 16, marginBottom: 8 }}>QUICK START</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {STARTER_WORKOUT_TEMPLATES.map(template => (
                <Pressable
                  key={template.title}
                  accessibilityLabel={template.title}
                  hitSlop={2}
                  onPress={() => beginTemplate(template.title, template.exercises)}
                  style={{
                    width: '48%',
                    flexGrow: 1,
                    minHeight: 44,
                    paddingHorizontal: 14,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: COLORS.surface2,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text numberOfLines={1} style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{template.title}</Text>
                </Pressable>
              ))}
            </View>
            {savedWorkouts.length > 0 ? (
              <>
                <Text style={{ ...fieldLabelStyle, marginTop: 12, marginBottom: 8 }}>Saved routines</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {savedWorkouts.map(routine => (
                    <Pressable
                      key={routine.title}
                      accessibilityLabel={`Start saved routine ${routine.title}`}
                      onPress={() => beginTemplate(routine.title, routine.exercises)}
                      style={{
                        width: '48%',
                        flexGrow: 1,
                        minHeight: 46,
                        paddingHorizontal: 14,
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: COLORS.creamMuted,
                        backgroundColor: COLORS.surface2,
                        justifyContent: 'center',
                      }}
                    >
                      <Text numberOfLines={1} style={{ color: COLORS.cream, fontFamily: 'Geist_600SemiBold', fontSize: 13 }}>{routine.title}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <Button label={editingPlan ? 'Close weekly routine' : 'Plan your week'} secondary onPress={() => {
              setEditingPlan(value => !value);
              setSelectedDay(getWeekday(date));
              setError(null);
            }} style={{ marginTop: 12 }} />
          </View>

          {editingPlan ? (
            <WeeklyPlanEditor
              plan={plan}
              selectedDay={selectedDay}
              onSelectDay={setSelectedDay}
              onChangePlan={setPlan}
              onSave={() => void submitPlan()}
              saving={saving}
              recentExercises={recentExercises}
              savedRoutines={savedWorkouts}
            />
          ) : null}

          {weeklyMinutes.some(day => day.minutes > 0) ? (
            <View style={{ ...cardStyle, marginBottom: 16 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 16 }}>
                <View>
                  <Text style={labelStyle}>LAST 7 DAYS</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
                    <Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 34, lineHeight: 36 }}>{weeklyTotalMinutes}</Text>
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>min · {weeklySessionCount} {weeklySessionCount === 1 ? 'session' : 'sessions'}</Text>
                  </View>
                </View>
                {peakDay.minutes > 0 ? (
                  <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder }}>
                    <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                      Best {DAYS[getWeekday(peakDay.date)]?.slice(0, 3)} · {peakDay.minutes} min
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
                {weeklyMinutes.map(day => {
                  const ratio = day.minutes > 0 ? Math.max(0.14, day.minutes / maxMinutes) : 0;
                  const isPeak = day.minutes > 0 && day.minutes === peakDay.minutes;
                  const isSelected = day.date === date;
                  return (
                    <Pressable
                      key={day.date}
                      accessibilityLabel={`${DAYS[getWeekday(day.date)] ?? day.date}: ${day.minutes} minutes`}
                      onPress={() => setDate(day.date)}
                      style={{ flex: 1, alignItems: 'center', gap: 6 }}
                    >
                      <Text style={{ color: day.minutes > 0 ? COLORS.text : COLORS.muted, opacity: day.minutes > 0 ? 1 : 0.7, fontFamily: 'GeistMono_400Regular', fontSize: 12, fontVariant: ['tabular-nums'] }}>
                        {day.minutes > 0 ? `${day.minutes}` : '0'}
                      </Text>
                      <View style={{ width: '100%', maxWidth: 26, height: 84, borderRadius: 13, backgroundColor: COLORS.surface2, overflow: 'hidden', justifyContent: 'flex-end', borderWidth: isSelected ? 1 : 0, borderColor: COLORS.creamMuted }}>
                        {ratio > 0 ? (
                          <View style={{ width: '100%', height: `${Math.round(ratio * 100)}%`, borderRadius: 13, backgroundColor: isPeak ? COLORS.accent : COLORS.cream }} />
                        ) : null}
                      </View>
                      <Text style={{ color: isSelected ? COLORS.text : COLORS.muted, fontFamily: isSelected ? 'Geist_600SemiBold' : 'GeistMono_400Regular', fontSize: 12 }}>
                        {DAYS[getWeekday(day.date)]?.slice(0, 1) ?? ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {workoutDraft ? (
            <View
              style={cardStyle}
              onLayout={event => {
                workoutFormY.current = event.nativeEvent.layout.y;
                if (pendingScrollToWorkout.current) {
                  pendingScrollToWorkout.current = false;
                  scrollRef.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - 12), animated: true });
                }
              }}
            >
              <Text style={{ ...labelStyle, marginBottom: 12 }}>{editingWorkoutId ? 'EDIT WORKOUT' : 'CAPTURE WORKOUT'}</Text>
              <Field label="Workout name" value={workoutDraft.title} onChange={value => setWorkoutDraft(current => current ? { ...current, title: value } : current)} placeholder="e.g. Push day" />
              {editingWorkoutId ? (
                <Field label="Duration in minutes (optional)" value={workoutDraft.durationMinutes} onChange={value => setWorkoutDraft(current => current ? { ...current, durationMinutes: value } : current)} keyboardType="decimal-pad" />
              ) : null}
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', marginVertical: 10 }}>Exercises</Text>
              {workoutDraft.exercises.map((exercise, index) => (
                <View key={index} style={{ borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 14, marginBottom: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    <Text style={fieldLabelStyle}>EXERCISE {index + 1}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {isKnownExercise(exercise.name) ? (
                        <View
                          accessible
                          accessibilityLabel={`${exercise.name} type: ${exercise.kind}`}
                          style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
                        >
                          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'capitalize' }}>{exercise.kind}</Text>
                        </View>
                      ) : (
                        <Pressable
                          accessibilityLabel={`Switch exercise ${index + 1} type, currently ${exercise.kind}`}
                          hitSlop={2}
                          onPress={() => {
                            const order: ExerciseKind[] = ['strength', 'bodyweight', 'cardio'];
                            const next = order[(order.indexOf(exercise.kind) + 1) % order.length]!;
                            setExerciseKind(index, next);
                          }}
                          style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
                        >
                          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'capitalize' }}>{exercise.kind}</Text>
                        </Pressable>
                      )}
                      <Pressable
                        accessibilityLabel={`Form guide for ${exercise.name || `exercise ${index + 1}`}`}
                        hitSlop={2}
                        onPress={() => setActiveGuide(getExerciseGuide(exercise.name, exercise.kind))}
                        style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder, justifyContent: 'center' }}
                      >
                        <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Guide</Text>
                      </Pressable>
                    </View>
                  </View>
                  <Field label="Exercise name" value={exercise.name} onChange={value => setExerciseField(index, 'name', value)} />
                  <Button label="Browse exercises" secondary onPress={() => { setExercisePicker(exercisePicker === index ? null : index); setExerciseSearch(''); }} style={{ marginBottom: 10 }} />
                  {exercisePicker === index ? (
                    <View style={{ backgroundColor: COLORS.surface2, borderRadius: 16, padding: 10, marginBottom: 10 }}>
                      <Field label="Search movements" value={exerciseSearch} onChange={setExerciseSearch} />
                      {exerciseOptions.map(name => (
                        <View key={name} style={{ flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: COLORS.border }}>
                          <Pressable accessibilityRole="button" onPress={() => { setExerciseField(index, 'name', name); setExercisePicker(null); }} style={{ flex: 1, minHeight: 46, justifyContent: 'center' }}>
                            <Text style={{ color: COLORS.text }}>{name}{recentExercises.includes(name) ? ' · Recent' : ''}</Text>
                          </Pressable>
                          <Pressable
                            accessibilityLabel={`How to do ${name}`}
                            hitSlop={2}
                            onPress={() => setActiveGuide(getExerciseGuide(name, inferExerciseKind(name)))}
                            style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' }}
                          >
                            <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Info</Text>
                          </Pressable>
                        </View>
                      ))}
                      {exerciseOptions.length === 0 ? <Text style={{ color: COLORS.muted, padding: 8 }}>No matching movement. You can enter a custom name.</Text> : null}
                    </View>
                  ) : null}
                  {exercise.kind === 'cardio' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Field label="Time (min, optional)" value={exercise.durationMinutes} onChange={value => setExerciseField(index, 'durationMinutes', value)} keyboardType="decimal-pad" />
                      <Field label="Distance (km, optional)" value={exercise.distanceKm} onChange={value => setExerciseField(index, 'distanceKm', value)} keyboardType="decimal-pad" />
                    </View>
                  ) : (
                    <>
                      {exercise.kind === 'bodyweight' && /\b(plank|hang|wall sit|hollow|hold|bridge hold)\b/i.test(exercise.name) ? (
                        <Field label="Hold per set (sec, optional)" value={exercise.holdSeconds} onChange={value => setExerciseField(index, 'holdSeconds', value)} keyboardType="number-pad" />
                      ) : null}
                      <View style={{ gap: 6 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, gap: 8 }}>
                          <Text style={{ ...fieldLabelStyle, width: 34 }}>Set</Text>
                          <Text style={{ ...fieldLabelStyle, flex: 1 }}>{exercise.kind === 'bodyweight' ? 'Reps' : 'Reps'}</Text>
                          {exercise.kind === 'strength' ? <Text style={{ ...fieldLabelStyle, flex: 1 }}>kg</Text> : null}
                          <View style={{ width: 40 }} />
                        </View>
                        {exercise.setRows.map((set, setIndex) => (
                          <View
                            key={setIndex}
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 8,
                              backgroundColor: set.completed ? COLORS.selectedSurface : COLORS.surface2,
                              borderRadius: 12,
                              paddingHorizontal: 8,
                              paddingVertical: 6,
                              opacity: set.completed ? 0.78 : 1,
                            }}
                          >
                            <Text style={{ width: 34, color: set.completed ? COLORS.muted : COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 13 }}>
                              {setIndex + 1}
                            </Text>
                            <TextInput
                              accessibilityLabel={`Set ${setIndex + 1} reps`}
                              value={set.reps}
                              onChangeText={value => setExerciseSet(index, setIndex, 'reps', value)}
                              keyboardType="number-pad"
                              placeholder="—"
                              placeholderTextColor={COLORS.muted}
                              style={{
                                flex: exercise.kind === 'strength' ? 1 : 0,
                                width: exercise.kind === 'strength' ? undefined : 112,
                                minHeight: 44,
                                borderRadius: 10,
                                borderWidth: 1,
                                borderColor: COLORS.border,
                                backgroundColor: COLORS.bg,
                                color: COLORS.text,
                                paddingHorizontal: 10,
                                textAlign: exercise.kind === 'strength' ? 'left' : 'center',
                                fontFamily: 'GeistMono_500Medium',
                                fontSize: 14,
                                fontVariant: ['tabular-nums'],
                              }}
                            />
                            {exercise.kind === 'strength' ? (
                              <TextInput
                                accessibilityLabel={`Set ${setIndex + 1} weight in kg`}
                                value={set.weight}
                                onChangeText={value => setExerciseSet(index, setIndex, 'weight', value)}
                                keyboardType="decimal-pad"
                                placeholder="0"
                                placeholderTextColor={COLORS.muted}
                                style={{
                                  flex: 1,
                                  minHeight: 44,
                                  borderRadius: 10,
                                  borderWidth: 1,
                                  borderColor: COLORS.border,
                                  backgroundColor: COLORS.bg,
                                  color: COLORS.text,
                                  paddingHorizontal: 10,
                                  fontFamily: 'GeistMono_500Medium',
                                  fontSize: 14,
                                }}
                              />
                            ) : null}
                            <Pressable
                              accessibilityLabel={set.completed ? `Mark set ${setIndex + 1} incomplete` : `Mark set ${setIndex + 1} done`}
                              accessibilityState={{ checked: Boolean(set.completed) }}
                              onPress={() => {
                                const completed = !set.completed;
                                setWorkoutDraft(current => current ? ({ ...current, exercises: current.exercises.map((item, i) => i === index ? { ...item, setRows: item.setRows.map((row, r) => r === setIndex ? { ...row, completed } : row) } : item) }) : current);
                                if (completed) {
                                  setRestPausedSeconds(null);
                                  setRestUntil(Date.now() + 90000);
                                }
                              }}
                              style={{
                                width: 40,
                                height: 40,
                                borderRadius: 20,
                                borderWidth: 1.5,
                                borderColor: set.completed ? COLORS.accent : COLORS.muted,
                                backgroundColor: set.completed ? COLORS.accent : 'transparent',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              {set.completed ? <PrototypeIcon name="check" size={18} color={COLORS.onAccent} /> : null}
                            </Pressable>
                          </View>
                        ))}
                        <View style={{ flexDirection: 'row', gap: 8, marginTop: 8, marginBottom: 10 }}>
                          <Pressable
                            accessibilityLabel={`Remove last set from exercise ${index + 1}`}
                            disabled={exercise.setRows.length <= 1}
                            onPress={() => removeSet(index)}
                            style={{
                              flex: 1,
                              minHeight: 44,
                              borderRadius: 14,
                              borderWidth: 1,
                              borderColor: COLORS.border,
                              backgroundColor: COLORS.surface2,
                              alignItems: 'center',
                              justifyContent: 'center',
                              opacity: exercise.setRows.length <= 1 ? 0.4 : 1,
                            }}
                          >
                            <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 13 }}>− Remove set</Text>
                          </Pressable>
                          <Pressable
                            accessibilityLabel={`Add set to exercise ${index + 1}`}
                            onPress={() => addSet(index)}
                            style={{
                              flex: 1,
                              minHeight: 44,
                              borderRadius: 14,
                              borderWidth: 1,
                              borderColor: COLORS.creamMuted,
                              backgroundColor: COLORS.surface2,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Text style={{ color: COLORS.cream, fontFamily: 'Geist_600SemiBold', fontSize: 13 }}>+ Add set</Text>
                          </Pressable>
                        </View>
                      </View>
                    </>
                  )}
                  {workoutDraft.exercises.length > 1 ? (
                    <Pressable
                      accessibilityLabel={`Remove exercise ${index + 1}`}
                      onPress={() => setWorkoutDraft(current => current ? { ...current, exercises: current.exercises.filter((_, itemIndex) => itemIndex !== index) } : current)}
                      style={{ alignSelf: 'flex-end', minHeight: 36, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, marginBottom: 4 }}
                    >
                      <PrototypeIcon name="trash" size={14} color={COLORS.danger} />
                      <Text style={{ color: COLORS.danger, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Remove exercise</Text>
                    </Pressable>
                  ) : null}
                </View>
              ))}
              <Button label="Add exercise" secondary onPress={() => setWorkoutDraft(current => current ? { ...current, exercises: [...current.exercises, blankExercise()] } : current)} style={{ marginBottom: 12 }} />
              <Pressable accessibilityRole="button" accessibilityLabel="Mark as a PR attempt" accessibilityState={{ checked: workoutDraft.isBenchmarkAttempt }} onPress={() => setWorkoutDraft(current => current ? { ...current, isBenchmarkAttempt: !current.isBenchmarkAttempt } : current)} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, backgroundColor: workoutDraft.isBenchmarkAttempt ? COLORS.cream : COLORS.surface, alignItems: 'center', justifyContent: 'center' }}>
                  {workoutDraft.isBenchmarkAttempt ? <Text style={{ color: COLORS.ink }}>✓</Text> : null}
                </View>
                <Text style={{ color: COLORS.text }}>PR attempt</Text>
              </Pressable>
              <Field label="Notes (optional)" value={workoutDraft.notes} onChange={value => setWorkoutDraft(current => current ? { ...current, notes: value } : current)} multiline />
              {error ? (
                <Text accessibilityRole="alert" style={{ color: COLORS.accent, fontFamily: 'Geist_400Regular', fontSize: 13, lineHeight: 19, marginBottom: 10 }}>
                  {error}
                </Text>
              ) : null}
              <Button label={saving ? 'Saving…' : editingWorkoutId ? 'Save changes' : 'Save workout'} disabled={saving} onPress={() => void submitWorkout()} />
              {!editingWorkoutId ? (
                <Button label="Save as routine" secondary disabled={saving} onPress={() => void saveCurrentAsRoutine()} style={{ marginTop: 8 }} />
              ) : null}
              <Pressable accessibilityLabel="Cancel workout" onPress={requestCancelWorkout} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}>
                <Text style={{ color: COLORS.muted, fontFamily: 'Geist_600SemiBold', fontSize: 14 }}>Cancel workout</Text>
              </Pressable>
            </View>
          ) : null}

          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>WORKOUTS · {formatBodyDate(date)}</Text>
          {todaySessions.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No workouts recorded for this day yet.</Text></View> : todaySessions.map((session, index) => {
            const exercises = (Array.isArray(session.exercises) ? session.exercises : []).map(ex => normalizeExerciseEntry(ex));
            const setCount = exercises.reduce((count, exercise) => count + exercise.sets, 0);
            const mins = numeric(session.durationMinutes ?? session.minutes);
            const totalVolume = computeSessionVolume(exercises);
            return (
              <MotionItem key={session.id} index={index} style={{ ...cardStyle, padding: 18 }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 28, lineHeight: 32 }}>{session.title || 'Workout'}</Text>
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 4 }}>{formatBodyDate(session.date)}</Text>
                  </View>
                  {session.isBenchmarkAttempt ? (
                    <View style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12, backgroundColor: COLORS.accentSoft, borderWidth: 1, borderColor: COLORS.accentBorder }}>
                      <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Benchmark</Text>
                    </View>
                  ) : null}
                </View>

                <View style={{ flexDirection: 'row', gap: 8, marginTop: 14, marginBottom: 12 }}>
                  <View style={{ flex: 1, backgroundColor: COLORS.surface2, borderRadius: 14, padding: 10 }}>
                    <Text style={fieldLabelStyle}>TIME</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 16, marginTop: 4 }}>{mins ? `${mins} min` : '—'}</Text>
                  </View>
                  <View style={{ flex: 1, backgroundColor: COLORS.surface2, borderRadius: 14, padding: 10 }}>
                    <Text style={fieldLabelStyle}>{setCount ? 'SETS' : 'ITEMS'}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 16, marginTop: 4 }}>{setCount || exercises.length}</Text>
                  </View>
                  <View style={{ flex: 1, backgroundColor: COLORS.surface2, borderRadius: 14, padding: 10 }}>
                    <Text style={fieldLabelStyle}>{totalVolume > 0 ? 'VOLUME' : 'TYPE'}</Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 16, marginTop: 4 }}>{totalVolume > 0 ? `${totalVolume.toLocaleString('en-US')} kg` : 'Mixed'}</Text>
                  </View>
                </View>

                {exercises.length ? (
                  <View style={{ borderTopWidth: 1, borderTopColor: COLORS.border }}>
                    {exercises.map((exercise, exIndex) => {
                      const compact = formatCompactExerciseSummary(exercise);
                      return (
                        <Pressable
                          key={`${session.id}-${exIndex}`}
                          accessibilityLabel={`View guide for ${exercise.name}`}
                          onPress={() => setActiveGuide(getExerciseGuide(exercise.name, exercise.kind))}
                          style={{
                            minHeight: 50,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 10,
                            borderBottomWidth: exIndex === exercises.length - 1 ? 0 : 1,
                            borderBottomColor: COLORS.border,
                            paddingVertical: 8,
                          }}
                        >
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text numberOfLines={1} style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 14 }}>{exercise.name}</Text>
                            <Text numberOfLines={1} style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 2 }}>{compact}</Text>
                          </View>
                          <PrototypeIcon name="forward" size={14} color={COLORS.muted} />
                        </Pressable>
                      );
                    })}
                  </View>
                ) : display(session.detail) ? (
                  <Text style={{ color: COLORS.muted, marginTop: 4 }}>{display(session.detail)}</Text>
                ) : null}

                {session.notes ? <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 13, lineHeight: 19, marginTop: 10, fontStyle: 'italic' }}>“{session.notes}”</Text> : null}
                <Button label="Edit workout" secondary onPress={() => beginEditWorkout(session)} style={{ marginTop: 12 }} />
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
              <Pressable accessibilityLabel={editingTargets ? 'Close nutrition targets' : 'Set personal nutrition targets'} hitSlop={2} onPress={() => {
                setTargetDraft(Object.fromEntries(NUTRITION_FIELDS.map(({ key }) => [key, targets[key] === undefined ? '' : String(targets[key])])) as Partial<Record<NutritionKey, string>>);
                setEditingTargets(value => !value);
                setError(null);
              }} style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2 }}>
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>{editingTargets ? 'Close targets' : 'Set targets'}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44, marginBottom: 8 }}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 14 }}>Hide nutrition numbers</Text>
              <Switch
                accessibilityLabel="Hide nutrition numbers"
                value={hideNutritionNumbers}
                onValueChange={() => void toggleHideNutritionNumbers()}
                trackColor={{ false: COLORS.border, true: COLORS.accent }}
                thumbColor={hideNutritionNumbers ? COLORS.cream : COLORS.disabledText}
              />
            </View>
            {foodEntries.length ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {NUTRITION_FIELDS.slice(0, 4).map(({ key, label, unit }) => {
                    const target = targets[key];
                    const progress = target && target > 0 ? Math.min(100, Math.round(totals[key] / target * 100)) : null;
                    return (
                      <View key={key} style={{ width: '48%', flexGrow: 1, backgroundColor: COLORS.surface2, borderRadius: 16, padding: 12 }}>
                        <Text style={fieldLabelStyle}>{label}</Text>
                        <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 18, marginTop: 5, fontVariant: ['tabular-nums'] }}>{hideNutritionNumbers ? 'Hidden' : <>{(Math.round(totals[key] * 10) / 10).toLocaleString('en-US')}<Text style={{ color: COLORS.muted, fontSize: 12 }}> {unit}</Text></>}</Text>
                        {!hideNutritionNumbers && target !== undefined && target > 0 ? <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 3 }}>of {target.toLocaleString('en-US')} {unit} · {progress}%</Text> : null}
                        {!hideNutritionNumbers && progress !== null ? <View accessibilityRole="progressbar" accessibilityLabel={`${label} progress`} accessibilityValue={{ min: 0, max: target ?? 0, now: Math.min(totals[key], target ?? 0) }}><MotionProgress progress={progress / 100} style={{ marginTop: 8 }} /></View> : null}
                      </View>
                    );
                  })}
                </View>
                <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 10 }}>{hideNutritionNumbers ? 'Additional nutrition values hidden' : `Fiber ${(Math.round(totals.fiber * 10) / 10).toLocaleString('en-US')} g · Sodium ${(Math.round(totals.sodium * 10) / 10).toLocaleString('en-US')} mg`}</Text>
              </>
            ) : <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 21 }}>Your totals will take shape as you add meals.</Text>}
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

          <View style={cardStyle}>
            <Text style={{ ...labelStyle, marginBottom: 10 }}>WATER & SLEEP · OPTIONAL</Text>
            <Text style={{ color: COLORS.text, marginBottom: 10, fontVariant: ['tabular-nums'] }}>Water: {waterTotal.toLocaleString('en-US')} ml · Sleep: {sleepTotal} h</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              {[250, 500].map(preset => (
                <Pressable
                  key={preset}
                  accessibilityLabel={`Quick add ${preset} ml water`}
                  hitSlop={2}
                  onPress={() => void submitWellness('water', preset)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 14,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: COLORS.surface2,
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>+{preset} ml</Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ ...fieldLabelStyle, marginBottom: 6 }}>Sleep (sets today’s total)</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              {[6, 7, 8].map(hours => (
                <Pressable
                  key={`sleep-${hours}`}
                  accessibilityLabel={`Set sleep to ${hours} hours`}
                  hitSlop={2}
                  onPress={() => void submitWellness('sleep', hours)}
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 14,
                    borderRadius: 22,
                    borderWidth: 1,
                    borderColor: COLORS.border,
                    backgroundColor: COLORS.surface2,
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>{hours} h</Text>
                </Pressable>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Field label="Water (ml)" value={waterDraft} onChange={setWaterDraft} keyboardType="decimal-pad" placeholder="e.g. 250" />
                <Button label="Add water" disabled={!waterValid} onPress={() => void submitWellness('water')} />
              </View>
              <View style={{ flex: 1 }}>
                <Field label="Sleep (hours)" value={sleepDraft} onChange={setSleepDraft} keyboardType="decimal-pad" placeholder="e.g. 7.5" />
                <Button label="Set sleep" disabled={!sleepValid} onPress={() => void submitWellness('sleep')} />
              </View>
            </View>
          </View>

          <Button label="Add food" onPress={() => {
            setFoodDraft(emptyFood());
            foodFormY.current = null;
            pendingScrollToFood.current = true;
            setAddingFood(true);
            setError(null);
          }} style={{ marginBottom: 12 }} />
          {addingFood ? (
            <View
              style={cardStyle}
              onLayout={event => {
                foodFormY.current = event.nativeEvent.layout.y;
                if (pendingScrollToFood.current) {
                  pendingScrollToFood.current = false;
                  scrollRef.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - 12), animated: true });
                }
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <Text style={labelStyle}>ADD FOOD</Text>
                <Pressable accessibilityLabel="Close log food form" onPress={() => setAddingFood(false)} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface2 }}>
                  <PrototypeIcon name="close" size={14} color={COLORS.muted} />
                </Pressable>
              </View>
              <Field
                label="Food name or search"
                value={foodDraft.name}
                onChange={value => {
                  setFoodField('name', value);
                  setFoodSearch(value);
                }}
              />
              <Button
                label={onlineLookupBusy ? 'Searching Open Food Facts…' : 'Lookup nutrition online'}
                secondary
                disabled={onlineLookupBusy || foodDraft.name.trim().length < 2}
                onPress={() => void runOnlineFoodLookup()}
                style={{ marginBottom: 10, minHeight: 44 }}
              />
              {onlineLookupBusy ? (
                <View style={{ gap: 6, marginBottom: 12 }}>
                  <Skeleton height={48} borderRadius={12} />
                  <Skeleton height={48} borderRadius={12} />
                </View>
              ) : null}
              {onlineLookupError ? (
                <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginBottom: 10 }}>
                  {onlineLookupError}
                </Text>
              ) : null}
              {onlineFoods.length > 0 ? (
                <View style={{ backgroundColor: COLORS.surface2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 8, marginBottom: 12 }}>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, marginBottom: 6, paddingHorizontal: 4 }}>
                    PER 100 G · OPEN FOOD FACTS (ODBL)
                  </Text>
                  {onlineFoods.map(match => (
                    <Pressable
                      key={match.id}
                      accessibilityLabel={`Use ${match.title}, ${match.calories} kcal per 100 grams`}
                      onPress={() => applyOnlineFood(match)}
                      style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: 6, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 13 }}>
                          {match.title}{match.brand ? ` · ${match.brand}` : ''}
                        </Text>
                        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 2 }}>
                          {match.calories} kcal · P {match.protein}g · C {match.carbs}g · F {match.fat}g
                        </Text>
                      </View>
                      <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Use</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {searchableFoods.length > 0 ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }} contentContainerStyle={{ gap: 6 }}>
                  {searchableFoods.map((suggestion, index) => (
                    <Pressable
                      key={`${suggestion.title}-${suggestion.serving}-${suggestion.source}-${index}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${suggestion.title}${suggestion.source === 'recent' ? ', recent' : suggestion.source === 'saved' ? ', saved meal' : ''}`}
                      onPress={() => selectFoodSuggestion(suggestion)}
                      style={{
                        minHeight: 44,
                        paddingHorizontal: 14,
                        borderRadius: 22,
                        borderWidth: 1,
                        borderColor: suggestion.source === 'curated' ? COLORS.border : COLORS.creamMuted,
                        backgroundColor: COLORS.surface2,
                        justifyContent: 'center',
                      }}
                    >
                      <Text style={{ color: COLORS.text, fontSize: 13 }}>{suggestion.title}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
              <Text style={fieldLabelStyle}>Meal</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 8 }}>
                {MEALS.map(meal => <Pressable key={meal} accessibilityLabel={meal} accessibilityState={{ selected: foodDraft.meal === meal }} hitSlop={2} onPress={() => setFoodField('meal', meal)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: foodDraft.meal === meal ? COLORS.cream : COLORS.border, backgroundColor: foodDraft.meal === meal ? COLORS.cream : COLORS.surface }}><Text style={{ color: foodDraft.meal === meal ? COLORS.ink : COLORS.text, fontFamily: foodDraft.meal === meal ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 13 }}>{meal}</Text></Pressable>)}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {NUTRITION_FIELDS.slice(0, 4).map(({ key, label, unit }) => (
                  <View key={key} style={{ width: '48%', flexGrow: 1 }}>
                    <Field label={`${label} (${unit})`} value={foodDraft[key]} onChange={value => setFoodField(key, value)} keyboardType="decimal-pad" />
                  </View>
                ))}
              </View>
              <Field label="Serving size (optional)" value={foodDraft.serving} onChange={value => setFoodField('serving', value)} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {NUTRITION_FIELDS.slice(4).map(({ key, label, unit }) => (
                  <View key={key} style={{ width: '48%', flexGrow: 1 }}>
                    <Field label={`${label} (${unit}) · optional`} value={foodDraft[key]} onChange={value => setFoodField(key, value)} keyboardType="decimal-pad" />
                  </View>
                ))}
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button label="Cancel" secondary onPress={() => setAddingFood(false)} /></View>
                <View style={{ flex: 1 }}><Button label={saving ? 'Saving…' : 'Save food'} disabled={saving || !foodDraft.name.trim()} onPress={() => void submitFood()} /></View>
              </View>
            </View>
          ) : null}

          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>MEALS · {formatBodyDate(date)}</Text>
          {foodEntries.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No meals recorded for this date yet.</Text></View> : foodEntries.map((entry, index) => (
            <MotionItem key={entry.id} index={index} style={[cardStyle, { flexDirection: 'row', gap: 8 }]}>
              <View style={{ flex: 1 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Meal details for ${entry.title}`} onPress={() => setSelectedMealId(selectedMealId === entry.id ? null : entry.id)}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{entry.title}</Text></Pressable>
                <Text style={{ color: COLORS.muted, marginTop: 4 }}>
                  {entry.meal || 'Meal'}{entry.serving ? (/^\d+(\.\d+)?$/.test(entry.serving.trim()) ? ` · Serving: ${entry.serving.trim()}` : ` · ${entry.serving}`) : ''}
                </Text>
                {!hideNutritionNumbers ? <Text style={{ color: COLORS.text, marginTop: 6, lineHeight: 20 }}>{numeric(entry.calories)} kcal · P {numeric(entry.protein)} g · C {numeric(entry.carbs)} g · F {numeric(entry.fat)} g</Text> : null}
                {selectedMealId === entry.id && !hideNutritionNumbers ? <Text style={{ color: COLORS.muted, fontSize: 12 }}>Fiber {numeric(entry.fiber)} g · Sodium {numeric(entry.sodium)} mg · Serving {entry.serving || 'not specified'}</Text> : null}
                {selectedMealId === entry.id ? <Button label="Save this meal" secondary onPress={() => void saveAsMeal(entry)} style={{ marginTop: 8, minHeight: 44 }} /> : null}
              </View>
              <Pressable
                accessibilityLabel={`Remove ${entry.title}`}
                hitSlop={4}
                onPress={() => void deleteFood(entry.id)}
                style={{ alignSelf: 'flex-start', minHeight: 36, paddingHorizontal: 8, justifyContent: 'center' }}
              >
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Remove</Text>
              </Pressable>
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
                  <Button label="Add" secondary onPress={() => void repeatFood(entry)} style={{ minHeight: 44, paddingHorizontal: 16 }} />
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
                  <Button label="Add" secondary onPress={() => void repeatSavedMeal(meal)} style={{ minHeight: 44, paddingHorizontal: 16 }} />
                </MotionItem>
              ))}
            </>
          ) : null}
        </>
      ) : null}

      {tab === 'Records' ? (
        <>
          {bestLifts.length === 0 && !autoRecords.bestCardioDistance && !autoRecords.bestCardioDuration && !autoRecords.bestBodyweightReps && !autoRecords.bestBodyweightHold && !autoRecords.bestProtein && !autoRecords.bestWater && !autoRecords.bestSleep && sessions.filter(session => session.isBenchmarkAttempt).length === 0 && manualRecords.length === 0 ? (
            <View style={cardStyle}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', marginBottom: 6 }}>No personal records yet.</Text>
              <Text style={{ color: COLORS.muted, lineHeight: 20 }}>Log workouts in Train and nutrition in Fuel. Your personal bests calculate automatically.</Text>
            </View>
          ) : (
            <>
              <View style={cardStyle}>
                <Text style={{ ...labelStyle, marginBottom: 4 }}>BEST RECORDED LIFTS</Text>
                <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginBottom: 10 }}>Auto-calculated from Train · weight entered per set</Text>
                {bestLifts.length === 0 ? <Text style={{ color: COLORS.muted }}>Record a strength workout with weights to build lift records.</Text> : bestLifts.map(record => (
                  <Pressable
                    key={record.name}
                    accessibilityLabel={`View history for ${record.name}, best ${record.weight} kg`}
                    onPress={() => setSelectedLiftHistory(record.name)}
                    style={{ minHeight: 52, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{record.name}</Text>
                      <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 3 }}>{formatBodyDate(record.date)} · {recordRepSummary(record.exercise, record.weight)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontVariant: ['tabular-nums'] }}>{record.weight} kg</Text>
                      <PrototypeIcon name="forward" size={14} color={COLORS.muted} />
                    </View>
                  </Pressable>
                ))}
              </View>
              {autoRecords.bestCardioDistance || autoRecords.bestCardioDuration || autoRecords.bestBodyweightReps || autoRecords.bestBodyweightHold ? (
                <View style={cardStyle}>
                  <Text style={{ ...labelStyle, marginBottom: 10 }}>CARDIO & BODYWEIGHT BESTS</Text>
                  {autoRecords.bestCardioDistance ? (
                    <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{autoRecords.bestCardioDistance.name}</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{formatBodyDate(autoRecords.bestCardioDistance.date)} · Longest distance</Text></View>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{autoRecords.bestCardioDistance.value} km</Text>
                    </View>
                  ) : null}
                  {autoRecords.bestCardioDuration ? (
                    <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{autoRecords.bestCardioDuration.name}</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{formatBodyDate(autoRecords.bestCardioDuration.date)} · Longest session</Text></View>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{autoRecords.bestCardioDuration.value} min</Text>
                    </View>
                  ) : null}
                  {autoRecords.bestBodyweightReps ? (
                    <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{autoRecords.bestBodyweightReps.name}</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{formatBodyDate(autoRecords.bestBodyweightReps.date)} · Max reps</Text></View>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{autoRecords.bestBodyweightReps.value} reps</Text>
                    </View>
                  ) : null}
                  {autoRecords.bestBodyweightHold ? (
                    <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{autoRecords.bestBodyweightHold.name}</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{formatBodyDate(autoRecords.bestBodyweightHold.date)} · Longest hold</Text></View>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{autoRecords.bestBodyweightHold.value} sec</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {autoRecords.bestProtein || autoRecords.bestWater || autoRecords.bestSleep ? (
                <View style={cardStyle}>
                  <Text style={{ ...labelStyle, marginBottom: 10 }}>FUEL & RECOVERY HIGHS</Text>
                  {autoRecords.bestProtein ? (
                    <View style={{ minHeight: 46, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>Highest protein day</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{formatBodyDate(autoRecords.bestProtein.date)}</Text></View>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{autoRecords.bestProtein.value} g</Text>
                    </View>
                  ) : null}
                  {autoRecords.bestWater ? (
                    <View style={{ minHeight: 46, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>Highest water day</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{formatBodyDate(autoRecords.bestWater.date)}</Text></View>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontVariant: ['tabular-nums'] }}>{autoRecords.bestWater.value.toLocaleString('en-US')} ml</Text>
                    </View>
                  ) : null}
                  {autoRecords.bestSleep ? (
                    <View style={{ minHeight: 46, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>Longest sleep</Text><Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 2 }}>{formatBodyDate(autoRecords.bestSleep.date)}</Text></View>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium' }}>{autoRecords.bestSleep.value} h</Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
              {sessions.filter(session => session.isBenchmarkAttempt).length > 0 ? (
                <>
                  <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>PR ATTEMPTS</Text>
                  {sessions.filter(session => session.isBenchmarkAttempt).map(session => (
                    <View key={session.id} style={cardStyle}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{session.title || 'Workout'}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{formatBodyDate(session.date)} · {Array.isArray(session.exercises) ? session.exercises.map(formatExerciseSummary).join(' · ') : ''}</Text></View>
                  ))}
                </>
              ) : null}
              {manualRecords.length > 0 ? (
                <>
                  <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>SAVED RECORDS</Text>
                  {manualRecords.map(record => (
                    <View key={record.id} style={cardStyle}><Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{display(record.title)}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{formatBodyDate(display(record.date))} · {display(record.detail)}</Text></View>
                  ))}
                </>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </Screen>
    {hasActiveWorkout ? (
      <>
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: insets.bottom + 156 }}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="timerBarFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={COLORS.bg} stopOpacity="0" />
                <Stop offset="0.35" stopColor={COLORS.bg} stopOpacity="0.92" />
                <Stop offset="1" stopColor={COLORS.bg} stopOpacity="1" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#timerBarFade)" />
          </Svg>
        </View>
        <View
          style={{
            position: 'absolute',
            left: 12,
            right: 12,
            bottom: insets.bottom + 88,
            borderRadius: 18,
            backgroundColor: COLORS.surface2,
            borderWidth: 1,
            borderColor: restSecondsLeft > 0 ? COLORS.accent : COLORS.border,
            paddingHorizontal: 14,
            paddingVertical: 10,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            shadowColor: COLORS.shadow,
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: 0.45,
            shadowRadius: 12,
            elevation: 12,
          }}
        >
        <Pressable
          accessibilityLabel={tab === 'Train' ? 'Active workout timer' : 'Resume active workout'}
          disabled={tab === 'Train'}
          haptic={tab !== 'Train'}
          onPress={() => setBodySection('Train')}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minWidth: 0 }}
        >
          {restSecondsLeft > 0 ? (
            <RestTimerRing progress={Math.min(1, restSecondsLeft / 90)} size={28} />
          ) : null}
          <View>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>
              {restSecondsLeft > 0 ? (restPausedSeconds !== null ? 'Rest paused' : 'Resting') : (tab === 'Train' ? 'Workout' : 'Resume workout')}
            </Text>
            <Text style={{ color: restSecondsLeft > 0 ? COLORS.accent : COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 18, fontVariant: ['tabular-nums'] }}>
              {restSecondsLeft > 0
                ? formatClock(restSecondsLeft)
                : formatClock(Math.max(0, Math.floor((clockNow - (activeSince ?? clockNow)) / 1000)))}
            </Text>
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 }}>
          {restSecondsLeft > 0 ? (
            <>
              <Pressable
                accessibilityLabel={restPausedSeconds !== null ? 'Resume rest timer' : 'Pause rest timer'}
                onPress={() => {
                  if (restPausedSeconds !== null) {
                    setRestUntil(Date.now() + restPausedSeconds * 1000);
                    setRestPausedSeconds(null);
                  } else {
                    setRestPausedSeconds(restSecondsLeft);
                    setRestUntil(null);
                  }
                }}
                hitSlop={2}
                style={{ minHeight: 42, paddingHorizontal: 10, borderRadius: 21, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
              >
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>
                  {restPausedSeconds !== null ? 'Resume' : 'Pause'}
                </Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Add 30 seconds to rest timer"
                onPress={() => {
                  if (restPausedSeconds !== null) {
                    setRestPausedSeconds(current => (current ?? 0) + 30);
                  } else {
                    setRestUntil(current => Math.max(current ?? Date.now(), Date.now()) + 30000);
                  }
                }}
                hitSlop={2}
                style={{ minHeight: 42, paddingHorizontal: 10, borderRadius: 21, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
              >
                <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>+30s</Text>
              </Pressable>
              <Pressable
                accessibilityLabel="Skip rest timer"
                onPress={() => { setRestUntil(null); setRestPausedSeconds(null); }}
                hitSlop={2}
                style={{ minHeight: 42, paddingHorizontal: 12, borderRadius: 21, backgroundColor: COLORS.accent, justifyContent: 'center' }}
              >
                <Text style={{ color: COLORS.onAccent, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>Skip</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              accessibilityLabel="Start 90 second rest"
              onPress={() => { setRestPausedSeconds(null); setRestUntil(Date.now() + 90000); }}
              hitSlop={2}
              style={{ minHeight: 42, paddingHorizontal: 14, borderRadius: 21, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center' }}
            >
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>90s rest</Text>
            </Pressable>
          )}
        </View>
      </View>
      </>
    ) : null}
    <Modal visible={discardDialogOpen} transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent onRequestClose={() => setDiscardDialogOpen(false)}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(DURATION.state)}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}
        />
        <Pressable accessibilityLabel="Keep editing workout" haptic={false} onPress={() => setDiscardDialogOpen(false)} style={{ flex: 1 }}>
          <View />
        </Pressable>
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(DURATION.enter).easing(MOTION_EASING)}
          accessibilityViewIsModal
          style={{
            backgroundColor: COLORS.surface,
            borderTopLeftRadius: RADII.sheet,
            borderTopRightRadius: RADII.sheet,
            borderWidth: 1,
            borderColor: COLORS.border,
            paddingHorizontal: SPACE.lg,
            paddingTop: SPACE.lg,
            paddingBottom: Math.max(insets.bottom, SPACE.lg),
          }}
        >
          <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text }}>Discard workout?</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 20 }}>
            Your active timer and any logged sets will be discarded.
          </Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <Button label="Keep going" secondary onPress={() => setDiscardDialogOpen(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button
                label="Discard"
                onPress={() => {
                  setDiscardDialogOpen(false);
                  discardWorkoutState();
                }}
                style={{ backgroundColor: COLORS.danger }}
                textStyle={{ color: COLORS.onAccent }}
              />
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
    <ExerciseInfoModal guide={activeGuide} onClose={() => setActiveGuide(null)} />
    <Modal visible={selectedLiftHistory !== null} transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent onRequestClose={() => setSelectedLiftHistory(null)}>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn.duration(DURATION.state)}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: COLORS.overlay }}
        />
        <Pressable accessibilityLabel="Close lift history" haptic={false} onPress={() => setSelectedLiftHistory(null)} style={{ flex: 1 }}>
          <View />
        </Pressable>
        <Animated.View
          entering={reduceMotion ? undefined : FadeInDown.duration(DURATION.enter).easing(MOTION_EASING)}
          accessibilityViewIsModal
          style={{
            backgroundColor: COLORS.surface,
            borderTopLeftRadius: RADII.sheet,
            borderTopRightRadius: RADII.sheet,
            borderWidth: 1,
            borderColor: COLORS.border,
            paddingHorizontal: SPACE.lg,
            paddingTop: SPACE.md,
            paddingBottom: Math.max(insets.bottom, SPACE.lg),
            maxHeight: '78%',
          }}
        >
          <View style={{ alignItems: 'center', marginBottom: 12 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: COLORS.border }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={labelStyle}>LIFT HISTORY</Text>
              <Text style={{ ...TYPOGRAPHY.title, color: COLORS.text, marginTop: 4 }}>{selectedLiftHistory ?? ''}</Text>
            </View>
            <Pressable accessibilityLabel="Close lift history" onPress={() => setSelectedLiftHistory(null)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <PrototypeIcon name="close" size={16} color={COLORS.muted} />
            </Pressable>
          </View>
          <ScrollView showsVerticalScrollIndicator={false}>
            {selectedLiftHistory ? sessions
              .filter(session => session.exercises.some(ex => normalizeExerciseEntry(ex).name.trim().toLowerCase() === selectedLiftHistory.trim().toLowerCase()))
              .slice(0, 12)
              .map(session => {
                const match = session.exercises.map(ex => normalizeExerciseEntry(ex)).find(ex => ex.name.trim().toLowerCase() === selectedLiftHistory.trim().toLowerCase());
                if (!match) return null;
                const sets = (match.setRows ?? []).filter(set => set.weight > 0 || set.reps > 0);
                const topSet = sets.reduce<{ weight: number; reps: number; e1rm: number }>((best, set) => {
                  const e1rm = set.reps > 1 ? set.weight * (1 + set.reps / 30) : set.weight;
                  return e1rm > best.e1rm ? { weight: set.weight, reps: set.reps, e1rm } : best;
                }, { weight: match.weight, reps: match.reps, e1rm: match.reps > 1 ? match.weight * (1 + match.reps / 30) : match.weight });
                return (
                  <View key={session.id} style={{ borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 12 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{formatBodyDate(session.date)}</Text>
                      {topSet.weight > 0 ? (
                        <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12, fontVariant: ['tabular-nums'] }}>
                          Est. 1RM {Math.round(topSet.e1rm)} kg
                        </Text>
                      ) : null}
                    </View>
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 4 }}>
                      {sets.length > 0
                        ? sets.map(set => `${set.weight > 0 ? `${set.weight} kg` : 'BW'} × ${set.reps || 0}`).join('  ·  ')
                        : formatCompactExerciseSummary(match)}
                    </Text>
                  </View>
                );
              }) : null}
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginTop: 8 }}>
              Est. 1RM uses the Epley formula: weight × (1 + reps / 30).
            </Text>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
    {notice ? <Toast toastKey={notice} message={notice} onDismiss={() => setNotice(null)} /> : null}
    </View>
  );
}
