import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { notifyActivityChanged } from '../src/core/dataEvents';
import { newPlanningId } from '../src/db/goalPlanning';
import { habitsRepository } from '../src/db/launchRepositories';
import type { HabitRecord } from '../src/db/launchRepositories';
import { routineScheduleMeta, routinesRepository, saveRoutine } from '../src/db/routinePlanning';
import type { Routine, RoutineTimeWindow } from '../src/db/routinePlanning';
import { COLORS } from '../src/theme/colors';
import { RADII } from '../src/theme/radii';
import { SPACE } from '../src/theme/spacing';
import { AppText as Text } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { ItemActionMenu } from '../src/ui/ItemActionMenu';
import { PlanningField, PlanningItemOptions, planningStyles as styles } from '../src/ui/PlanningForm';
import { Pressable } from '../src/ui/Pressable';
import { Screen } from '../src/ui/Screen';
import { RoutineStepList } from '../src/ui/RoutineStepList';
import { Skeleton } from '../src/ui/Skeleton';
import { TimeWheelField } from '../src/ui/TimeWheelField';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const TIME_WINDOWS: { key: RoutineTimeWindow; label: string }[] = [
  { key: 'anytime', label: 'Anytime' },
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
  { key: 'custom', label: 'Custom' },
];
const WEEKLY_QUOTAS = [1, 2, 3, 4, 5, 6] as const;

