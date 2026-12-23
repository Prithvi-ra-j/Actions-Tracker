import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { formatCardioPace } from '../core/habitProof';
import {
  ExerciseKind,
  getExerciseLibrary,
  inferExerciseKind,
  PlannedExercise,
  STARTER_WORKOUT_TEMPLATES,
  WorkoutPlan,
  WorkoutPlanDay,
} from '../db/bodyTracking';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { AppText as Text } from './AppText';
import { AppTextInput as TextInput } from './AppTextInput';
import { Button } from './Button';
import { Pressable } from './Pressable';
import { PrototypeIcon } from './PrototypeIcon';
import { Toggle } from './Toggle';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const KINDS: ExerciseKind[] = ['strength', 'bodyweight', 'cardio'];

export function summarizePlanDayItems(day: WorkoutPlanDay | undefined): {
  items: PlannedExercise[];
  totalDistanceKm: number;
  totalMinutes: number;
  shortTag: string;
  summaryText: string;
} {
  if (!day || day.isRest) {
    return { items: [], totalDistanceKm: 0, totalMinutes: 0, shortTag: 'Rest', summaryText: 'Rest day' };
  }
  const items: PlannedExercise[] = day.items && day.items.length > 0
    ? day.items
    : day.exercises.map(name => ({ name, kind: inferExerciseKind(name), ...(inferExerciseKind(name) === 'cardio' ? {} : { sets: 3, reps: 10 }) }));
  if (items.length === 0) {
    return {
      items: [],
      totalDistanceKm: 0,
      totalMinutes: 0,
      shortTag: '—',
      summaryText: day.focus ? day.focus : 'Rest / unplanned',
    };
  }
  const totalDistanceKm = Math.round(items.reduce((sum, it) => sum + (it.kind === 'cardio' ? it.distanceKm ?? 0 : 0), 0) * 100) / 100;
  const totalMinutes = Math.round(items.reduce((sum, it) => sum + (it.kind === 'cardio' ? it.durationMinutes ?? 0 : 0), 0) * 10) / 10;
  const shortTag = totalDistanceKm > 0
    ? `${totalDistanceKm}k`
    : totalMinutes > 0 && items.every(it => it.kind === 'cardio')
      ? `${totalMinutes}m`
      : `${items.length} ex`;
  const parts: string[] = [];
  if (totalDistanceKm > 0) parts.push(`${totalDistanceKm} km`);
  if (totalMinutes > 0) parts.push(`${totalMinutes} min`);
  parts.push(`${items.length} ${items.length === 1 ? 'exercise' : 'exercises'}`);
  return { items, totalDistanceKm, totalMinutes, shortTag, summaryText: parts.join(' · ') };
}

function formatPlannedItemTarget(item: PlannedExercise): string {
  if (item.kind === 'cardio') {
    const bits: string[] = [];
    if (item.distanceKm) bits.push(`${item.distanceKm} km`);
    if (item.durationMinutes) bits.push(`${item.durationMinutes} min`);
    const pace = formatCardioPace(item.distanceKm, item.durationMinutes, 'km');
    if (pace) bits.push(pace);
    return bits.join(' · ') || 'Cardio';
  }
  if (item.kind === 'bodyweight' && item.holdSeconds && !item.reps) {
    return `${item.sets ?? 3}×${item.holdSeconds}s hold`;
  }
  const base = `${item.sets ?? 3}×${item.reps ?? 10}`;
  return item.kind === 'strength' && item.weight ? `${base} @ ${item.weight} kg` : base;
}

function toSyncedDay(day: WorkoutPlanDay, items: PlannedExercise[]): WorkoutPlanDay {
  return {
    ...day,
    items,
    exercises: items.map(item => item.name),
  };
}

function numStr(v: number | undefined): string {
  return v !== undefined && Number.isFinite(v) && v > 0 ? String(v) : '';
}

