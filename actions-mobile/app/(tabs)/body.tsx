import { useCallback, useMemo, useState } from 'react';
import { KeyboardTypeOptions, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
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
  formatBodyDate,
  getWeekday,
  loadBodyTrackingSettings,
  removeFoodEntry,
  saveFoodEntry,
  saveNutritionTargets,
  saveWorkoutEntry,
  saveWorkoutPlan,
} from '../../src/db/bodyTracking';
import { gymSessionsRepository, logsRepository } from '../../src/db/launchRepositories';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { BodySection, useBodySection } from '../../src/ui/bodySection';
import { MotionItem } from '../../src/ui/MotionItem';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MEALS: MealName[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
const labelStyle = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, lineHeight: 12, letterSpacing: 1, textTransform: 'uppercase' as const };
const inputStyle = { minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 16, paddingVertical: 12, marginTop: 6, fontFamily: 'Geist_400Regular', fontSize: 14 };
const cardStyle = { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 12 };
const fieldLabelStyle = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, lineHeight: 12, letterSpacing: 0.6, textTransform: 'uppercase' as const };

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
type ExerciseDraft = { name: string; sets: string; reps: string; weight: string };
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
  return { name, sets: '3', reps: '10', weight: '' };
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
      if (!exercise || typeof exercise.name !== 'string' || typeof exercise.weight !== 'number') continue;
      const key = exercise.name.trim().toLowerCase();
      if (!key) continue;
      const previous = best.get(key);
      if (!previous || exercise.weight > previous.weight) {
        best.set(key, { name: exercise.name, weight: exercise.weight, date: session.date, sets: exercise.sets, reps: exercise.reps });
      }
    }
  }
  return [...best.values()].sort((first, second) => second.weight - first.weight);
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
  const [targetDraft, setTargetDraft] = useState<Partial<Record<NutritionKey, string>>>({});
  const [plan, setPlan] = useState<WorkoutPlan>({ days: DAYS.map((_, weekday) => ({ weekday, focus: '', exercises: [] })) });
  const [selectedDay, setSelectedDay] = useState(0);
  const [editingTargets, setEditingTargets] = useState(false);
  const [editingPlan, setEditingPlan] = useState(false);
  const [adding, setAdding] = useState(false);
  const [foodDraft, setFoodDraft] = useState<FoodDraft>(emptyFood);
  const [workoutDraft, setWorkoutDraft] = useState<WorkoutDraft | null>(null);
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
      setSelectedDay(getWeekday(date));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load Body tracking.');
    } finally {
      setLoading(false);
    }
  }, [date]);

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

  function setFoodField<K extends keyof FoodDraft>(key: K, value: FoodDraft[K]) {
    setFoodDraft(current => ({ ...current, [key]: value }));
  }

  function setExerciseField(index: number, field: keyof ExerciseDraft, value: string) {
    setWorkoutDraft(current => current ? ({
      ...current,
      exercises: current.exercises.map((exercise, exerciseIndex) =>
        exerciseIndex === index ? { ...exercise, [field]: value } : exercise),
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
    setError(null);
    setNotice(null);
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
      await saveWorkoutEntry({ ...workoutDraft, date });
      setWorkoutDraft(null);
      setAdding(false);
      await load();
      setNotice('Workout saved and added to your Body activity.');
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
      <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 39, fontFamily: 'InstrumentSerif_400Regular', marginTop: 10, marginBottom: 6 }}>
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
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{formatBodyDate(date)}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10, marginTop: 3 }}>{date}</Text>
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
            <Text style={{ color: COLORS.ink, fontFamily: 'Geist_700Bold', fontSize: 23, marginTop: 12 }}>{plannedDay?.focus || 'Make room to move.'}</Text>
            <Text style={{ color: COLORS.ink, fontFamily: 'Geist_400Regular', marginTop: 5 }}>
              {plannedDay?.exercises.length ? plannedDay.exercises.join(' · ') : `${todaySessions.length} workout${todaySessions.length === 1 ? '' : 's'} logged on this day.`}
            </Text>
            <Button label="Log a workout" onPress={beginWorkout} style={{ marginTop: 14, backgroundColor: COLORS.darkButton }} />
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
                    <Text style={{ color: selectedDay === index ? COLORS.ink : COLORS.text, fontFamily: 'Geist_700Bold', fontSize: 12 }}>{day.slice(0, 3)}</Text>
                    <Text style={{ color: selectedDay === index ? COLORS.ink : COLORS.muted, fontSize: 10 }}>{plan.days[index]?.focus ? 'Plan' : 'Rest'}</Text>
                  </Pressable>
                ))}
              </View>
              <Field label={`${DAYS[selectedDay]} focus (optional)`} value={plan.days[selectedDay]?.focus ?? ''} onChange={value => updatePlanDay('focus', value)} />
              <Field label="Exercises, one per line (optional)" value={(plan.days[selectedDay]?.exercises ?? []).join('\n')} onChange={value => updatePlanDay('exercises', value)} multiline />
              <Button label={saving ? 'Saving…' : 'Save weekly routine'} disabled={saving} onPress={() => void submitPlan()} />
              <Text style={{ marginTop: 14, marginBottom: 6, ...fieldLabelStyle }}>YOUR WEEK</Text>
              {DAYS.map((day, index) => (
                <View key={day} style={{ paddingVertical: 9, borderTopWidth: 1, borderTopColor: COLORS.border }}>
                  <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{day}</Text>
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
                    <Text style={{ position: 'absolute', bottom: -18, alignSelf: 'center', color: COLORS.muted, fontSize: 9 }}>{DAYS[(getWeekday(day.date))]?.slice(0, 1) ?? index}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {adding && workoutDraft ? (
            <View style={cardStyle}>
              <Text style={{ ...labelStyle, marginBottom: 10 }}>WORKOUT DETAILS</Text>
              <Field label="Workout name (optional)" value={workoutDraft.title} onChange={value => setWorkoutDraft(current => current ? { ...current, title: value } : current)} />
              <Field label="Duration in minutes (optional)" value={workoutDraft.durationMinutes} onChange={value => setWorkoutDraft(current => current ? { ...current, durationMinutes: value } : current)} keyboardType="decimal-pad" />
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold', marginVertical: 10 }}>Exercises</Text>
              {workoutDraft.exercises.map((exercise, index) => (
                <View key={index} style={{ borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12, marginBottom: 4 }}>
                  <Text style={{ ...fieldLabelStyle, marginBottom: 8 }}>EXERCISE {index + 1}</Text>
                  <Field label="Exercise name" value={exercise.name} onChange={value => setExerciseField(index, 'name', value)} />
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <Field label="Sets" value={exercise.sets} onChange={value => setExerciseField(index, 'sets', value)} keyboardType="number-pad" />
                    <Field label="Reps" value={exercise.reps} onChange={value => setExerciseField(index, 'reps', value)} keyboardType="number-pad" />
                    <Field label="Weight (kg, optional)" value={exercise.weight} onChange={value => setExerciseField(index, 'weight', value)} keyboardType="decimal-pad" />
                  </View>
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
                <View style={{ flex: 1 }}><Button label="Cancel" secondary onPress={() => { setWorkoutDraft(null); setAdding(false); }} /></View>
                <View style={{ flex: 1 }}><Button label={saving ? 'Saving…' : 'Save workout'} disabled={saving} onPress={() => void submitWorkout()} /></View>
              </View>
            </View>
          ) : null}

          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>WORKOUTS · {date}</Text>
          {todaySessions.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No workouts logged for this day yet.</Text></View> : todaySessions.map((session, index) => (
            <MotionItem key={session.id} index={index} style={cardStyle}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{session.title || 'Workout'}{session.isBenchmarkAttempt ? ' · Benchmark' : ''}</Text>
              <Text style={{ color: COLORS.muted, marginTop: 5 }}>{numeric(session.durationMinutes ?? session.minutes) ? `${numeric(session.durationMinutes ?? session.minutes)} min · ` : ''}{Array.isArray(session.exercises) ? session.exercises.map(exercise => `${exercise.name} ${exercise.sets}×${exercise.reps}${exercise.weight ? ` @ ${exercise.weight} kg` : ''}`).join(' · ') : display(session.detail)}</Text>
              {session.notes ? <Text style={{ color: COLORS.muted, marginTop: 6 }}>{session.notes}</Text> : null}
            </MotionItem>
          ))}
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
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold', fontSize: 12 }}>{editingTargets ? 'Close targets' : 'Set targets'}</Text>
              </Pressable>
            </View>
            <Text style={{ color: COLORS.muted, marginBottom: 12 }}>Targets are optional and self-chosen. This tracker does not prescribe nutrition goals.</Text>
            {foodEntries.length ? (
              <>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {NUTRITION_FIELDS.slice(0, 4).map(({ key, label, unit }) => {
                    const target = targets[key];
                    const progress = target && target > 0 ? Math.min(100, Math.round(totals[key] / target * 100)) : null;
                    return (
                      <View key={key} style={{ width: '48%', flexGrow: 1, backgroundColor: COLORS.surface2, borderRadius: 16, padding: 12 }}>
                        <Text style={fieldLabelStyle}>{label}</Text>
                        <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 18, marginTop: 5 }}>{Math.round(totals[key] * 10) / 10}<Text style={{ color: COLORS.muted, fontSize: 11 }}> {unit}</Text></Text>
                        {target !== undefined && target > 0 ? <Text style={{ color: COLORS.muted, fontSize: 11, marginTop: 3 }}>of {target} {unit} · {progress}%</Text> : null}
                        {progress !== null ? <View accessibilityRole="progressbar" accessibilityLabel={`${label} progress`} accessibilityValue={{ min: 0, max: target ?? 0, now: Math.min(totals[key], target ?? 0) }} style={{ height: 4, borderRadius: 3, backgroundColor: COLORS.border, marginTop: 8 }}><View style={{ width: `${progress}%`, height: 4, borderRadius: 3, backgroundColor: COLORS.text }} /></View> : null}
                      </View>
                    );
                  })}
                </View>
                <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 10 }}>Fiber {Math.round(totals.fiber * 10) / 10} g · Sodium {Math.round(totals.sodium * 10) / 10} mg</Text>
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
              <Text style={fieldLabelStyle}>Meal</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 }}>
                {MEALS.map(meal => <Pressable key={meal} accessibilityLabel={meal} accessibilityState={{ selected: foodDraft.meal === meal }} onPress={() => setFoodField('meal', meal)} style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 15, borderRadius: 18, borderWidth: 1, borderColor: foodDraft.meal === meal ? COLORS.cream : COLORS.border, backgroundColor: foodDraft.meal === meal ? COLORS.cream : COLORS.surface }}><Text style={{ color: foodDraft.meal === meal ? COLORS.ink : COLORS.text, fontFamily: foodDraft.meal === meal ? 'Geist_700Bold' : 'Geist_400Regular', fontSize: 13 }}>{meal}</Text></Pressable>)}
              </View>
              <Field label="Serving size (optional)" value={foodDraft.serving} onChange={value => setFoodField('serving', value)} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {NUTRITION_FIELDS.map(({ key, label, unit }) => (
                  <View key={key} style={{ width: '48%', flexGrow: 1 }}>
                    <Field label={`${label} (${unit})${['fiber', 'sodium'].includes(key) ? ' · optional' : ''}`} value={foodDraft[key]} onChange={value => setFoodField(key, value)} keyboardType="decimal-pad" />
                  </View>
                ))}
              </View>
              <Text style={{ color: COLORS.muted, fontSize: 12, marginBottom: 12 }}>Use package values or your own estimate. Nothing is sent to an external food service.</Text>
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
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{entry.title}</Text>
                <Text style={{ color: COLORS.muted, marginTop: 4 }}>{entry.meal || 'Meal'}{entry.serving ? ` · ${entry.serving}` : ''}</Text>
                <Text style={{ color: COLORS.text, marginTop: 6, lineHeight: 20 }}>{numeric(entry.calories)} kcal · P {numeric(entry.protein)} g · C {numeric(entry.carbs)} g · F {numeric(entry.fat)} g</Text>
                {numeric(entry.fiber) || numeric(entry.sodium) ? <Text style={{ color: COLORS.muted, fontSize: 12 }}>Fiber {numeric(entry.fiber)} g · Sodium {numeric(entry.sodium)} mg</Text> : null}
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
                    <Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{display(entry.title)}</Text>
                    <Text style={{ color: COLORS.muted, marginTop: 3 }}>{display(entry.serving) || display(entry.meal)}</Text>
                  </View>
                  <Button label="Add" onPress={() => void repeatFood(entry)} style={{ minHeight: 44, paddingHorizontal: 16 }} />
                </MotionItem>
              ))}
            </>
          ) : null}
        </>
      ) : null}

      {tab === 'Records' ? (
        <>
          <View style={cardStyle}>
            <Text style={{ ...labelStyle, marginBottom: 12 }}>BEST RECORDED LIFTS</Text>
            {bestLifts.length === 0 ? <Text style={{ color: COLORS.muted }}>Log a workout with exercise weights to build your records.</Text> : bestLifts.map(record => (
              <View key={record.name} style={{ minHeight: 52, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}><Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{record.name}</Text><Text style={{ color: COLORS.muted, fontSize: 11, marginTop: 3 }}>{record.date} · {record.sets}×{record.reps}</Text></View>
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
            <View key={session.id} style={cardStyle}><Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{session.title || 'Workout'}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{session.date} · {Array.isArray(session.exercises) ? session.exercises.map(exercise => `${exercise.name} ${exercise.weight} kg`).join(' · ') : ''}</Text></View>
          ))}
          <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>PERSONAL RECORDS</Text>
          {manualRecords.length === 0 ? <View style={cardStyle}><Text style={{ color: COLORS.muted }}>No manually recorded bests yet.</Text></View> : manualRecords.map(record => (
            <View key={record.id} style={cardStyle}><Text style={{ color: COLORS.text, fontFamily: 'Geist_700Bold' }}>{display(record.title)}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{display(record.date)} · {display(record.detail)}</Text></View>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
