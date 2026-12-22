import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { localDateStr, parseLocalDate, subtractDays } from '../../src/core/dateHelpers';
import { completeOccurrence, createOccurrenceRecord, isHabitDue, isWithinGraceWindow, uncompleteOccurrence } from '../../src/core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, settingsRepository, HabitRecord, OccurrenceRecord } from '../../src/db/launchRepositories';
import { syncAndSettleHabitOccurrences } from '../../src/db/settleOccurrences';
import { syncHabitReminders } from '../../src/native/notifications';
import { successHaptic } from '../../src/native/haptics';
import { Button } from '../../src/ui/Button';
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';

const STATUS_COLORS: Record<string, string> = {
  completed: COLORS.cream,
  excused: COLORS.accent,
  expected: COLORS.surface2,
  missed: COLORS.surface,
  unknown: COLORS.muted,
  none: COLORS.border,
};

const STATUS_BORDERS: Record<string, string | undefined> = {
  completed: COLORS.creamMuted,
  expected: COLORS.creamMuted,
  missed: COLORS.accentBorder,
};

const STATUS_LABELS: Record<string, string> = {
  completed: 'done',
  excused: 'rest day',
  expected: 'planned',
  missed: 'missed',
  unknown: 'unrecorded',
  none: 'no entry',
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const GRID_COLS = 6;
const GRID_GAP = 8;

function friendlyDate(date: string) {
  const parsed = parseLocalDate(date);
  if (!parsed) return date;
  return parsed.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function scheduleLabel(habit: HabitRecord) {
  if (!habit.frequency || habit.frequency.type === 'daily') return 'Every day';
  const days = [...new Set(habit.frequency.days)].sort().map(day => DAY_NAMES[day] ?? '');
  return days.filter(Boolean).join(' · ') || 'Custom schedule';
}

export default function HabitDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [habit, setHabit] = useState<HabitRecord | null>(null);
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [restDay, setRestDay] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [gridWidth, setGridWidth] = useState(0);
  const today = localDateStr();

  const load = useCallback(async () => {
    try {
      setError(null);
      const { habits, occurrences: settled, restDates } = await syncAndSettleHabitOccurrences(today);
      setHabit(habits.find(item => item.id === id) ?? null);
      setOccurrences(settled.filter(item => item.habitId === id));
      setRestDay(restDates.has(today));
    } catch {
      setError('Could not load this habit.');
    } finally {
      setLoading(false);
    }
  }, [id, today]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function toggleDay(date: string) {
    if (!habit || !isWithinGraceWindow(date, today)) return;
    const existing = occurrences.find(item => item.scheduledFor.slice(0, 10) === date);
    if (existing?.status === 'completed') {
      const updated = uncompleteOccurrence(existing) as OccurrenceRecord;
      await occurrencesRepository.update(updated);
      await load();
      return;
    }
    const base = existing ?? (createOccurrenceRecord({ habitId: habit.id, scheduledFor: date, status: 'expected' }) as OccurrenceRecord);
    const completed = completeOccurrence(
      base,
      { primary: habit.domain, secondary: habit.secondaryDomain, primaryShare: habit.primaryShare },
      'full',
      habit.tinyVersion,
      new Date().toISOString(),
    ) as OccurrenceRecord;
    await occurrencesRepository.update(completed);
    await successHaptic();
    await load();
  }

  async function setStatus(nextStatus: HabitRecord['status']) {
    if (!habit) return;
    await habitsRepository.update({ ...habit, status: nextStatus });
    void syncHabitReminders().catch(() => undefined);
    await load();
  }

  async function deletePermanently() {
    if (!habit) return;
    for (const occ of occurrences) {
      await occurrencesRepository.delete(occ.id);
    }
    await habitsRepository.delete(habit.id);
    void syncHabitReminders().catch(() => undefined);
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/habits');
  }

  const days = useMemo(() => Array.from({ length: 30 }, (_, index) => subtractDays(today, 29 - index)), [today]);
  const dayRows = useMemo(() => Array.from({ length: Math.ceil(days.length / GRID_COLS) }, (_, rowIndex) =>
    days.slice(rowIndex * GRID_COLS, rowIndex * GRID_COLS + GRID_COLS),
  ), [days]);
  const cellSize = gridWidth > 0 ? Math.floor((gridWidth - GRID_GAP * (GRID_COLS - 1)) / GRID_COLS) : 0;
  const completedToday = occurrences.some(item => item.scheduledFor === today && item.status === 'completed');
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
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, flex: 1 }}>{habit.name}</Text>
        {habit.status !== 'active' ? (
          <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2 }}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>{habit.status}</Text>
          </View>
        ) : null}
      </View>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 10 }}>{scheduleLabel(habit)}</Text>
      {habit.cue ? <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, marginTop: 10 }}>Cue · {habit.cue}</Text> : null}
      {habit.tinyVersion ? <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 15, marginTop: 8 }}>Tiny version · {habit.tinyVersion}</Text> : null}
      {daysAway !== null && daysAway >= 2 ? (
        <View style={{ backgroundColor: COLORS.surface, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginTop: 18 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>Welcome back.</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 21, marginTop: 5 }}>No need to make up for missed days. Start again with the tiny version if that helps.</Text>
        </View>
      ) : null}
      <View style={{ marginTop: 24, marginBottom: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 18 }}>Last 30 days</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>Tap last 3 days to edit</Text>
      </View>
      <View
        accessibilityLabel="Habit activity for the last 30 days"
        onLayout={event => setGridWidth(event.nativeEvent.layout.width)}
        style={{ gap: GRID_GAP }}
      >
        {dayRows.map((row, rowIndex) => (
          <View key={`row-${rowIndex}`} style={{ flexDirection: 'row', gap: GRID_GAP }}>
            {row.map(date => {
              const occurrence = occurrences.find(item => item.scheduledFor.slice(0, 10) === date);
              const status = occurrence?.status ?? 'none';
              const borderColor = STATUS_BORDERS[status];
              const editable = isWithinGraceWindow(date, today) && status !== 'excused';
              const cellStyle = {
                ...(cellSize > 0 ? { width: cellSize, height: cellSize } : { flex: 1, height: 44 }),
                borderRadius: 9,
                backgroundColor: STATUS_COLORS[status] ?? STATUS_COLORS.none,
                borderWidth: editable && date === today ? 1.5 : borderColor ? 1 : 0,
                borderColor: editable && date === today && status !== 'completed' ? COLORS.cream : borderColor,
              };
              if (editable) {
                return (
                  <Pressable
                    key={date}
                    accessibilityLabel={`${friendlyDate(date)}: ${STATUS_LABELS[status] ?? 'no entry'}. Tap to ${status === 'completed' ? 'mark incomplete' : 'mark done'}.`}
                    onPress={() => void toggleDay(date)}
                    style={cellStyle}
                  >
                    <View />
                  </Pressable>
                );
              }
              return (
                <View
                  key={date}
                  accessible
                  accessibilityLabel={`${friendlyDate(date)}: ${STATUS_LABELS[status] ?? 'no entry'}`}
                  style={cellStyle}
                />
              );
            })}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginTop: 14 }}>
        {[['completed', 'Done'], ['expected', 'Planned'], ['missed', 'Missed'], ['excused', 'Rest'], ['none', 'No entry']].map(([key, label]) => (
          <View key={key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: STATUS_COLORS[key!], borderWidth: STATUS_BORDERS[key!] ? 1 : 0, borderColor: STATUS_BORDERS[key!] }} />
            <Text style={{ color: COLORS.muted, fontSize: 12 }}>{label}</Text>
          </View>
        ))}
      </View>
      <View style={{ gap: 10, marginTop: 24 }}>
        <Button label="Edit habit" onPress={() => router.push({ pathname: '/habit-create', params: { id: habit.id } })} />
        {habit.status === 'active' ? (
          <>
            {restDay ? (
              <Text style={{ color: COLORS.muted, textAlign: 'center' }}>Today is a rest day. You can pick up again tomorrow.</Text>
            ) : completedToday ? (
              <Text style={{ color: COLORS.muted, textAlign: 'center' }}>Already completed today.</Text>
            ) : (
              <Button label="Make today a rest day" secondary onPress={() => void takeRestDay()} />
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Button label="Pause" secondary onPress={() => void setStatus('paused')} />
              </View>
              <View style={{ flex: 1 }}>
                <Button label="Archive" secondary onPress={() => void setStatus('archived')} />
              </View>
            </View>
          </>
        ) : habit.status === 'paused' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button label="Resume" onPress={() => void setStatus('active')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Archive" secondary onPress={() => void setStatus('archived')} />
            </View>
          </View>
        ) : (
          <Button label="Restore habit" secondary onPress={() => void setStatus('active')} />
        )}
        <Text style={{ color: COLORS.muted, fontSize: 12, textAlign: 'center', marginTop: 4 }}>
          Archive keeps your history. Deleting permanently removes it.
        </Text>
        <HoldToConfirm label="Hold to delete permanently" destructive onConfirm={() => void deletePermanently()} />
      </View>
    </Screen>
  );
}
