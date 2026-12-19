import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { isHabitDue } from '../../src/core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, settingsRepository, HabitRecord, OccurrenceRecord } from '../../src/db/launchRepositories';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';

const STATUS_COLORS: Record<string, string> = {
  completed: COLORS.cream,
  excused: COLORS.accent,
  expected: COLORS.surface2,
  unknown: COLORS.muted,
  none: COLORS.border,
};

export default function HabitDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [habit, setHabit] = useState<HabitRecord | null>(null);
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [restDay, setRestDay] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = localDateStr();

  const load = useCallback(async () => {
    try {
      setError(null);
      const [nextHabit, allOccurrences, restSetting] = await Promise.all([
        habitsRepository.getById(id),
        occurrencesRepository.getAll(),
        settingsRepository.getById('restDay'),
      ]);
      setHabit(nextHabit);
      setOccurrences(allOccurrences.filter(item => item.habitId === id));
      setRestDay(restSetting?.value === today);
    } catch {
      setError('Could not load this habit.');
    } finally {
      setLoading(false);
    }
  }, [id, today]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const days = useMemo(() => Array.from({ length: 30 }, (_, index) => subtractDays(today, 29 - index)), [today]);
  const lastCompleted = occurrences
    .filter(item => item.status === 'completed')
    .map(item => item.scheduledFor)
    .sort()
    .at(-1);
  const daysAway = lastCompleted ? Math.max(0, Math.round((new Date(`${today}T12:00:00`).getTime() - new Date(`${lastCompleted}T12:00:00`).getTime()) / 86_400_000)) : null;

  async function takeRestDay() {
    const allHabits = await habitsRepository.getAll();
    const allOccurrences = await occurrencesRepository.getAll();
    const day = new Date(`${today}T12:00:00`).getDay();
    await settingsRepository.create({ id: 'restDay', key: 'restDay', value: today });
    await settingsRepository.create({ id: `restDay:${today}`, key: `restDay:${today}`, value: true });
    for (const activeHabit of allHabits.filter(item => item.status === 'active' && isHabitDue(item.frequency, day))) {
      const existing = allOccurrences.find(item => item.habitId === activeHabit.id && item.scheduledFor === today);
      if (existing && ['expected', 'unknown'].includes(existing.status)) {
        await occurrencesRepository.update({ ...existing, status: 'excused', reason: 'rest_day' });
      } else if (!existing) {
        await occurrencesRepository.create({
          id: `occ_${activeHabit.id}_${today}`,
          habitId: activeHabit.id,
          scheduledFor: today,
          status: 'excused',
          reason: 'rest_day',
        });
      }
    }
    await load();
  }

  if (loading) return <Screen><Text style={{ color: COLORS.muted }}>Loading habit…</Text></Screen>;
  if (error || !habit) return <Screen><Text style={{ color: COLORS.text, fontSize: 20 }}>{error ?? 'Habit not found.'}</Text><View style={{ marginTop: 16 }}><Button label="Back to habits" onPress={() => router.back()} /></View></Screen>;

  return (
    <Screen>
      <Pressable accessibilityLabel="Back to habits" onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center', marginBottom: 8 }}>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', textTransform: 'uppercase' }}>‹ Habits</Text>
      </Pressable>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>{habit.name}</Text>
      {habit.cue ? <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, marginTop: 14 }}>Cue · {habit.cue}</Text> : null}
      {habit.tinyVersion ? <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15, marginTop: 8 }}>Tiny version · {habit.tinyVersion}</Text> : null}
      {daysAway !== null && daysAway >= 2 ? (
        <View style={{ backgroundColor: COLORS.surface, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginTop: 18 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Welcome back.</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 21, marginTop: 5 }}>No need to make up for missed days. Start again with the tiny version if that helps.</Text>
        </View>
      ) : null}
      <View style={{ marginTop: 24, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 18 }}>Last 30 days</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>Most recent on the right</Text>
      </View>
      <View accessibilityLabel="Habit activity for the last 30 days" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
        {days.map(date => {
          const occurrence = occurrences.find(item => item.scheduledFor === date);
          const status = occurrence?.status ?? 'none';
          return (
            <View
              key={date}
              accessible
              accessibilityLabel={`${date}: ${status === 'none' ? 'no scheduled action' : status}`}
              style={{ width: '12%', aspectRatio: 1, borderRadius: 7, backgroundColor: STATUS_COLORS[status] ?? STATUS_COLORS.none, borderWidth: status === 'completed' ? 1 : 0, borderColor: COLORS.creamMuted }}
            />
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 }}>
        {[['completed', 'Done'], ['expected', 'Planned'], ['excused', 'Rest'], ['none', 'No entry']].map(([key, label]) => (
          <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: STATUS_COLORS[key!] }} />
            <Text style={{ color: COLORS.muted, fontSize: 12 }}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 10, marginTop: 24 }}>
        <Button label="Edit habit" onPress={() => router.push({ pathname: '/habit-create', params: { id: habit.id } })} />
        {restDay ? <Text style={{ color: COLORS.muted, textAlign: 'center' }}>Today is a rest day. You can pick up again tomorrow.</Text> : <Button label="Make today a rest day" secondary onPress={() => void takeRestDay()} />}
      </View>
    </Screen>
  );
}
