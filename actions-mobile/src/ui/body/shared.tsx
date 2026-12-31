import { useState } from 'react';
import { KeyboardTypeOptions, View } from 'react-native';
import { COLORS } from '../../theme/colors';
import { TYPOGRAPHY } from '../../theme/typography';
import { AppText as Text } from '../AppText';
import { AppTextInput as TextInput } from '../AppTextInput';
import { ExerciseEntry, MealName, WorkoutEntry, ExerciseKind, inferExerciseKind, normalizeExerciseEntry } from '../../db/bodyTracking';
import { formatCompactExerciseSummary } from '../../core/bodyVolume';

export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const MEALS: MealName[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export const labelStyle = { ...TYPOGRAPHY.caption, color: COLORS.muted };

const inputStyle = { minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 16, paddingVertical: 12, marginTop: 6 };

export const cardStyle = { backgroundColor: COLORS.surface, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 12 };

export const fieldLabelStyle = { ...TYPOGRAPHY.fieldLabel, color: COLORS.muted };

export type FoodDraft = {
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

export type SetDraft = { reps: string; weight: string; completed?: boolean };

export type ExerciseDraft = {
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

export type WorkoutDraft = {
  title: string;
  durationMinutes: string;
  notes: string;
  isBenchmarkAttempt: boolean;
  exercises: ExerciseDraft[];
};

export function emptyFood(): FoodDraft {
  return { name: '', meal: 'Snack', serving: '', calories: '', protein: '', carbs: '', fat: '', fiber: '', sodium: '' };
}

export function blankExercise(name = ''): ExerciseDraft {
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

export function formatClock(seconds: number) {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  return `${String(minutes).padStart(2, '0')}:${String(Math.max(0, seconds) % 60).padStart(2, '0')}`;
}

export function display(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : '';
}

export function numeric(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function Field({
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

export function maxWeightRecords(sessions: WorkoutEntry[]) {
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

export function recordRepSummary(exercise: ExerciseEntry, weight: number) {
  const summary = formatCompactExerciseSummary(exercise);
  return summary
    .replace(` @ ${weight} kg`, '')
    .replace(` · ${weight} kg`, '');
}

export function formatExerciseSummary(exercise: ExerciseEntry | Record<string, unknown>) {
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
