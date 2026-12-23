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

const STATUS_LABELS: Record<string, string> = {
  completed: 'done',
  excused: 'rest day',
  expected: 'planned',
  missed: 'open',
  unknown: 'unrecorded',
  none: 'off',
};

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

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

  const last14Days = useMemo(() => Array.from({ length: 14 }, (_, index) => subtractDays(today, 13 - index)), [today]);
  const last7Days = useMemo(() => last14Days.slice(7), [last14Days]);
  const last7Stats = useMemo(() => {
    const windowOccs = occurrences.filter(item => last7Days.includes(item.scheduledFor.slice(0, 10)));
    const full = windowOccs.filter(item => item.status === 'completed' && item.completionVersion !== 'tiny').length;
    const tiny = windowOccs.filter(item => item.status === 'completed' && item.completionVersion === 'tiny').length;
    const rest = windowOccs.filter(item => item.status === 'excused').length;
    const planned = windowOccs.filter(item => item.status !== 'excused').length;
    return { full, tiny, rest, completed: full + tiny, planned };
  }, [last7Days, occurrences]);
  const recentEditable = useMemo(() => [subtractDays(today, 2), subtractDays(today, 1), today], [today]);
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
      <Pressable accessibilityLabel="Go back" onPress={() => router.back()} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingRight: 16, marginBottom: 8 }}>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', textTransform: 'uppercase' }}>‹ Back</Text>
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
      {/* Habit-specific rhythm rail (distinct from Progress 28-day heatmap) */}
      <View style={{ marginTop: 22, borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 16 }}>This week</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
            {last7Stats.completed} of {last7Stats.planned} planned
          </Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
          {last7Days.map((date, idx) => {
            const occ = occurrences.find(item => item.scheduledFor.slice(0, 10) === date);
            const status = occ?.status ?? 'none';
            const isTiny = status === 'completed' && occ?.completionVersion === 'tiny';
            const isFull = status === 'completed' && !isTiny;
            const isRest = status === 'excused';
            const weekday = parseLocalDate(date)?.getDay() ?? 0;
            return (
              <View key={date} style={{ flex: 1, alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', height: 24, justifyContent: 'center' }}>
                  <View style={{ flex: 1, height: 1, backgroundColor: idx === 0 ? 'transparent' : COLORS.border }} />
                  <View
                    style={{
                      width: date === today ? 22 : 16,
                      height: date === today ? 22 : 16,
                      borderRadius: 11,
                      backgroundColor: isFull ? COLORS.accent : isTiny ? COLORS.cream : isRest ? COLORS.surface2 : 'transparent',
                      borderWidth: isFull || isTiny ? 0 : isRest ? 1 : 1.2,
                      borderStyle: isRest ? 'dashed' : 'solid',
                      borderColor: isRest ? COLORS.creamMuted : status === 'expected' || status === 'missed' ? COLORS.muted : COLORS.border,
                    }}
                  />
                  <View style={{ flex: 1, height: 1, backgroundColor: idx === 6 ? 'transparent' : COLORS.border }} />
                </View>
                <Text style={{ color: date === today ? COLORS.text : COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 8 }}>
                  {DAY_INITIALS[weekday]}
                </Text>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: COLORS.border }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: COLORS.accent }} />
            <Text style={{ color: COLORS.muted, fontSize: 12 }}>Full ({last7Stats.full})</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 9, height: 9, borderRadius: 4.5, backgroundColor: COLORS.cream }} />
            <Text style={{ color: COLORS.muted, fontSize: 12 }}>Tiny ({last7Stats.tiny})</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 9, height: 9, borderRadius: 4.5, borderWidth: 1, borderStyle: 'dashed', borderColor: COLORS.creamMuted, backgroundColor: COLORS.surface2 }} />
            <Text style={{ color: COLORS.muted, fontSize: 12 }}>Rest ({last7Stats.rest})</Text>
          </View>
        </View>
      </View>

      <View style={{ marginTop: 18 }}>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 10 }}>
          Edit recent days
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {recentEditable.map(date => {
            const occurrence = occurrences.find(item => item.scheduledFor.slice(0, 10) === date);
            const status = occurrence?.status ?? 'none';
            const done = status === 'completed';
            const isRest = status === 'excused';
            const label = date === today ? 'Today' : date === subtractDays(today, 1) ? 'Yesterday' : friendlyDate(date).split(',')[0] ?? '2d ago';
            return (
              <Pressable
                key={date}
                disabled={isRest}
                accessibilityLabel={`${friendlyDate(date)}: ${STATUS_LABELS[status] ?? 'no entry'}. ${isRest ? 'Rest day locked.' : done ? 'Tap to mark incomplete.' : 'Tap to mark done.'}`}
                onPress={() => void toggleDay(date)}
                style={{
                  flex: 1,
                  minHeight: 56,
                  borderRadius: RADII.chip,
                  borderWidth: 1,
                  borderColor: done ? COLORS.accentBorder : isRest ? COLORS.creamMuted : COLORS.border,
                  backgroundColor: done ? COLORS.accentSoft : COLORS.surface,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 8,
                  opacity: isRest ? 0.6 : 1,
                }}
              >
                <Text style={{ color: done ? COLORS.accent : COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 13 }}>{label}</Text>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 2 }}>
                  {isRest ? 'Rest' : done ? 'Done' : 'Tap'}
                </Text>
              </Pressable>
            );
          })}
        </View>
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
