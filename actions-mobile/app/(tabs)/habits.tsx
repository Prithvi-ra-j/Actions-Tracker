import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { completeOccurrence } from '../../src/core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, HabitRecord, OccurrenceRecord } from '../../src/db/launchRepositories';
import { successHaptic } from '../../src/native/haptics';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { Screen } from '../../src/ui/Screen';
import { MotionItem } from '../../src/ui/MotionItem';

export default function HabitsScreen() {
  const [habits, setHabits] = useState<HabitRecord[]>([]);
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [nextHabits, nextOccurrences] = await Promise.all([habitsRepository.getAll(), occurrencesRepository.getAll()]);
      setHabits(nextHabits.filter(habit => habit.status === 'active'));
      setOccurrences(nextOccurrences);
    } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const today = localDateStr();
  const week = Array.from({ length: 7 }, (_, index) => subtractDays(today, 6 - index));

  async function complete(habit: HabitRecord, occurrence: OccurrenceRecord) {
    const completed: OccurrenceRecord = completeOccurrence(occurrence, { primary: habit.domain, secondary: habit.secondaryDomain, primaryShare: habit.primaryShare }, 'full', habit.tinyVersion, new Date().toISOString());
    await occurrencesRepository.update(completed);
    await successHaptic();
    setOccurrences(current => current.map(item => item.id === occurrence.id ? completed : item));
  }

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 16 }}>Habits.</Text>
      {loading ? <View style={{ height: 72, borderRadius: 18, backgroundColor: COLORS.surface, marginBottom: 8 }} /> : error ? <View style={{ marginBottom: 8 }}><Button label="Retry" onPress={() => void load()} /></View> : habits.map((habit, index) => {
        const mine = occurrences.filter(item => item.habitId === habit.id);
        const todays = mine.find(item => item.scheduledFor === today);
        const done = todays?.status === 'completed';
        const canComplete = todays?.status === 'expected' || todays?.status === 'unknown';
        const weekCompleted = week.filter(date => mine.some(item => item.scheduledFor === date && item.status === 'completed')).length;
        return (
          <MotionItem key={habit.id} index={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18, marginBottom: 8 }}>
            <Pressable accessibilityLabel={`View ${habit.name} habit details`} onPress={() => router.push(`/habit/${habit.id}`)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 16 }}>{habit.name}</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                <View accessible accessibilityLabel={`${weekCompleted} of 7 days completed this week`} style={{ flexDirection: 'row', gap: 3 }}>
                  {week.map(date => <View key={date} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: mine.some(item => item.scheduledFor === date && item.status === 'completed') ? COLORS.text : COLORS.border }} />)}
                </View>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{weekCompleted}/7d</Text>
              </View>
            </Pressable>
            <Pressable
              accessibilityLabel={done ? `${habit.name} completed` : `Complete ${habit.name}`}
              accessibilityState={{ checked: done, disabled: !canComplete }}
              disabled={!canComplete}
              pressSize="icon"
              hitSlop={4}
              onPress={() => { if (todays) void complete(habit, todays); }}
              style={{
                width: 44,
                height: 44,
                borderRadius: 22,
                borderWidth: 1.5,
                borderColor: done ? COLORS.cream : COLORS.muted,
                backgroundColor: done ? COLORS.cream : 'transparent',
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
    </Screen>
  );
}
