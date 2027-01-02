import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, type LayoutChangeEvent } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDateStr, subtractDays } from '../../core/dateHelpers';
import { subscribeToActivityChanges } from '../../core/dataEvents';
import { DocumentRecord } from '../../db/repositories';
import { type DatabaseContext, getDatabaseContext, runInDatabaseContext } from '../../db/sqlite';
import { FoodEntry, MealName, NutritionKey, NutritionValues, NUTRITION_FIELDS, WorkoutEntry, WorkoutPlan, SavedMeal, MealBundle, SavedWorkoutTemplate, ExerciseKind, FoodSuggestion, getExerciseLibrary, getFoodSuggestions, formatBodyDate, getWeekday, inferExerciseKind, loadBodyTrackingSettings, loadSavedWorkouts, normalizeExerciseEntry, readVitalityHistory, removeFoodEntry, saveBodyWellnessEntry, saveFoodEntry, saveHideNutritionNumbers, saveMealTemplate, saveNutritionTargets, saveWorkoutEntry, saveWorkoutPlan, saveWorkoutTemplate, updateWorkoutEntry } from '../../db/bodyTracking';
import { ScreenScrollRef } from '../Screen';
import { BodySection } from '../bodySection';
import { clearActiveWorkoutSnapshot, hydrateActiveWorkoutSnapshot, replaceActiveWorkoutData, setActiveWorkoutSnapshot, startActiveWorkout, useActiveWorkout } from '../activeWorkoutStore';
import { summarizePlanDayItems } from '../WeeklyPlanEditor';
import { ExerciseGuide } from '../../data/exerciseLibrary';
import { OnlineFoodMatch, searchOpenFoodFacts } from '../../core/foodLookup';
import { recordNetworkOp } from '../../core/flightRecorder';
import { successHaptic } from '../../native/haptics';
import { DAYS, ExerciseDraft, FoodDraft, MEALS, SetDraft, WorkoutDraft, blankExercise, display, emptyFood, maxWeightRecords, numeric } from './shared';

