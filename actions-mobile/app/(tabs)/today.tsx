import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import Animated, { FadeInDown, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { CONTENT_STAGGER, DURATION, SPRING } from '../../src/theme/motion';
import { RADII } from '../../src/theme/radii';
import { daysBetween, localDateStr, parseLocalDate } from '../../src/core/dateHelpers';
import { completeOccurrence, createOccurrenceRecord, isHabitDue, summarizeToday } from '../../src/core/occurrenceEngine';
import {
  habitsRepository,
  occurrencesRepository,
  settingsRepository,
  HabitRecord,
  OccurrenceRecord,
} from '../../src/db/launchRepositories';
import { successHaptic } from '../../src/native/haptics';
import { Screen } from '../../src/ui/Screen';
import { Pressable } from '../../src/ui/Pressable';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { QuickLogSheet } from '../../src/ui/QuickLogSheet';
import { MotionItem } from '../../src/ui/MotionItem';

type TodayRow = HabitRecord & { occurrence: OccurrenceRecord | null };

function HabitRow({ row, onComplete, featured = false }: { row: TodayRow; onComplete: (row: TodayRow, version?: 'full' | 'tiny') => void; featured?: boolean }) {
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
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontSize: 16, fontFamily: 'Geist_600SemiBold' }}>{row.name}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 4 }}>
            {row.occurrence?.status === 'completed' ? 'Completed' : row.occurrence?.status === 'excused' ? 'Rest day' : row.occurrence ? 'Scheduled for today' : 'Not scheduled today'}
          </Text>
        </View>
        {row.occurrence && row.occurrence.status !== 'completed' && row.occurrence.status !== 'excused' ? (
          <Pressable
            accessibilityLabel={`Complete ${row.name}`}
            onPress={() => onComplete(row)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: COLORS.muted,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <PrototypeIcon name="check" size={20} color={COLORS.text} />
          </Pressable>
        ) : row.occurrence?.status === 'completed' ? (
          <View accessibilityLabel="Completed" style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' }}>
            <PrototypeIcon name="check" size={20} color={COLORS.ink} />
          </View>
        ) : null}
      </Animated.View>
    </GestureDetector>
  );
}

