import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { summarizeHabitWindow } from '../../src/core/occurrenceEngine';
import { setActionStatus, setActionsStatus, undoActionStatusChanges, type ActionStatusChange } from '../../src/db/actionSchedule';
import { completeHabitCheckIn, reopenHabitCheckIn } from '../../src/db/habitProof';
import { HabitRecord, OccurrenceRecord } from '../../src/db/launchRepositories';
import { syncAndSettleHabitOccurrences } from '../../src/db/settleOccurrences';
import { syncHabitReminders } from '../../src/native/notifications';
import { successHaptic } from '../../src/native/haptics';
import { Button } from '../../src/ui/Button';
import { EmptyState } from '../../src/ui/EmptyState';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { Screen } from '../../src/ui/Screen';
import { MotionItem } from '../../src/ui/MotionItem';
import { PlanningField } from '../../src/ui/PlanningForm';

export default function HabitsScreen() {
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState<string[] | null>(null);
  const [statusUndo, setStatusUndo] = useState<ActionStatusChange[]>([]);
  const [bulkMessage, setBulkMessage] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkPending = useRef(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const { habits: nextHabits, occurrences: nextOccurrences } = await syncAndSettleHabitOccurrences(localDateStr());
      setHabits(nextHabits);
      setOccurrences(nextOccurrences);
    } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => {
    void load();
    return subscribeToActivityChanges(() => { void load(); });
  }, [load]));

  const today = localDateStr();
  const week = Array.from({ length: 7 }, (_, index) => subtractDays(today, 6 - index));
  const search = query.trim().toLocaleLowerCase();
  const matches = habits.filter(habit => habit.name.toLocaleLowerCase().includes(search));
  const activeHabits = matches.filter(habit => habit.status === 'active');
  const inactiveHabits = matches.filter(habit => habit.status !== 'active');
  const weekOccurrences = new Map<string, OccurrenceRecord[]>();
  for (const occurrence of occurrences) {
    if (occurrence.scheduledFor < week[0]! || occurrence.scheduledFor > today) continue;
    const items = weekOccurrences.get(occurrence.habitId);
    if (items) items.push(occurrence);
    else weekOccurrences.set(occurrence.habitId, [occurrence]);
  }

  async function runBulkChange(undo = false) {
    if (bulkPending.current) return;
    bulkPending.current = true;
    setBulkBusy(true);
    try {
      if (undo) {
        setBulkMessage(await undoActionStatusChanges(statusUndo) ? 'Pause undone.' : 'A selected habit has changed.');
        setStatusUndo([]);
      } else {
        const changes = await setActionsStatus(selection ?? [], 'paused');
        setStatusUndo(changes);
        setSelection(null);
        setBulkMessage(changes.length ? `${changes.length} ${changes.length === 1 ? 'habit' : 'habits'} paused.` : 'The selected habits have already changed.');
      }
      void syncHabitReminders().catch(() => undefined);
      await load();
    } catch {
      setBulkMessage('Could not update the selected habits. Try again.');
    } finally {
      bulkPending.current = false;
      setBulkBusy(false);
    }
  }

  async function toggleHabit(habit: HabitRecord, occurrence: OccurrenceRecord) {
    try {
      const change = occurrence.status === 'completed'
        ? await reopenHabitCheckIn(occurrence.id)
        : await completeHabitCheckIn(habit, occurrence.id, 'full');
      if (!change) return;
      setOccurrences(current => current.map(item => item.id === occurrence.id ? change.after : item));
      if (change.after.status === 'completed') await successHaptic();
    } catch {
      setError(true);
    }
  }

  async function restoreHabit(habit: HabitRecord) {
    try {
      await setActionStatus(habit.id, 'active');
      void syncHabitReminders().catch(() => undefined);
      await load();
    } catch {
      setError(true);
    }
  }

  return (
    <Screen>
      <Text accessibilityRole="header" style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 10 }}>Habits.</Text>
      {habits.length ? <View style={{ gap: 8, marginBottom: 14 }}>
        <PlanningField label="Search habits" value={query} onChangeText={setQuery} returnKeyType="search" />
        {selection ? <>
          <Button label={`Pause selected (${selection.length})`} disabled={!selection.length || bulkBusy} onPress={() => void runBulkChange()} />
          <Button label="Cancel selection" secondary disabled={bulkBusy} onPress={() => setSelection(null)} />
        </> : activeHabits.length > 0 ? <Button label="Select habits" secondary onPress={() => setSelection([])} /> : null}
        {bulkMessage ? <Text accessibilityLiveRegion="polite" style={{ ...TYPOGRAPHY.body, color: COLORS.text }}>{bulkMessage}</Text> : null}
        {statusUndo.length > 0 ? <Button label="Undo pause" secondary disabled={bulkBusy} onPress={() => void runBulkChange(true)} /> : null}
      </View> : null}
      {activeHabits.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.accent }} />
            <Text style={{ color: COLORS.muted, ...TYPOGRAPHY.label }}>Full</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.cream }} />
            <Text style={{ color: COLORS.muted, ...TYPOGRAPHY.label }}>Tiny</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.creamMuted, backgroundColor: COLORS.surface2 }} />
            <Text style={{ color: COLORS.muted, ...TYPOGRAPHY.label }}>Rest</Text>
          </View>
        </View>
      ) : null}
      {loading ? <View style={{ height: 72, borderRadius: 18, backgroundColor: COLORS.surface, marginBottom: 8 }} /> : error ? <View style={{ marginBottom: 8 }}><Button label="Retry" onPress={() => void load()} /></View> : activeHabits.length === 0 ? (
        <View style={{ marginBottom: 12 }}>
          {search ? <Text accessibilityLiveRegion="polite" style={{ ...TYPOGRAPHY.body, color: COLORS.muted }}>
            {matches.length ? 'Matches are in paused and archived habits.' : 'No habits match your search.'}
          </Text> : <EmptyState title="No active habits yet." action="New habit" onAction={() => router.push('/habit-create')} />}
        </View>
      ) : activeHabits.map((habit, index) => {
        const mine = weekOccurrences.get(habit.id) ?? [];
        const todays = mine.find(item => item.scheduledFor === today);
        const done = todays?.status === 'completed';
        const canToggle = todays?.status === 'expected' || todays?.status === 'unknown' || done;
        const { completed: weekCompleted, planned: weekPlanned } = summarizeHabitWindow(mine, week);
        const ratioLabel = weekPlanned > 0 ? `${weekCompleted}/${weekPlanned}` : '0/0';
        return (
          <MotionItem key={habit.id} index={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, marginBottom: 8 }}>
            <Pressable
              accessibilityLabel={selection ? `Select ${habit.name}` : `View ${habit.name} habit details`}
              accessibilityRole={selection ? 'checkbox' : 'button'}
              accessibilityState={selection ? { checked: selection.includes(habit.id) } : undefined}
              disabled={bulkBusy}
              onPress={() => {
                if (!selection) router.push(`/habit/${habit.id}`);
                else setSelection(current => current?.includes(habit.id) ? current.filter(id => id !== habit.id) : [...current ?? [], habit.id]);
              }}
              style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}
            >
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 16 }}>{habit.name}</Text>
              {selection ? <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted }}>{selection.includes(habit.id) ? 'Selected' : 'Select habit'}</Text> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <View accessible accessibilityLabel={`${weekCompleted} of ${weekPlanned} planned days completed in the last 7 days`} style={{ flexDirection: 'row', gap: 3 }}>
                  {week.map(date => {
                    const occ = mine.find(item => item.scheduledFor === date);
                    const isTiny = occ?.status === 'completed' && occ.completionVersion === 'tiny';
                    const isFull = occ?.status === 'completed' && !isTiny;
                    const isRest = occ?.status === 'excused';
                    return (
                      <View
                        key={date}
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: 3.5,
                          backgroundColor: isFull ? COLORS.accent : isTiny ? COLORS.cream : isRest ? COLORS.surface2 : COLORS.border,
                          borderWidth: isRest ? 1 : 0,
                          borderStyle: isRest ? 'dashed' : 'solid',
                          borderColor: isRest ? COLORS.creamMuted : 'transparent',
                        }}
                      />
                    );
                  })}
                </View>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{ratioLabel}</Text>
              </View>
            </Pressable>
            {!selection ? <Pressable
              accessibilityLabel={done ? `Mark ${habit.name} incomplete` : canToggle ? `Complete ${habit.name}` : `${habit.name} not scheduled today`}
              accessibilityState={{ checked: done, disabled: !canToggle }}
              disabled={!canToggle}
              pressSize="icon"
              hitSlop={4}
              onPress={() => { if (todays && canToggle) void toggleHabit(habit, todays); }}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                borderWidth: 1.5,
                borderColor: done ? COLORS.cream : canToggle ? COLORS.muted : COLORS.border,
                backgroundColor: done ? COLORS.cream : 'transparent',
                opacity: canToggle ? 1 : 0.35,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {done ? <PrototypeIcon name="check" size={18} color={COLORS.ink} /> : null}
            </Pressable> : null}
          </MotionItem>
        );
      })}
      <View style={{ marginTop: 8 }}>
        <Pressable accessibilityLabel="New habit" onPress={() => router.push('/habit-create')} style={{ minHeight: 52, borderRadius: 26, backgroundColor: COLORS.cream, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <PrototypeIcon name="add" size={20} color={COLORS.ink} />
          <Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold' }}>New habit</Text>
        </Pressable>
      </View>
      {inactiveHabits.length > 0 ? (
        <View style={{ marginTop: 22 }}>
          <Pressable
            accessibilityLabel={`${showInactive ? 'Hide' : 'Show'} paused and archived habits`}
            accessibilityState={{ expanded: showInactive }}
            onPress={() => setShowInactive(value => !value)}
            style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}
          >
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>
              Paused & archived ({inactiveHabits.length})
            </Text>
            <PrototypeIcon name={showInactive ? 'up' : 'down'} size={16} color={COLORS.muted} />
          </Pressable>
          {showInactive || search ? inactiveHabits.map(habit => (
            <View key={habit.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, marginTop: 8, opacity: 0.8 }}>
              <Pressable accessibilityLabel={`View ${habit.name} habit details`} onPress={() => router.push(`/habit/${habit.id}`)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15 }}>{habit.name}</Text>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 3, textTransform: 'capitalize' }}>{habit.status}</Text>
              </Pressable>
              <Button label={habit.status === 'paused' ? 'Resume' : 'Restore'} accessibilityLabel={`${habit.status === 'paused' ? 'Resume' : 'Restore'} ${habit.name}`} secondary onPress={() => void restoreHabit(habit)} style={{ minHeight: 40, paddingHorizontal: 14 }} />
            </View>
          )) : null}
        </View>
      ) : null}
    </Screen>
  );
}