export function useVitality(tab: BodySection, context: DatabaseContext) {
  const [date, setDate] = useState(localDateStr());
  const [sessions, setSessions] = useState<WorkoutEntry[]>([]);
  const [logs, setLogs] = useState<DocumentRecord[]>([]);
  const [targets, setTargets] = useState<NutritionValues>({});
  const [hideNutritionNumbers, setHideNutritionNumbers] = useState(false);
  const [savedMeals, setSavedMeals] = useState<SavedMeal[]>([]);
  const [mealBundles, setMealBundles] = useState<MealBundle[]>([]);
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
    }, context);
  }, [context, date, editingWorkoutId]);
  const [exercisePicker, setExercisePicker] = useState<number | null>(null);
  const [exerciseSearch, setExerciseSearch] = useState('');
  const [foodSearch, setFoodSearch] = useState('');
  const [onlineFoods, setOnlineFoods] = useState<OnlineFoodMatch[]>([]);
  const [onlineLookupBusy, setOnlineLookupBusy] = useState(false);
  const [onlineLookupError, setOnlineLookupError] = useState<string | null>(null);
  const onlineRequest = useRef<AbortController | null>(null);
  const clearOnlineLookup = useCallback(() => {
    onlineRequest.current?.abort();
    onlineRequest.current = null;
    setOnlineLookupBusy(false);
    setOnlineLookupError(null);
    setOnlineFoods([]);
  }, []);
  const [selectedMealId, setSelectedMealId] = useState<string | null>(null);
  const [waterDraft, setWaterDraft] = useState('');
  const [sleepDraft, setSleepDraft] = useState('');
  const activeSince = editingWorkoutId ? null : activeWorkout.activeSince;
  const [clockNow, setClockNow] = useState(() => Date.now());
  const restUntil = editingWorkoutId ? null : activeWorkout.restUntil;
  const setRestUntil = useCallback((updater: number | null | ((prev: number | null) => number | null)) => {
    setClockNow(Date.now());
    setActiveWorkoutSnapshot(prev => ({
      ...prev,
      restUntil: typeof updater === 'function' ? updater(prev.restUntil) : updater,
    }), context);
  }, [context]);
  const restPausedSeconds = editingWorkoutId ? null : activeWorkout.restPausedSeconds;
  const setRestPausedSeconds = useCallback((updater: number | null | ((prev: number | null) => number | null)) => {
    setActiveWorkoutSnapshot(prev => ({
      ...prev,
      restPausedSeconds: typeof updater === 'function' ? updater(prev.restPausedSeconds) : updater,
    }), context);
  }, [context]);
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
  const pendingScrollToFood = useRef(false);
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();

  const scrollToWorkoutForm = useCallback(() => {
    if (workoutFormY.current !== null) {
      pendingScrollToWorkout.current = false;
      scrollRef.current?.scrollTo({ y: Math.max(0, workoutFormY.current - 12), animated: true });
    } else {
      pendingScrollToWorkout.current = true;
    }
  }, []);

  function onWorkoutFormLayout(event: LayoutChangeEvent) {
    workoutFormY.current = event.nativeEvent.layout.y;
    if (pendingScrollToWorkout.current) scrollToWorkoutForm();
  }

  function openFoodForm() {
    clearOnlineLookup();
    setFoodDraft(emptyFood());
    pendingScrollToFood.current = true;
    setAddingFood(true);
    setError(null);
  }

  function onFoodFormLayout(event: LayoutChangeEvent) {
    if (!pendingScrollToFood.current) return;
    pendingScrollToFood.current = false;
    scrollRef.current?.scrollTo({ y: Math.max(0, event.nativeEvent.layout.y - 12), animated: true });
  }

  const loadRevision = useRef(0);
  const load = useCallback(async () => {
    if (context !== getDatabaseContext()) return;
    const revision = ++loadRevision.current;
    setError(null);
    try {
      const [history, settings, routines] = await Promise.all([
        readVitalityHistory(date, tab),
        loadBodyTrackingSettings(),
        loadSavedWorkouts(),
      ]);
      if (revision !== loadRevision.current || context !== getDatabaseContext()) return;
      setSessions(history.sessions
        .filter((record): record is WorkoutEntry => typeof record.date === 'string')
        .map(record => ({ ...record, title: display(record.title) || 'Workout', exercises: Array.isArray(record.exercises) ? record.exercises : [] }))
        .sort((first, second) => second.date.localeCompare(first.date)));
      setLogs(history.logs);
      setTargets(settings.targets);
      setPlan(settings.plan);
      setHideNutritionNumbers(settings.hideNutritionNumbers);
      setSavedMeals(settings.savedMeals);
      setMealBundles(settings.mealBundles);
      setSavedWorkouts(routines);
      setSelectedDay(getWeekday(date));
    } catch (loadError) {
      if (revision === loadRevision.current) setError(loadError instanceof Error ? loadError.message : 'Could not load Body tracking.');
    } finally {
      if (revision === loadRevision.current) setLoading(false);
    }
  }, [context, date, tab]);

  useEffect(() => {
    void hydrateActiveWorkoutSnapshot(context);
  }, [context]);

  useEffect(() => {
    if (!activeWorkout.activeSince && !activeWorkout.restUntil) return;
    const refreshClock = () => setClockNow(Date.now());
    refreshClock();
    const timer = setInterval(refreshClock, 1000);
    return () => clearInterval(timer);
  }, [activeWorkout.activeSince, activeWorkout.restUntil]);

  useFocusEffect(useCallback(() => {
    void load();
    const unsubscribe = subscribeToActivityChanges(() => { void load(); });
    return () => {
      loadRevision.current++;
      unsubscribe();
    };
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
      && NUTRITION_FIELDS.some(({ key }) => typeof entry[key] === 'number' && Number.isFinite(entry[key])),
    )
      .sort((a, b) => display(b.createdAt).localeCompare(display(a.createdAt)))
      .filter((entry, index, entries) => entries.findIndex(candidate =>
        `${candidate.title.trim().toLocaleLowerCase()}|${candidate.serving.trim().toLocaleLowerCase()}`
        === `${entry.title.trim().toLocaleLowerCase()}|${entry.serving.trim().toLocaleLowerCase()}`,
      ) === index)
      .slice(0, 8);
    return getFoodSuggestions(foodSearch, recent, savedMeals);
  }, [foodSearch, logs, savedMeals]);
  function wellnessTotal(type: 'sleep' | 'water'): number | null {
    const amounts = logs.flatMap(entry => entry.date === date && entry.type === type
      && typeof entry.amount === 'number' && Number.isFinite(entry.amount) ? [entry.amount] : []);
    return amounts.length ? amounts.reduce((sum, amount) => sum + amount, 0) : null;
  }
  const waterTotal = wellnessTotal('water');
  const sleepTotal = wellnessTotal('sleep');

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
      clearActiveWorkoutSnapshot(context);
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

  useFocusEffect(useCallback(() => clearOnlineLookup, [clearOnlineLookup]));
  useEffect(() => clearOnlineLookup, [tab, addingFood, date, clearOnlineLookup]);

  function setFoodField<K extends keyof FoodDraft>(key: K, value: FoodDraft[K]) {
    if (key === 'name') clearOnlineLookup();
    setFoodDraft(current => ({ ...current, [key]: value }));
  }

  function selectFoodSuggestion(suggestion: FoodSuggestion) {
    clearOnlineLookup();
    setFoodDraft(current => ({
      ...current,
      name: suggestion.title,
      ...(suggestion.meal ? { meal: suggestion.meal } : {}),
      ...(suggestion.nutrition ? {
        serving: suggestion.serving,
        calories: String(suggestion.nutrition.calories ?? ''),
        protein: String(suggestion.nutrition.protein ?? ''),
        carbs: String(suggestion.nutrition.carbs ?? ''),
        fat: String(suggestion.nutrition.fat ?? ''),
        fiber: String(suggestion.nutrition.fiber ?? ''),
        sodium: String(suggestion.nutrition.sodium ?? ''),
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
    }, date, context);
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
      context,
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
    if (q.length < 2 || onlineRequest.current) return;
    const request = new AbortController();
    onlineRequest.current = request;
    setOnlineLookupBusy(true);
    setOnlineFoods([]);
    setOnlineLookupError(null);
    const started = Date.now();
    try {
      const matches = await searchOpenFoodFacts(q, request.signal);
      if (onlineRequest.current !== request) return;
      recordNetworkOp('open_food_facts', Date.now() - started, true, `${matches.length} hits`);
      setOnlineFoods(matches);
      if (matches.length === 0) setOnlineLookupError('No matching food found online. Enter values manually below.');
    } catch (error) {
      if (onlineRequest.current !== request) return;
      recordNetworkOp('open_food_facts', Date.now() - started, false, 'fetch_error');
      setOnlineFoods([]);
      setOnlineLookupError(error instanceof Error ? error.message : 'Food lookup is unavailable right now.');
    } finally {
      if (onlineRequest.current === request) {
        onlineRequest.current = null;
        setOnlineLookupBusy(false);
      }
    }
  }

  function applyOnlineFood(match: OnlineFoodMatch) {
    clearOnlineLookup();
    setFoodDraft(current => ({
      ...current,
      name: match.brand ? `${match.title} (${match.brand})` : match.title,
      serving: match.serving,
      calories: String(match.calories ?? ''),
      protein: String(match.protein ?? ''),
      carbs: String(match.carbs ?? ''),
      fat: String(match.fat ?? ''),
      fiber: String(match.fiber ?? ''),
      sodium: String(match.sodium ?? ''),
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
        calories: typeof entry.calories === 'number' ? entry.calories : undefined,
        protein: typeof entry.protein === 'number' ? entry.protein : undefined,
        carbs: typeof entry.carbs === 'number' ? entry.carbs : undefined,
        fat: typeof entry.fat === 'number' ? entry.fat : undefined,
        fiber: typeof entry.fiber === 'number' ? entry.fiber : undefined,
        sodium: typeof entry.sodium === 'number' ? entry.sodium : undefined,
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
      await runInDatabaseContext(context, () => saveWorkoutPlan(plan));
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
      const next = await runInDatabaseContext(context, () => saveWorkoutTemplate({
        title: workoutDraft.title,
        exercises: workoutDraft.exercises.map(ex => ex.name),
      }));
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
        await runInDatabaseContext(context, () => updateWorkoutEntry(editingWorkoutId, input));
        setEditWorkoutDraft(null);
        setEditingWorkoutId(null);
      } else {
        await replaceActiveWorkoutData(() => saveWorkoutEntry(input, { finishActiveDraft: true }), 'finish', context);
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

  return {
    chrome: {
      activeGuide, activeSince, clockNow, date, discardDialogOpen, discardWorkoutState, error,
      hasActiveWorkout, insets, load, loading, notice, reduceMotion, restPausedSeconds, restSecondsLeft,
      scrollRef, selectedLiftHistory, sessions, setActiveGuide, setDate, setDiscardDialogOpen, setNotice,
      setRestPausedSeconds, setRestUntil, setSelectedLiftHistory,
    },
    train: {
      addSet, beginEditWorkout, beginTemplate, beginWorkout, date, editingPlan, editingWorkoutId, error,
      exerciseOptions, exercisePicker, exerciseSearch, hasActiveWorkout, hasLoggedSessions, isPast,
      isToday, maxMinutes, onWorkoutFormLayout, peakDay, plan, plannedDay, recentExercises, removeSet,
      requestCancelWorkout, saveCurrentAsRoutine, savedWorkouts, saving, selectedDay,
      setActiveGuide, setDate, setEditingPlan, setError, setExerciseField, setExerciseKind,
      setExercisePicker, setExerciseSearch, setExerciseSet, setPlan, setRestPausedSeconds, setRestUntil,
      setSelectedDay, setWorkoutDraft, submitPlan, submitWorkout, todaySessions, weeklyMinutes,
      weeklySessionCount, weeklyTotalMinutes, workoutDraft,
    },
    fuel: {
      addingFood, applyOnlineFood, date, deleteFood, editingTargets, foodDraft, foodEntries,
      hideNutritionNumbers, logs, mealBundles, onlineFoods, onlineLookupBusy, onlineLookupError,
      cancelOnlineFoodLookup: clearOnlineLookup,
      onFoodFormLayout, openFoodForm, recentFoods, repeatFood, repeatSavedMeal, runOnlineFoodLookup, saveAsMeal,
      savedMeals, saving, searchableFoods, selectFoodSuggestion, selectedMealId, setAddingFood,
      setEditingTargets, setError, setFoodDraft, setFoodField, setFoodSearch, setMealBundles, setNotice,
      setSelectedMealId, setSleepDraft, setTargetDraft, setWaterDraft, sleepDraft, sleepTotal, sleepValid,
      submitFood, submitTargets, submitWellness, targetDraft, targets, toggleHideNutritionNumbers, totals,
      waterDraft, waterTotal, waterValid,
    },
    records: {
      autoRecords, bestLifts, manualRecords, sessions, setSelectedLiftHistory,
    },
  };
}

export type VitalityModel = ReturnType<typeof useVitality>;