export default function TodayScreen() {
  const [rows, setRows] = useState<TodayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ occurrence: OccurrenceRecord } | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [readingOpen, setReadingOpen] = useState(false);
  const [milestone, setMilestone] = useState(false);
  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [welcomeBack, setWelcomeBack] = useState(false);
  const [restDay, setRestDay] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const today = localDateStr();
      const habits = await habitsRepository.getAll();
      const occurrences = await occurrencesRepository.getAll();
      const [restDaySetting, lastActive] = await Promise.all([
        settingsRepository.getById('restDay'),
        settingsRepository.getById('lastActiveDate'),
      ]);
      setRestDay(restDaySetting?.value === today);
      setWelcomeBack(typeof lastActive?.value === 'string' && parseLocalDate(lastActive.value) !== null && daysBetween(lastActive.value, today) > 1);
      await settingsRepository.create({ id: 'lastActiveDate', key: 'lastActiveDate', value: today });
      const day = new Date(`${today}T12:00:00`).getDay();
      for (const habit of habits.filter(item => item.status === 'active')) {
        if (!isHabitDue(habit.frequency, day)) continue;
        if (!occurrences.some(item => item.habitId === habit.id && item.scheduledFor === today)) {
          await occurrencesRepository.create(createOccurrenceRecord({
            habitId: habit.id,
            scheduledFor: today,
            status: restDaySetting?.value === today ? 'excused' : 'expected',
            reason: restDaySetting?.value === today ? 'rest_day' : undefined,
          }) as OccurrenceRecord);
        }
      }
      const refreshed = await occurrencesRepository.getAll();
      setRows(habits.filter(habit => habit.status === 'active').map(habit => ({
        ...habit,
        occurrence: refreshed.find(item => item.habitId === habit.id && item.scheduledFor === today) ?? null,
      })));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load Today.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function complete(row: TodayRow, version: 'full' | 'tiny' = 'full') {
    if (!row.occurrence || (row.occurrence.status !== 'expected' && row.occurrence.status !== 'unknown')) return;
    const previous = { ...row.occurrence };
    const completed: OccurrenceRecord = completeOccurrence(previous, { primary: row.domain, secondary: row.secondaryDomain, primaryShare: row.primaryShare }, version, row.tinyVersion, new Date().toISOString());
    await occurrencesRepository.update(completed);
    await successHaptic();
    setRows(current => current.map(item => item.id === row.id ? { ...item, occurrence: completed } : item));
    setUndo({ occurrence: previous });
    const completedCount = rows.filter(item => item.occurrence?.status === 'completed').length + 1;
    if (completedCount > 0 && completedCount % 5 === 0) setMilestone(true);
    setTimeout(() => setUndo(null), 5000);
  }

  async function undoCompletion() {
    if (!undo) return;
    await occurrencesRepository.update(undo.occurrence);
    setUndo(null);
    await load();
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
    setOverflowOpen(false);
    await load();
  }

  const { allDone, completed: completedCount, scheduled: scheduledCount } = summarizeToday(rows.map(row => row.occurrence?.status ?? null));
  const nextHabit = rows.find(row => row.occurrence?.status === 'expected' || row.occurrence?.status === 'unknown');
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning.' : hour < 18 ? 'Good afternoon.' : 'Good evening.';
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date());

  return (
    <Screen scroll={false}>
      <Animated.View entering={FadeInDown.duration(DURATION.enter)} style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_500Medium', textTransform: 'uppercase' }}>Today · {date}</Text>
          <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginTop: 16 }}>{greeting}</Text>
        </View>
        <Pressable
          accessibilityLabel="Open daily actions menu"
          onPress={() => setOverflowOpen(value => !value)}
          style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface, marginRight: 8 }}
        >
          <PrototypeIcon name="more" size={24} color={COLORS.text} />
        </Pressable>
        <Pressable
          accessibilityLabel="Open settings"
          onPress={() => router.push('/(tabs)/settings')}
          style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface }}
        >
          <PrototypeIcon name="settings" size={22} color={COLORS.text} />
        </Pressable>
      </Animated.View>
      {overflowOpen ? (
        <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 8, marginBottom: 12 }}>
          {[
            { label: 'Rest day', action: () => void markRestDay() },
            { label: 'Log a note', action: () => { setOverflowOpen(false); setQuickLogOpen(true); } },
            { label: 'Manage habits', action: () => router.push('/(tabs)/habits') },
          ].map(item => (
            <Pressable
              key={item.label}
              accessibilityLabel={item.label}
              onPress={item.action}
              style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: RADII.control }}
            >
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {!loading && !error && nextHabit ? <HabitRow row={nextHabit} onComplete={complete} featured /> : null}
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
        <Animated.View entering={FadeInDown.delay(CONTENT_STAGGER * 2).duration(DURATION.enter)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, padding: 16, marginBottom: 12 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Done today</Text>
          <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 20 }}>{completedCount} <Text style={{ color: COLORS.muted }}>/ {scheduledCount}</Text></Text>
        </Animated.View>
      ) : null}
      <Pressable
        accessibilityLabel={readingOpen ? 'Close optional daily reading' : 'Open optional daily reading'}
        accessibilityState={{ expanded: readingOpen }}
        onPress={() => setReadingOpen(value => !value)}
        style={{ minHeight: 48, borderRadius: RADII.control, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginBottom: 12 }}
      >
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>Optional daily reading</Text>
        <PrototypeIcon name="down" size={18} color={COLORS.muted} />
      </Pressable>
      {readingOpen ? (
        <View style={{ borderRadius: RADII.control, backgroundColor: COLORS.surface2, padding: 14, marginBottom: 12 }}>
          <Text style={{ color: COLORS.text, lineHeight: 22 }}>“The obstacle in the path becomes the path.”</Text>
        </View>
      ) : null}
      {loading ? (
        <View style={{ gap: 10 }}>
          {[1, 2, 3].map(item => <View key={item} style={{ height: 72, borderRadius: RADII.card, backgroundColor: COLORS.surface }} />)}
        </View>
      ) : error ? (
        <EmptyState title={error} action="Retry" onAction={() => void load()} />
      ) : rows.length === 0 ? (
        <EmptyState title="Start with one small action." action="Add a habit" onAction={() => router.push('/habit-create')} />
      ) : allDone ? (
        <View style={{ flex: 1 }}>
          <EmptyState title="Day complete. Rest is part of discipline." />
          <FlashList
            data={rows}
            keyExtractor={item => item.id}
            renderItem={({ item, index }) => <MotionItem index={index}><HabitRow row={item} onComplete={complete} /></MotionItem>}
          />
        </View>
      ) : (
        <FlashList
          data={rows.filter(row => row.id !== nextHabit?.id)}
          keyExtractor={item => item.id}
          renderItem={({ item, index }) => <MotionItem index={index}><HabitRow row={item} onComplete={complete} /></MotionItem>}
        />
      )}
      {undo ? <Toast message="Habit completed." action="Undo" onAction={() => void undoCompletion()} /> : null}
      <QuickLogSheet visible={quickLogOpen} onClose={() => setQuickLogOpen(false)} />
      {milestone ? (
        <View
          accessibilityRole="alert"
          style={{ position: 'absolute', left: 24, right: 24, top: 180, bottom: 180, borderRadius: 24, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.accent }}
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