function parseOptNum(raw: string): number | undefined {
  const clean = raw.trim();
  if (!clean) return undefined;
  const parsed = Number(clean);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function WeeklyPlanEditor({
  plan,
  selectedDay,
  onSelectDay,
  onChangePlan,
  onSave,
  saving,
  recentExercises,
  savedRoutines,
}: {
  plan: WorkoutPlan;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  onChangePlan: (next: WorkoutPlan) => void;
  onSave: () => void;
  saving: boolean;
  recentExercises: string[];
  savedRoutines: { title: string; exercises: string[] }[];
}) {
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<ExerciseKind | null>(null);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showMixMenu, setShowMixMenu] = useState(false);
  const [showCopyMenu, setShowCopyMenu] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState('');

  const day = plan.days[selectedDay] ?? { weekday: selectedDay, focus: '', isRest: false, exercises: [], items: [] };
  const dayMeta = summarizePlanDayItems(day);
  const items: PlannedExercise[] = day.items && day.items.length > 0
    ? day.items
    : day.exercises.map((name): PlannedExercise => {
        const kind = inferExerciseKind(name);
        return kind === 'cardio' ? { name, kind } : { name, kind, sets: 3, reps: 10 };
      });
  const isRest = day.isRest === true;

  const libraryOptions = useMemo(
    () => getExerciseLibrary(libraryQuery, recentExercises),
    [libraryQuery, recentExercises],
  );

  function updateDay(updater: (current: WorkoutPlanDay) => WorkoutPlanDay) {
    onChangePlan({
      days: plan.days.map((d, index) => (index === selectedDay ? updater(d) : d)),
    });
  }

  function addItem(name: string, explicitKind?: ExerciseKind | null) {
    const clean = name.trim().slice(0, 100);
    if (!clean || items.length >= 30) return;
    const kind = explicitKind ?? inferExerciseKind(clean);
    const created: PlannedExercise = kind === 'cardio'
      ? { name: clean, kind, durationMinutes: 30 }
      : { name: clean, kind, sets: 3, reps: 10 };
    updateDay(current => ({
      ...toSyncedDay(current, [...items, created]),
      isRest: false,
    }));
    setNewName('');
    setNewKind(null);
    setShowLibrary(false);
    setLibraryQuery('');
  }

  function updateItem(index: number, patch: Partial<PlannedExercise>) {
    updateDay(current => {
      const next = items.map((item, i) => {
        if (i !== index) return item;
        const merged = { ...item, ...patch };
        if (merged.kind === 'cardio') {
          return {
            name: merged.name,
            kind: 'cardio' as const,
            ...(merged.distanceKm ? { distanceKm: merged.distanceKm } : {}),
            ...(merged.durationMinutes ? { durationMinutes: merged.durationMinutes } : {}),
          };
        }
        return {
          name: merged.name,
          kind: merged.kind,
          sets: merged.sets ?? 3,
          ...(merged.reps ? { reps: merged.reps } : {}),
          ...(merged.kind === 'strength' && merged.weight ? { weight: merged.weight } : {}),
          ...(merged.kind === 'bodyweight' && merged.holdSeconds ? { holdSeconds: merged.holdSeconds } : {}),
        };
      });
      return toSyncedDay(current, next);
    });
  }

  function moveItem(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const next = [...items];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved!);
    updateDay(current => toSyncedDay(current, next));
  }

  function removeItem(index: number) {
    updateDay(current => toSyncedDay(current, items.filter((_, i) => i !== index)));
  }

  function mixTemplate(title: string, templateExercises: readonly string[]) {
    const existingKeys = new Set(items.map(it => it.name.toLowerCase()));
    const additions: PlannedExercise[] = templateExercises
      .filter(name => !existingKeys.has(name.toLowerCase()))
      .map(name => {
        const kind = inferExerciseKind(name);
        return kind === 'cardio'
          ? { name, kind, durationMinutes: 25 }
          : { name, kind, sets: 3, reps: 10 };
      });
    const combined = [...items, ...additions].slice(0, 30);
    updateDay(current => {
      const currentFocus = current.focus.trim();
      const nextFocus = !currentFocus || current.isRest
        ? title
        : currentFocus.toLowerCase().includes(title.toLowerCase())
          ? currentFocus
          : `${currentFocus} + ${title}`.slice(0, 100);
      return { ...toSyncedDay(current, combined), focus: nextFocus, isRest: false };
    });
    setShowMixMenu(false);
  }

  function copyFromDay(sourceWeekday: number) {
    const source = plan.days[sourceWeekday];
    if (!source) return;
    const sourceItems = summarizePlanDayItems(source).items.map(item => ({ ...item }));
    updateDay(current => ({
      ...toSyncedDay(current, sourceItems),
      focus: source.focus,
      isRest: source.isRest === true,
    }));
    setShowCopyMenu(false);
  }

  function clearDay() {
    updateDay(current => ({
      ...current,
      focus: '',
      isRest: true,
      exercises: [],
      items: [],
    }));
  }

  const resolvedNewKind = newKind ?? (newName.trim() ? inferExerciseKind(newName) : 'strength');
  const labelStyle = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 11, textTransform: 'uppercase' as const, letterSpacing: 0.6 };

  return (
    <View style={{ backgroundColor: COLORS.surface, borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <Text style={labelStyle}>WEEKLY ROUTINE</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11 }}>Tap any day to customize</Text>
      </View>

      {/* Clean 7-day strip: NO pointless orange dots on every day */}
      <View style={{ flexDirection: 'row', gap: 5, marginBottom: 14 }}>
        {DAYS.map((dayName, index) => {
          const selected = selectedDay === index;
          const meta = summarizePlanDayItems(plan.days[index]);
          return (
            <Pressable
              key={dayName}
              accessibilityLabel={`${dayName}: ${meta.shortTag}`}
              accessibilityState={{ selected }}
              onPress={() => { onSelectDay(index); setShowMixMenu(false); setShowCopyMenu(false); }}
              style={{
                flex: 1,
                minHeight: 54,
                justifyContent: 'center',
                alignItems: 'center',
                paddingHorizontal: 2,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: selected ? COLORS.cream : COLORS.border,
                backgroundColor: selected ? COLORS.cream : COLORS.surface2,
                gap: 3,
              }}
            >
              <Text numberOfLines={1} style={{ color: selected ? COLORS.ink : COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 12 }}>
                {dayName.slice(0, 3)}
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  color: selected ? COLORS.creamMuted : meta.shortTag === 'Rest' || meta.shortTag === '—' ? COLORS.muted : COLORS.text,
                  fontFamily: 'GeistMono_400Regular',
                  fontSize: 10,
                }}
              >
                {meta.shortTag}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Day Header + Rest Toggle */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 14, backgroundColor: COLORS.surface2, marginBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 15 }}>{DAYS[selectedDay]}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11, marginTop: 2 }}>
            {isRest ? 'Rest / recovery day' : dayMeta.summaryText}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11 }}>Rest</Text>
          <Toggle
            accessibilityLabel={`Mark ${DAYS[selectedDay]} as rest day`}
            value={isRest}
            onValueChange={next => updateDay(current => ({
              ...current,
              isRest: next,
              focus: next && !current.focus ? 'Rest day' : current.focus === 'Rest day' && !next ? '' : current.focus,
            }))}
          />
        </View>
      </View>

      {/* Focus name */}
      <View style={{ marginBottom: 12 }}>
        <Text style={{ ...labelStyle, marginBottom: 6 }}>Day focus / split name</Text>
        <TextInput
          accessibilityLabel={`${DAYS[selectedDay]} focus`}
          value={day.focus}
          onChangeText={value => updateDay(current => ({ ...current, focus: value }))}
          placeholder={isRest ? 'e.g. Rest & stretch' : 'e.g. Upper + Easy run'}
          placeholderTextColor={COLORS.muted}
          style={{ minHeight: 46, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12, fontFamily: 'Geist_400Regular' }}
        />
      </View>

      {/* Composable action chips: Mix split, Copy day, Clear */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        <Pressable
          accessibilityLabel="Mix in a workout template"
          onPress={() => { setShowMixMenu(v => !v); setShowCopyMenu(false); }}
          style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: RADII.pill, borderWidth: 1, borderColor: showMixMenu ? COLORS.cream : COLORS.border, backgroundColor: showMixMenu ? COLORS.selectedSurface : COLORS.surface2, justifyContent: 'center' }}
        >
          <Text style={{ color: showMixMenu ? COLORS.cream : COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>+ Mix split</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Copy plan from another day"
          onPress={() => { setShowCopyMenu(v => !v); setShowMixMenu(false); }}
          style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: RADII.pill, borderWidth: 1, borderColor: showCopyMenu ? COLORS.cream : COLORS.border, backgroundColor: showCopyMenu ? COLORS.selectedSurface : COLORS.surface2, justifyContent: 'center' }}
        >
          <Text style={{ color: showCopyMenu ? COLORS.cream : COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Copy day</Text>
        </Pressable>
        {items.length > 0 || day.focus ? (
          <Pressable
            accessibilityLabel={`Clear ${DAYS[selectedDay]}`}
            onPress={clearDay}
            style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.border, backgroundColor: 'transparent', justifyContent: 'center' }}
          >
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      {showMixMenu ? (
        <View style={{ backgroundColor: COLORS.surface2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 10, marginBottom: 12 }}>
          <Text style={{ ...labelStyle, marginBottom: 8 }}>Append & combine into {DAYS[selectedDay]}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {[...STARTER_WORKOUT_TEMPLATES, ...savedRoutines].map(tpl => (
              <Pressable
                key={tpl.title}
                accessibilityLabel={`Mix ${tpl.title}`}
                onPress={() => mixTemplate(tpl.title, tpl.exercises)}
                style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: 'center' }}
              >
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{tpl.title}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {showCopyMenu ? (
        <View style={{ backgroundColor: COLORS.surface2, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, padding: 10, marginBottom: 12 }}>
          <Text style={{ ...labelStyle, marginBottom: 8 }}>Replace {DAYS[selectedDay]} with</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {DAYS.map((name, idx) => idx === selectedDay ? null : (
              <Pressable
                key={name}
                accessibilityLabel={`Copy from ${name}`}
                onPress={() => copyFromDay(idx)}
                style={{ minHeight: 38, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface, justifyContent: 'center' }}
              >
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{name.slice(0, 3)}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {/* Structured exercises list */}
      {!isRest ? (
        <View style={{ gap: 10, marginBottom: 12 }}>
          {items.map((item, index) => {
            const pace = item.kind === 'cardio' ? formatCardioPace(item.distanceKm, item.durationMinutes, 'km') : null;
            return (
              <View key={`${index}-${item.name}`} style={{ borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2, padding: 12, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <TextInput
                    accessibilityLabel={`Planned exercise ${index + 1} name`}
                    value={item.name}
                    onChangeText={value => updateItem(index, { name: value })}
                    style={{ flex: 1, minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 10, fontFamily: 'Geist_600SemiBold', fontSize: 14 }}
                  />
                  <Pressable
                    accessibilityLabel={`Move ${item.name} up`}
                    disabled={index === 0}
                    onPress={() => moveItem(index, -1)}
                    style={{ width: 34, height: 38, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', opacity: index === 0 ? 0.35 : 1 }}
                  >
                    <PrototypeIcon name="up" size={14} color={COLORS.text} />
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Move ${item.name} down`}
                    disabled={index === items.length - 1}
                    onPress={() => moveItem(index, 1)}
                    style={{ width: 34, height: 38, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', opacity: index === items.length - 1 ? 0.35 : 1 }}
                  >
                    <PrototypeIcon name="down" size={14} color={COLORS.text} />
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Remove ${item.name}`}
                    onPress={() => removeItem(index)}
                    style={{ width: 34, height: 38, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <PrototypeIcon name="trash" size={14} color={COLORS.muted} />
                  </Pressable>
                </View>

                {/* Kind switch chips */}
                <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                  {KINDS.map(kind => {
                    const active = item.kind === kind;
                    return (
                      <Pressable
                        key={kind}
                        accessibilityLabel={`Set ${item.name} as ${kind}`}
                        accessibilityState={{ selected: active }}
                        onPress={() => updateItem(index, { kind })}
                        style={{ minHeight: 30, paddingHorizontal: 10, borderRadius: RADII.pill, borderWidth: 1, borderColor: active ? COLORS.cream : COLORS.border, backgroundColor: active ? COLORS.selectedSurface : 'transparent', justifyContent: 'center' }}
                      >
                        <Text style={{ color: active ? COLORS.cream : COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11, textTransform: 'capitalize' }}>{kind}</Text>
                      </Pressable>
                    );
                  })}
                  {pace ? (
                    <Text style={{ marginLeft: 'auto', color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 11 }}>{pace}</Text>
                  ) : null}
                </View>

                {/* Targets by kind */}
                {item.kind === 'cardio' ? (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ ...labelStyle, marginBottom: 4 }}>Distance (km)</Text>
                      <TextInput
                        accessibilityLabel={`${item.name} target distance km`}
                        value={numStr(item.distanceKm)}
                        onChangeText={value => updateItem(index, { distanceKm: parseOptNum(value) })}
                        keyboardType="decimal-pad"
                        placeholder="e.g. 5"
                        placeholderTextColor={COLORS.muted}
                        style={{ minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 10, fontFamily: 'GeistMono_400Regular' }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ ...labelStyle, marginBottom: 4 }}>Time (min)</Text>
                      <TextInput
                        accessibilityLabel={`${item.name} target minutes`}
                        value={numStr(item.durationMinutes)}
                        onChangeText={value => updateItem(index, { durationMinutes: parseOptNum(value) })}
                        keyboardType="decimal-pad"
                        placeholder="e.g. 35"
                        placeholderTextColor={COLORS.muted}
                        style={{ minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 10, fontFamily: 'GeistMono_400Regular' }}
                      />
                    </View>
                  </View>
                ) : (
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ ...labelStyle, marginBottom: 4 }}>Sets</Text>
                      <TextInput
                        accessibilityLabel={`${item.name} sets`}
                        value={numStr(item.sets)}
                        onChangeText={value => updateItem(index, { sets: parseOptNum(value) })}
                        keyboardType="number-pad"
                        placeholder="3"
                        placeholderTextColor={COLORS.muted}
                        style={{ minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 10, fontFamily: 'GeistMono_400Regular' }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ ...labelStyle, marginBottom: 4 }}>Reps</Text>
                      <TextInput
                        accessibilityLabel={`${item.name} reps`}
                        value={numStr(item.reps)}
                        onChangeText={value => updateItem(index, { reps: parseOptNum(value) })}
                        keyboardType="number-pad"
                        placeholder="10"
                        placeholderTextColor={COLORS.muted}
                        style={{ minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 10, fontFamily: 'GeistMono_400Regular' }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ ...labelStyle, marginBottom: 4 }}>{item.kind === 'strength' ? 'kg (opt)' : 'Hold s'}</Text>
                      <TextInput
                        accessibilityLabel={item.kind === 'strength' ? `${item.name} weight kg` : `${item.name} hold seconds`}
                        value={item.kind === 'strength' ? numStr(item.weight) : numStr(item.holdSeconds)}
                        onChangeText={value => updateItem(
                          index,
                          item.kind === 'strength' ? { weight: parseOptNum(value) } : { holdSeconds: parseOptNum(value) },
                        )}
                        keyboardType="decimal-pad"
                        placeholder="—"
                        placeholderTextColor={COLORS.muted}
                        style={{ minHeight: 42, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 10, fontFamily: 'GeistMono_400Regular' }}
                      />
                    </View>
                  </View>
                )}
              </View>
            );
          })}

          {/* Add custom or library exercise */}
          <View style={{ borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.border, padding: 12, gap: 8 }}>
            <Text style={labelStyle}>Add custom or library exercise</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                accessibilityLabel="New exercise name"
                value={newName}
                onChangeText={setNewName}
                onSubmitEditing={() => addItem(newName, newKind)}
                placeholder="e.g. Kettlebell swing, Tempo run..."
                placeholderTextColor={COLORS.muted}
                style={{ flex: 1, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 12, fontFamily: 'Geist_400Regular' }}
              />
              <Pressable
                accessibilityLabel="Add exercise to day"
                disabled={!newName.trim()}
                onPress={() => addItem(newName, newKind)}
                style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center', opacity: newName.trim() ? 1 : 0.45 }}
              >
                <Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold' }}>Add</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {KINDS.map(kind => {
                  const active = resolvedNewKind === kind;
                  return (
                    <Pressable
                      key={kind}
                      accessibilityLabel={`New exercise type ${kind}`}
                      onPress={() => setNewKind(kind)}
                      style={{ minHeight: 30, paddingHorizontal: 10, borderRadius: RADII.pill, borderWidth: 1, borderColor: active ? COLORS.cream : COLORS.border, backgroundColor: active ? COLORS.selectedSurface : 'transparent', justifyContent: 'center' }}
                    >
                      <Text style={{ color: active ? COLORS.cream : COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11, textTransform: 'capitalize' }}>{kind}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                accessibilityLabel="Browse exercise library"
                onPress={() => setShowLibrary(v => !v)}
                style={{ minHeight: 30, paddingHorizontal: 10, justifyContent: 'center' }}
              >
                <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 11 }}>
                  {showLibrary ? 'Hide library' : 'Browse library'}
                </Text>
              </Pressable>
            </View>
            {showLibrary ? (
              <View style={{ backgroundColor: COLORS.bg, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 8, gap: 4 }}>
                <TextInput
                  accessibilityLabel="Search exercise library"
                  value={libraryQuery}
                  onChangeText={setLibraryQuery}
                  placeholder="Search movements..."
                  placeholderTextColor={COLORS.muted}
                  style={{ minHeight: 40, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10, color: COLORS.text, fontFamily: 'Geist_400Regular', marginBottom: 4 }}
                />
                {libraryOptions.map(name => (
                  <Pressable
                    key={name}
                    accessibilityLabel={`Add ${name}`}
                    onPress={() => addItem(name)}
                    style={{ minHeight: 40, justifyContent: 'center', paddingHorizontal: 8, borderTopWidth: 1, borderTopColor: COLORS.border }}
                  >
                    <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>
                      {name} · <Text style={{ color: COLORS.muted, fontSize: 12 }}>{inferExerciseKind(name)}</Text>
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      ) : null}

      <Button label={saving ? 'Saving…' : 'Save weekly routine'} disabled={saving} onPress={onSave} />

      {/* Clean week overview */}
      <Text style={{ ...labelStyle, marginTop: 16, marginBottom: 6 }}>YOUR WEEK</Text>
      {DAYS.map((dayName, index) => {
        const d = plan.days[index];
        const meta = summarizePlanDayItems(d);
        const active = index === selectedDay;
        return (
          <Pressable
            key={dayName}
            accessibilityLabel={`Edit ${dayName}`}
            onPress={() => onSelectDay(index)}
            style={{
              paddingVertical: 10,
              borderTopWidth: 1,
              borderTopColor: COLORS.border,
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: active ? COLORS.cream : COLORS.text, fontFamily: 'Geist_600SemiBold' }}>
                {dayName} · <Text style={{ fontFamily: 'Geist_400Regular', color: d?.isRest ? COLORS.muted : COLORS.text }}>{d?.focus || (d?.isRest ? 'Rest day' : 'Unplanned')}</Text>
              </Text>
              {!d?.isRest && meta.items.length > 0 ? (
                <Text style={{ color: COLORS.muted, fontSize: 12, marginTop: 3 }}>
                  {meta.items.map(it => `${it.name} (${formatPlannedItemTarget(it)})`).join(' · ')}
                </Text>
              ) : null}
            </View>
            <Text style={{ color: d?.isRest ? COLORS.muted : COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 11 }}>
              {meta.shortTag}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
