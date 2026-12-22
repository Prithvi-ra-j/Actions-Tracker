import { useCallback, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import Animated, { FadeInDown, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { CONTENT_STAGGER, DURATION, SPRING } from '../../src/theme/motion';
import { RADII } from '../../src/theme/radii';
import { SPACE } from '../../src/theme/spacing';
import { daysBetween, localDateStr, parseLocalDate, subtractDays } from '../../src/core/dateHelpers';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { completeOccurrence, summarizeToday, uncompleteOccurrence } from '../../src/core/occurrenceEngine';
import {
  occurrencesRepository,
  settingsRepository,
  HabitRecord,
  OccurrenceRecord,
} from '../../src/db/launchRepositories';
import { syncAndSettleHabitOccurrences } from '../../src/db/settleOccurrences';
import { isUsingDemoDatabase, MAIN_DB_NAME, setActiveDatabase } from '../../src/db/sqlite';
import { seedThirtyDaySampleData } from '../../src/db/sampleData';
import { successHaptic } from '../../src/native/haptics';
import { Screen } from '../../src/ui/Screen';
import { Pressable } from '../../src/ui/Pressable';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { MotionItem } from '../../src/ui/MotionItem';
import { MotionProgress } from '../../src/ui/MotionProgress';

type TodayRow = HabitRecord & { occurrence: OccurrenceRecord | null };

let nextUndoId = 1;

function HabitRow({ row, onComplete, onUncomplete, featured = false }: { row: TodayRow; onComplete: (row: TodayRow, version?: 'full' | 'tiny') => void; onUncomplete?: (row: TodayRow) => void; featured?: boolean }) {
  const offset = useSharedValue(0);
  const gesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onUpdate(event => {
      if (event.translationX > 0) offset.value = Math.min(event.translationX, 120);
    })
    .onEnd(() => {
      if (offset.value > 72 && (row.occurrence?.status === 'expected' || row.occurrence?.status === 'unknown')) runOnJS(onComplete)(row);
      offset.value = withSpring(0, SPRING.gentle);
    });
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  if (featured) {
    return (
      <Animated.View entering={FadeInDown.duration(DURATION.enter)} style={{ backgroundColor: COLORS.cream, borderRadius: 24, padding: 18, marginBottom: 14 }}>
        <Text style={{ color: COLORS.creamMuted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>Next up</Text>
        <Text style={{ color: COLORS.ink, fontSize: 23, fontFamily: 'Geist_600SemiBold', marginTop: 16 }}>{row.name}</Text>
        {typeof row.cue === 'string' && row.cue ? <Text style={{ color: COLORS.ink, fontFamily: 'Geist_400Regular', fontSize: 14, marginTop: 4 }}>{row.cue}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          <Pressable accessibilityLabel={`Complete ${row.name}`} onPress={() => onComplete(row)} style={{ flex: 1, minHeight: 48, borderRadius: 24, backgroundColor: COLORS.darkButton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <PrototypeIcon name="check" size={18} color={COLORS.white} />
            <Text style={{ color: COLORS.white, fontFamily: 'Geist_600SemiBold' }}>Done</Text>
          </Pressable>
          {row.tinyVersion ? <Pressable accessibilityLabel={`Complete tiny version of ${row.name}`} onPress={() => onComplete(row, 'tiny')} style={{ flex: 1, minHeight: 48, borderRadius: 24, borderWidth: 1, borderColor: COLORS.creamMuted, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold' }}>Tiny version</Text></Pressable> : null}
        </View>
        {typeof row.tinyVersion === 'string' && row.tinyVersion ? <Text style={{ color: COLORS.creamMuted, fontFamily: 'InstrumentSerif_400Regular_Italic', fontSize: 15, marginTop: 12 }}>Tiny version · {row.tinyVersion}</Text> : null}
      </Animated.View>
    );
  }

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[animatedStyle, {
        minHeight: 72,
        marginBottom: 10,
        borderRadius: RADII.card,
        backgroundColor: COLORS.surface,
        borderWidth: 1,
        borderColor: COLORS.border,
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
      }]}>
        <Pressable accessibilityLabel={`View ${row.name} details`} onPress={() => router.push(`/habit/${row.id}`)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ color: COLORS.text, fontSize: 16, fontFamily: 'Geist_600SemiBold' }}>{row.name}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4 }}>
            {row.occurrence?.status === 'completed' ? 'Completed' : row.occurrence?.status === 'excused' ? 'Rest day' : row.occurrence ? 'Scheduled for today' : 'Not scheduled today'}
          </Text>
        </Pressable>
        {row.occurrence && row.occurrence.status !== 'completed' && row.occurrence.status !== 'excused' ? (
          <Pressable
            accessibilityLabel={`Complete ${row.name}`}
            accessibilityState={{ checked: false }}
            onPress={() => onComplete(row)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              borderWidth: 1.5,
              borderColor: COLORS.muted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View />
          </Pressable>
        ) : row.occurrence?.status === 'completed' ? (
          <Pressable
            accessibilityLabel={`Mark ${row.name} incomplete`}
            accessibilityState={{ checked: true }}
            onPress={() => onUncomplete?.(row)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              backgroundColor: COLORS.cream,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PrototypeIcon name="check" size={20} color={COLORS.ink} />
          </Pressable>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

export default function TodayScreen() {
  const [rows, setRows] = useState<TodayRow[]>([]);
  const [recentOpenRows, setRecentOpenRows] = useState<{ habit: HabitRecord; occurrence: OccurrenceRecord; dayLabel: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ id: number; message: string; occurrence: OccurrenceRecord } | null>(null);
  const [milestone, setMilestone] = useState(false);
  const [welcomeBack, setWelcomeBack] = useState(false);
  const [restDay, setRestDay] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [demoToast, setDemoToast] = useState<string | null>(null);
  const [inDemoDb, setInDemoDb] = useState(isUsingDemoDatabase());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const today = localDateStr();
      const yesterday = subtractDays(today, 1);
      const twoDaysAgo = subtractDays(today, 2);
      const { habits, occurrences: refreshed, restDates } = await syncAndSettleHabitOccurrences(today);
      const lastActive = await settingsRepository.getById('lastActiveDate');
      setInDemoDb(isUsingDemoDatabase());
      setRestDay(restDates.has(today));
      setWelcomeBack(typeof lastActive?.value === 'string' && parseLocalDate(lastActive.value) !== null && daysBetween(lastActive.value, today) > 1);
      await settingsRepository.create({ id: 'lastActiveDate', key: 'lastActiveDate', value: today });
      const activeHabits = habits.filter(habit => habit.status === 'active');
      setRows(activeHabits.map(habit => ({
        ...habit,
        occurrence: refreshed.find(item => item.habitId === habit.id && item.scheduledFor === today) ?? null,
      })));
      const recent: { habit: HabitRecord; occurrence: OccurrenceRecord; dayLabel: string }[] = [];
      for (const habit of activeHabits) {
        for (const [date, label] of [[yesterday, 'Yesterday'], [twoDaysAgo, '2 days ago']] as const) {
          const occ = refreshed.find(item => item.habitId === habit.id && item.scheduledFor === date);
          if (occ && (occ.status === 'expected' || occ.status === 'unknown')) {
            recent.push({ habit, occurrence: occ, dayLabel: label });
          }
        }
      }
      setRecentOpenRows(recent);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load Today.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return subscribeToActivityChanges(() => { void load(); });
  }, [load]));

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (milestone) {
        setMilestone(false);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [milestone]));

  async function complete(row: TodayRow, version: 'full' | 'tiny' = 'full') {
    if (!row.occurrence || (row.occurrence.status !== 'expected' && row.occurrence.status !== 'unknown')) return;
    const previous = { ...row.occurrence };
    const completed: OccurrenceRecord = completeOccurrence(previous, { primary: row.domain, secondary: row.secondaryDomain, primaryShare: row.primaryShare }, version, row.tinyVersion, new Date().toISOString());
    await occurrencesRepository.update(completed);
    await successHaptic();
    setRows(current => current.map(item => item.id === row.id ? { ...item, occurrence: completed } : item));
    setUndo({ id: Date.now(), message: 'Habit completed.', occurrence: previous });
    const completedCount = rows.filter(item => item.occurrence?.status === 'completed').length + 1;
    if (completedCount > 0 && completedCount % 5 === 0) setMilestone(true);
  }

  async function uncomplete(row: TodayRow) {
    if (!row.occurrence || row.occurrence.status !== 'completed') return;
    const previous = { ...row.occurrence };
    const updated = uncompleteOccurrence(previous) as OccurrenceRecord;
    await occurrencesRepository.update(updated);
    setRows(current => current.map(item => item.id === row.id ? { ...item, occurrence: updated } : item));
    setUndo({ id: Date.now(), message: 'Marked incomplete.', occurrence: previous });
  }

  async function undoCompletion() {
    if (!undo) return;
    await occurrencesRepository.update(undo.occurrence);
    setUndo(null);
    await load();
  }

  async function completeRecent(entry: { habit: HabitRecord; occurrence: OccurrenceRecord; dayLabel: string }) {
    const previous = { ...entry.occurrence };
    const completed: OccurrenceRecord = completeOccurrence(
      previous,
      { primary: entry.habit.domain, secondary: entry.habit.secondaryDomain, primaryShare: entry.habit.primaryShare },
      'full',
      entry.habit.tinyVersion,
      new Date().toISOString(),
    );
    await occurrencesRepository.update(completed);
    await successHaptic();
    setRecentOpenRows(current => current.filter(item => item.occurrence.id !== entry.occurrence.id));
    setUndo({ id: nextUndoId++, message: `Logged for ${entry.dayLabel.toLowerCase()}.`, occurrence: previous });
  }

  async function loadDemoData() {
    if (!__DEV__ || seedingDemo) return;
    setSeedingDemo(true);
    try {
      if (inDemoDb) {
        await setActiveDatabase(MAIN_DB_NAME);
        setInDemoDb(false);
        await load();
        setDemoToast('Returned to your real data.');
      } else {
        const result = await seedThirtyDaySampleData();
        setInDemoDb(true);
        await load();
        setDemoToast(`Demo DB loaded (${result.days} days). Real backups untouched.`);
      }
    } catch {
      setDemoToast('Could not switch demo database.');
    } finally {
      setSeedingDemo(false);
    }
  }

  async function markRestDay() {
    const today = localDateStr();
    await settingsRepository.create({ id: 'restDay', key: 'restDay', value: today });
    await settingsRepository.create({ id: `restDay:${today}`, key: `restDay:${today}`, value: true });
    for (const row of rows) {
      if (row.occurrence && ['expected', 'unknown'].includes(row.occurrence.status)) {
        await occurrencesRepository.update({ ...row.occurrence, status: 'excused', reason: 'rest_day' });
      }
    }
    await load();
  }

  const { allDone, completed: completedCount, scheduled: scheduledCount } = summarizeToday(rows.map(row => row.occurrence?.status ?? null));
  const nextHabit = rows.find(row => row.occurrence?.status === 'expected' || row.occurrence?.status === 'unknown');
  const hour = new Date().getHours();
  const greeting = hour < 5 ? 'Late night.' : hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.';
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date());

  const listHeader = (
    <View>
      <Animated.View entering={FadeInDown.duration(DURATION.enter)} style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 18, gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_500Medium', textTransform: 'uppercase' }}>Today · {date}</Text>
          <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginTop: 12 }}>{greeting}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 }}>
          {__DEV__ ? (
            <Pressable
              accessibilityLabel={inDemoDb ? 'Exit demo database' : 'Open demo database'}
              disabled={seedingDemo}
              hitSlop={4}
              onPress={() => void loadDemoData()}
              style={{
                minHeight: 40,
                minWidth: 96,
                paddingHorizontal: 12,
                borderRadius: RADII.pill,
                backgroundColor: inDemoDb ? COLORS.accentSoft : COLORS.surface,
                borderWidth: 1,
                borderColor: inDemoDb ? COLORS.accentBorder : COLORS.border,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: seedingDemo ? 0.6 : 1,
              }}
            >
              <Text style={{ color: inDemoDb ? COLORS.accent : COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                {seedingDemo ? 'Loading…' : inDemoDb ? 'Exit demo' : 'Demo DB'}
              </Text>
            </Pressable>
          ) : null}
          {!loading && !error && scheduledCount > 0 ? (
            <View
              accessible
              accessibilityLabel={`${completedCount} of ${scheduledCount} done today`}
              style={{
                minHeight: 40,
                paddingHorizontal: 14,
                borderRadius: RADII.pill,
                backgroundColor: COLORS.surface,
                borderWidth: 1,
                borderColor: allDone ? COLORS.accentBorder : COLORS.border,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: allDone ? COLORS.accent : COLORS.cream }} />
              <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 13 }}>
                {completedCount}<Text style={{ color: COLORS.muted }}> / {scheduledCount}</Text>
              </Text>
            </View>
          ) : null}
        </View>
      </Animated.View>
      {!loading && !error && nextHabit ? <HabitRow row={nextHabit} onComplete={complete} onUncomplete={uncomplete} featured /> : null}
      {!loading && welcomeBack ? (
        <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 12 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>Welcome back.</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20, marginTop: 4 }}>No catch-up needed. Choose one small action and begin again.</Text>
        </View>
      ) : null}
      {!loading && restDay ? (
        <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 14, marginBottom: 12 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>Rest day.</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4 }}>Your planned actions are excused today. You can return tomorrow.</Text>
        </View>
      ) : null}
      {!loading && !error && rows.length > 0 ? (
        <Animated.View entering={FadeInDown.delay(CONTENT_STAGGER * 2).duration(DURATION.enter)} style={{ backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, padding: 16, marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Daily progress</Text>
            {!restDay && !allDone ? (
              <Pressable accessibilityLabel="Take a rest day" hitSlop={6} onPress={() => void markRestDay()} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface2 }}>
                <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>Rest day</Text>
              </Pressable>
            ) : null}
          </View>
          <MotionProgress progress={scheduledCount > 0 ? completedCount / scheduledCount : 0} color={completedCount >= scheduledCount && scheduledCount > 0 ? COLORS.accent : COLORS.cream} style={{ marginTop: 12 }} />
        </Animated.View>
      ) : null}
      {!loading && !error && allDone ? (
        <View style={{ marginBottom: 12 }}>
          <EmptyState title="Day complete. Rest is part of pacing." />
        </View>
      ) : null}
    </View>
  );

  const listData = !loading && !error && rows.length > 0
    ? allDone
      ? rows
      : rows.filter(row => row.id !== nextHabit?.id)
    : [];

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1 }}>
        <FlashList
          data={listData}
          keyExtractor={item => item.id}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            loading ? (
              <View style={{ gap: 10 }}>
                {[1, 2, 3].map(item => <View key={item} style={{ height: 72, borderRadius: RADII.card, backgroundColor: COLORS.surface }} />)}
              </View>
            ) : error ? (
              <EmptyState title={error} action="Retry" onAction={() => void load()} />
            ) : rows.length === 0 ? (
              <EmptyState title="Start with one small action." action="Add a habit" onAction={() => router.push('/habit-create')} />
            ) : null
          }
          ListFooterComponent={
            !loading && !error && recentOpenRows.length > 0 ? (
              <View style={{ marginTop: 18 }}>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 10 }}>
                  Recent · last 2 days
                </Text>
                <View style={{ gap: 8 }}>
                  {recentOpenRows.map(entry => (
                    <View
                      key={entry.occurrence.id}
                      style={{
                        minHeight: 62,
                        borderRadius: RADII.card,
                        backgroundColor: COLORS.surface,
                        borderWidth: 1,
                        borderColor: COLORS.border,
                        flexDirection: 'row',
                        alignItems: 'center',
                        paddingHorizontal: 16,
                        paddingVertical: 10,
                        gap: 10,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold', fontSize: 15 }}>{entry.habit.name}</Text>
                        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 3 }}>{entry.dayLabel}</Text>
                      </View>
                      <Pressable
                        accessibilityLabel={`Mark ${entry.habit.name} done for ${entry.dayLabel}`}
                        onPress={() => void completeRecent(entry)}
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: 22,
                          borderWidth: 1.5,
                          borderColor: COLORS.muted,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <View />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </View>
            ) : null
          }
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: SPACE.contentBottom }}
          renderItem={({ item, index }) => <MotionItem index={index}><HabitRow row={item} onComplete={complete} onUncomplete={uncomplete} /></MotionItem>}
        />
        <View pointerEvents="none" style={{ position: 'absolute', top: -SPACE.md, left: -SPACE.screen, right: -SPACE.screen, height: 26, zIndex: 15 }}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="todayTopFade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={COLORS.bg} stopOpacity="1" />
                <Stop offset="1" stopColor={COLORS.bg} stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#todayTopFade)" />
          </Svg>
        </View>
      </View>
      {undo ? (
        <Toast
          toastKey={undo.id}
          message={undo.message}
          action="Undo"
          onAction={() => void undoCompletion()}
          onDismiss={() => setUndo(null)}
        />
      ) : demoToast ? (
        <Toast
          toastKey={demoToast}
          message={demoToast}
          onDismiss={() => setDemoToast(null)}
        />
      ) : null}
      {milestone ? (
        <View
          accessibilityRole="alert"
          style={{ position: 'absolute', left: 24, right: 24, top: 180, bottom: 180, borderRadius: 24, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.accent, zIndex: 45 }}
        >
          <Text style={{ ...TYPOGRAPHY.title, color: COLORS.accent }}>You showed up</Text>
          <Text style={{ color: COLORS.text, fontSize: 16, marginTop: 8 }}>A small milestone worth noticing.</Text>
          <View style={{ marginTop: 16, width: 160 }}>
            <Pressable
              accessibilityLabel="Dismiss milestone"
              onPress={() => setMilestone(false)}
              style={{ minHeight: 48, borderRadius: RADII.control, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ color: COLORS.onAccent, fontFamily: 'Geist_600SemiBold' }}>Continue</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