export default function RoutinesScreen() {
  const [items, setItems] = useState<Routine[] | null>(null);
  const [actions, setActions] = useState<HabitRecord[]>([]);
  const [draft, setDraft] = useState<Routine | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [openOptions, setOpenOptions] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const load = useCallback(async () => {
    try {
      const [routines, habits] = await Promise.all([routinesRepository.getAll(), habitsRepository.getAll()]);
      setItems(routines);
      if (!routines.some(item => item.status === 'archived')) setShowArchived(false);
      setActions(habits);
      setError('');
    } catch {
      setError('Could not load routines.');
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save(routine: Routine, closeEditor = false) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await saveRoutine({ ...routine, title: routine.title.trim() });
      if (closeEditor) setDraft(null);
      setOpenOptions(null);
      notifyActivityChanged();
      await load();
    } catch {
      setError('Could not save the routine. Try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.stack}>
        <Button label="Back" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/today')} />
        <Text accessibilityRole="header" style={styles.display}>Routines</Text>
        {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
        {!items && !error ? <Skeleton height={80} /> : null}
        {!items && error ? <Button label="Retry" onPress={() => void load()} /> : null}
        {draft ? (
          <View style={styles.card}>
            <PlanningField label="Routine name" value={draft.title} onChangeText={title => setDraft({ ...draft, title })} maxLength={120} />
            <View style={{ gap: SPACE.xs }}>
              <Text style={styles.label}>Time window (optional)</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
                {TIME_WINDOWS.map(option => {
                  const active = (draft.timeWindow ?? 'anytime') === option.key;
                  return (
                    <Pressable
                      key={option.key}
                      accessibilityLabel={`Time window ${option.label}`}
                      accessibilityState={{ selected: active }}
                      haptic="selection"
                      onPress={() => setDraft({
                        ...draft,
                        timeWindow: option.key,
                      ...(option.key === 'custom'
                        ? { windowStart: draft.windowStart ?? '12:00', windowEnd: draft.windowEnd ?? '14:00' }
                        : { customWindowLabel: undefined, windowStart: undefined, windowEnd: undefined }),
                      })}
                      style={{
                        minHeight: 38,
                        paddingHorizontal: 14,
                        borderRadius: RADII.pill,
                        borderWidth: 1,
                        borderColor: active ? COLORS.cream : COLORS.border,
                        backgroundColor: active ? COLORS.selectedSurface : COLORS.surface2,
                        justifyContent: 'center',
                      }}
                    >
                      <Text variant="chip" style={{ color: active ? COLORS.cream : COLORS.text }}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              {draft.timeWindow === 'custom' ? (
                <>
                  <PlanningField label="Custom window label" placeholder="e.g. After lunch"
                    value={draft.customWindowLabel ?? ''} onChangeText={value => setDraft({ ...draft, customWindowLabel: value })} maxLength={40} />
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
                    <TimeWheelField label="Start" title="Routine window start" value={draft.windowStart ?? '12:00'}
                      onChange={value => setDraft({ ...draft, windowStart: value, windowEnd: draft.windowEnd ?? '14:00' })} />
                    <TimeWheelField label="End" title="Routine window end" value={draft.windowEnd ?? '14:00'}
                      onChange={value => setDraft({ ...draft, windowStart: draft.windowStart ?? '12:00', windowEnd: value })} />
                  </View>
                </>
              ) : null}
              <Text style={styles.muted}>Windows help order Today. Reminders use each action’s settings.</Text>
            </View>
            <View style={{ gap: SPACE.xs }}>
              <Text style={styles.label}>Weekly frequency (optional)</Text>
              {draft.weeklyQuota ? <Text style={styles.muted}>A day counts when all required steps are complete. Weeks start Monday.</Text> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs }}>
                <Pressable
                  accessibilityLabel="Use scheduled days"
                  accessibilityState={{ selected: !draft.weeklyQuota }}
                  haptic="selection"
                  onPress={() => setDraft({ ...draft, weeklyQuota: undefined })}
                  style={{
                    minHeight: 38,
                    paddingHorizontal: 14,
                    borderRadius: RADII.pill,
                    borderWidth: 1,
                    borderColor: !draft.weeklyQuota ? COLORS.cream : COLORS.border,
                    backgroundColor: !draft.weeklyQuota ? COLORS.selectedSurface : COLORS.surface2,
                    justifyContent: 'center',
                  }}
                >
                  <Text variant="chip" style={{ color: !draft.weeklyQuota ? COLORS.cream : COLORS.text }}>
                    Fixed days
                  </Text>
                </Pressable>
                {WEEKLY_QUOTAS.map(count => {
                  const active = draft.weeklyQuota === count;
                  return (
                    <Pressable
                      key={count}
                      accessibilityLabel={`${count} times per week, any days`}
                      accessibilityState={{ selected: active }}
                      haptic="selection"
                      onPress={() => setDraft({ ...draft, weeklyQuota: count })}
                      style={{
                        minHeight: 38,
                        paddingHorizontal: 13,
                        borderRadius: RADII.pill,
                        borderWidth: 1,
                        borderColor: active ? COLORS.cream : COLORS.border,
                        backgroundColor: active ? COLORS.selectedSurface : COLORS.surface2,
                        justifyContent: 'center',
                      }}
                    >
                      <Text variant="chip" style={{ color: active ? COLORS.cream : COLORS.text }}>
                        {count}×/wk
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            {!draft.weeklyQuota ? (
              <>
                <Button label={draft.frequency?.type === 'custom' ? 'Routine days · Selected' : 'Routine days · Every day'} secondary onPress={() => {
                  setDraft({ ...draft, frequency: draft.frequency?.type === 'custom' ? { type: 'daily' } : { type: 'custom', days: [1, 2, 3, 4, 5] } });
                }} />
                {draft.frequency?.type === 'custom' ? weekdays.map((day, index) => {
                  const days = draft.frequency?.type === 'custom' ? draft.frequency.days : [];
                  const selected = days.includes(index);
                  return <Button key={day} label={`${day} · ${selected ? 'On' : 'Off'}`} secondary onPress={() => {
                    setDraft({ ...draft, frequency: { type: 'custom', days: selected ? days.filter(value => value !== index) : [...days, index] } });
                  }} />;
                }) : null}
              </>
            ) : null}
            <RoutineStepList disabled={busy} onReorder={(source, target) => {
              setDraft(current => {
                if (!current || current.id !== draft.id) return current;
                const from = current.actionIds.indexOf(source);
                const to = current.actionIds.indexOf(target);
                if (from < 0 || to < 0 || from === to) return current;
                const order = [...current.actionIds];
                order.splice(from, 1);
                order.splice(to, 0, source);
                return { ...current, actionIds: order };
              });
            }} steps={draft.actionIds.flatMap(id => {
              const action = actions.find(item => item.id === id);
              if (!action) return [];
              const optional = draft.optionalActionIds ?? [];
              const isOptional = optional.includes(id);
              return [{ id, name: action.name, controls: <>
                <Button label={isOptional ? 'Optional' : 'Required'} accessibilityLabel={action.name + (isOptional ? ' is optional. Make required' : ' is required. Make optional')}
                  secondary disabled={busy} onPress={() => setDraft({ ...draft, optionalActionIds: isOptional ? optional.filter(item => item !== id) : [...optional, id] })} />
                <Button label="Remove" accessibilityLabel={'Remove ' + action.name} secondary disabled={busy} onPress={() => setDraft({
                  ...draft, actionIds: draft.actionIds.filter(item => item !== id),
                  optionalActionIds: draft.optionalActionIds?.filter(item => item !== id),
                })} />
              </> }];
            })} />
            {actions.filter(item => item.status !== 'archived' && !draft.actionIds.includes(item.id)).map(item => (
              <Button key={item.id} label={'Add ' + item.name} secondary onPress={() => setDraft({ ...draft, actionIds: [...draft.actionIds, item.id] })} />
            ))}
            <Button label="Create an action" secondary onPress={() => router.push('/habit-create')} />
            <Button label="Save routine" disabled={!draft.title.trim() || busy || (!draft.weeklyQuota && draft.frequency?.type === 'custom' && !draft.frequency.days.length)} onPress={() => void save(draft, true)} />
            <Button label="Cancel edits" secondary onPress={() => setDraft(null)} />
          </View>
        ) : items ? (
          <>
            {!items.length ? <Text style={styles.muted}>Add actions you want to do together.</Text> : null}
            {items.length > 0 && !showArchived && items.every(item => item.status === 'archived') ? <Text style={styles.muted}>No current routines.</Text> : null}
            {items.some(item => item.status === 'archived') ? (
              <Button label={showArchived ? 'Show current routines' : 'Show archived routines'} secondary
                onPress={() => { setOpenOptions(null); setShowArchived(current => !current); }} />
            ) : null}
            {items.filter(item => showArchived ? item.status === 'archived' : item.status !== 'archived').map(item => {
              const expanded = openOptions === item.id;
              const count = item.actionIds.filter(id => actions.some(action => action.id === id)).length;
              const grouping = item.status === 'paused' ? 'Resume grouping' : 'Pause grouping';
              const archive = item.status === 'archived' ? 'Restore' : 'Archive';
              const meta = [item.status === 'active' ? undefined : item.status, routineScheduleMeta(item), `${count} ${count === 1 ? 'action' : 'actions'}`].filter(Boolean).join(' · ');
              return (
                <View key={item.id} style={styles.card}>
                  <View style={styles.itemHeader}>
                    <View style={styles.itemText}>
                      <Text style={styles.heading}>{item.title}</Text>
                      <Text style={styles.label}>{meta}</Text>
                    </View>
                    <PlanningItemOptions name={item.title} expanded={expanded} disabled={busy} onPress={() => setOpenOptions(expanded ? null : item.id)} />
                  </View>
                  <ItemActionMenu
                    open={expanded}
                    title={item.title}
                    subtitle={item.status === 'archived' ? 'Archived' : item.status === 'paused' ? 'Paused' : undefined}
                    onClose={() => setOpenOptions(null)}
                    actions={[
                      {
                        label: 'Edit',
                        description: 'Rename, reorder steps, or change days',
                        icon: 'note',
                        onPress: () => setDraft(item),
                      },
                      {
                        label: 'Copy',
                        description: 'Duplicate as a new paused routine',
                        icon: 'copy',
                        onPress: () => setDraft({
                          ...item, id: newPlanningId('routine'), title: `${item.title.slice(0, 115)} copy`, status: 'paused',
                        }),
                      },
                      ...(item.status !== 'archived' ? [{
                        label: grouping,
                        description: item.status === 'paused' ? 'Group these actions on Today again' : 'Pause grouping without changing actions',
                        icon: item.status === 'paused' ? 'play' as const : 'pause' as const,
                        onPress: () => { void save({ ...item, status: item.status === 'paused' ? 'active' : 'paused' }); },
                      }] : []),
                      {
                        label: archive,
                        description: item.status === 'archived' ? 'Return to your routines list' : 'Hide from current routines',
                        icon: item.status === 'archived' ? 'restore' : 'archive',
                        onPress: () => { void save({ ...item, status: item.status === 'archived' ? 'active' : 'archived' }); },
                      },
                    ]}
                  />
                </View>
              );
            })}
            <Button label="New routine" onPress={() => setDraft({ id: newPlanningId('routine'), title: '', actionIds: [], status: 'active' })} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
