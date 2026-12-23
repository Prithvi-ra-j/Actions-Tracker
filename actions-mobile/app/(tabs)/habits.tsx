import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { completeOccurrence, summarizeHabitWindow, uncompleteOccurrence } from '../../src/core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, HabitRecord, OccurrenceRecord } from '../../src/db/launchRepositories';
import { syncAndSettleHabitOccurrences } from '../../src/db/settleOccurrences';
import { syncHabitReminders } from '../../src/native/notifications';
import { successHaptic } from '../../src/native/haptics';
import { Button } from '../../src/ui/Button';
import { EmptyState } from '../../src/ui/EmptyState';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { Screen } from '../../src/ui/Screen';
import { MotionItem } from '../../src/ui/MotionItem';

export default function HabitsScreen() {
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [showInactive, setShowInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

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
  const activeHabits = habits.filter(habit => habit.status === 'active');
  const inactiveHabits = habits.filter(habit => habit.status !== 'active');

  async function toggleHabit(habit: HabitRecord, occurrence: OccurrenceRecord) {
    if (occurrence.status === 'completed') {
      const updated = uncompleteOccurrence(occurrence) as OccurrenceRecord;
      await occurrencesRepository.update(updated);
      setOccurrences(current => current.map(item => item.id === occurrence.id ? updated : item));
      return;
    }
    const completed: OccurrenceRecord = completeOccurrence(occurrence, { primary: habit.domain, secondary: habit.secondaryDomain, primaryShare: habit.primaryShare }, 'full', habit.tinyVersion, new Date().toISOString());
    await occurrencesRepository.update(completed);
    await successHaptic();
    setOccurrences(current => current.map(item => item.id === occurrence.id ? completed : item));
  }

  async function restoreHabit(habit: HabitRecord) {
    await habitsRepository.update({ ...habit, status: 'active' });
    void syncHabitReminders().catch(() => undefined);
    await load();
  }

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 10 }}>Habits.</Text>
      {activeHabits.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.accent }} />
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11 }}>Full</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, backgroundColor: COLORS.cream }} />
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11 }}>Tiny</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 3.5, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.creamMuted, backgroundColor: COLORS.surface2 }} />
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 11 }}>Rest</Text>
          </View>
        </View>
      ) : null}
      {loading ? <View style={{ height: 72, borderRadius: 18, backgroundColor: COLORS.surface, marginBottom: 8 }} /> : error ? <View style={{ marginBottom: 8 }}><Button label="Retry" onPress={() => void load()} /></View> : activeHabits.length === 0 ? (
        <View style={{ marginBottom: 12 }}>
          <EmptyState title="No active habits yet." action="New habit" onAction={() => router.push('/habit-create')} />
        </View>
      ) : activeHabits.map((habit, index) => {
        const mine = occurrences.filter(item => item.habitId === habit.id);
        const todays = mine.find(item => item.scheduledFor === today);
        const done = todays?.status === 'completed';
        const canToggle = todays?.status === 'expected' || todays?.status === 'unknown' || done;
        const { completed: weekCompleted, planned: weekPlanned } = summarizeHabitWindow(mine, week);
        const ratioLabel = weekPlanned > 0 ? `${weekCompleted}/${weekPlanned}` : '0/0';
        return (
          <MotionItem key={habit.id} index={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, marginBottom: 8 }}>
            <Pressable accessibilityLabel={`View ${habit.name} habit details`} onPress={() => router.push(`/habit/${habit.id}`)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 16 }}>{habit.name}</Text>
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
            <Pressable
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
            </Pressable>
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
          {showInactive ? inactiveHabits.map(habit => (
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
