import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { Gear, Plus, DotsThree, CaretDown } from 'phosphor-react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { COLORS } from '../../src/theme/colors';
import { SPRING } from '../../src/theme/motion';
import { RADII } from '../../src/theme/radii';
import { localDateStr } from '../../src/core/dateHelpers';
import { createOccurrenceRecord, isHabitDue } from '../../src/core/occurrenceEngine';
import {
  habitsRepository,
  occurrencesRepository,
  settingsRepository,
  logsRepository,
  HabitRecord,
  OccurrenceRecord,
} from '../../src/db/launchRepositories';
import { successHaptic } from '../../src/native/haptics';
import { Screen } from '../../src/ui/Screen';
import { Pressable } from '../../src/ui/Pressable';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';

type TodayRow = HabitRecord & { occurrence: OccurrenceRecord | null };

function HabitRow({ row, onComplete }: { row: TodayRow; onComplete: (row: TodayRow) => void }) {
  const offset = useSharedValue(0);
  const gesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onUpdate(event => {
      if (event.translationX > 0) offset.value = Math.min(event.translationX, 120);
    })
    .onEnd(() => {
      if (offset.value > 72 && row.occurrence?.status !== 'completed') runOnJS(onComplete)(row);
      offset.value = withSpring(0, SPRING);
    });
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View style={[animatedStyle, {
        minHeight: 72,
        marginBottom: 10,
        borderRadius: RADII.card,
        backgroundColor: COLORS.surface,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
      }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontSize: 17, fontWeight: '700' }}>{row.name}</Text>
          <Text style={{ color: COLORS.muted, marginTop: 4 }}>
            {row.occurrence?.status === 'completed' ? 'Completed' : 'Scheduled for today'}
          </Text>
        </View>
        {row.occurrence?.status !== 'completed' ? (
          <Pressable
            accessibilityLabel={`Complete ${row.name}`}
            onPress={() => onComplete(row)}
            style={{
              width: 48,
              height: 48,
              borderRadius: 24,
              borderWidth: 1,
              borderColor: COLORS.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: COLORS.accent }} />
          </Pressable>
        ) : (
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: COLORS.onAccent, fontWeight: '800' }}>OK</Text>
          </View>
        )}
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
  const [levelUp, setLevelUp] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const today = localDateStr();
      const habits = await habitsRepository.getAll();
      const occurrences = await occurrencesRepository.getAll();
      const day = new Date(`${today}T12:00:00`).getDay();
      for (const habit of habits.filter(item => item.status === 'active')) {
        if (!isHabitDue(habit.frequency, day)) continue;
        if (!occurrences.some(item => item.habitId === habit.id && item.scheduledFor === today)) {
          await occurrencesRepository.create(createOccurrenceRecord({
            habitId: habit.id,
            scheduledFor: today,
            status: 'expected',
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

  async function complete(row: TodayRow) {
    if (!row.occurrence || row.occurrence.status === 'completed') return;
    const previous = { ...row.occurrence };
    const completed = { ...previous, status: 'completed' as const, completedAt: new Date().toISOString() };
    await occurrencesRepository.update(completed);
    await successHaptic();
    setRows(current => current.map(item => item.id === row.id ? { ...item, occurrence: completed } : item));
    setUndo({ occurrence: previous });
    const completedCount = rows.filter(item => item.occurrence?.status === 'completed').length + 1;
    if (completedCount > 0 && completedCount % 5 === 0) setLevelUp(true);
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
    for (const row of rows) {
      if (row.occurrence && ['expected', 'unknown'].includes(row.occurrence.status)) {
        await occurrencesRepository.update({ ...row.occurrence, status: 'excused', reason: 'rest_day' });
      }
    }
    setOverflowOpen(false);
    await load();
  }

  async function logNote() {
    const today = localDateStr();
    await logsRepository.create({
      id: `note_${Date.now()}`,
      date: today,
      axis: 'discipline',
      type: 'manual_evidence',
      value: 'Daily note',
    });
    setReadingOpen(false);
    setOverflowOpen(false);
  }

  const allDone = rows.length > 0 && rows.every(row => row.occurrence?.status === 'completed');

  return (
    <Screen scroll={false}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.muted, fontSize: 14 }}>Today</Text>
          <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800' }}>Actions</Text>
        </View>
        <Pressable
          accessibilityLabel="Open daily actions menu"
          onPress={() => setOverflowOpen(value => !value)}
          style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface, marginRight: 8 }}
        >
          <DotsThree size={24} color={COLORS.text} />
        </Pressable>
        <Pressable
          accessibilityLabel="Open settings"
          onPress={() => router.push('/settings')}
          style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface }}
        >
          <Gear size={22} color={COLORS.text} />
        </Pressable>
      </View>
      {overflowOpen ? (
        <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 8, marginBottom: 12 }}>
          {[
            { label: 'Rest day', action: () => void markRestDay() },
            { label: 'Log a note', action: () => void logNote() },
            { label: 'Manage habits', action: () => router.push('/habit-create') },
          ].map(item => (
            <Pressable
              key={item.label}
              accessibilityLabel={item.label}
              onPress={item.action}
              style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: RADII.control }}
            >
              <Text style={{ color: COLORS.text, fontWeight: '600' }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Pressable
        accessibilityLabel={readingOpen ? 'Close optional daily reading' : 'Open optional daily reading'}
        accessibilityState={{ expanded: readingOpen }}
        onPress={() => setReadingOpen(value => !value)}
        style={{ minHeight: 48, borderRadius: RADII.control, backgroundColor: COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginBottom: 12 }}
      >
        <Text style={{ color: COLORS.text, fontWeight: '600' }}>Optional daily reading</Text>
        <CaretDown size={18} color={COLORS.muted} />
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
            renderItem={({ item }) => <HabitRow row={item} onComplete={complete} />}
          />
        </View>
      ) : (
        <FlashList
          data={rows}
          keyExtractor={item => item.id}
          renderItem={({ item }) => <HabitRow row={item} onComplete={complete} />}
        />
      )}
      <Pressable
        accessibilityLabel="Add habit"
        onPress={() => router.push('/habit-create')}
        style={{
          position: 'absolute',
          right: 16,
          bottom: 20,
          width: 56,
          height: 56,
          borderRadius: 28,
          backgroundColor: COLORS.accent,
          alignItems: 'center',
          alignSelf: 'flex-end',
          justifyContent: 'center',
        }}
      >
        <Plus size={26} color={COLORS.onAccent} weight="bold" />
      </Pressable>
      {undo ? <Toast message="Habit completed." action="Undo" onAction={() => void undoCompletion()} /> : null}
      {levelUp ? (
        <View
          accessibilityRole="alert"
          style={{ position: 'absolute', left: 24, right: 24, top: 180, bottom: 180, borderRadius: 24, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: COLORS.accent }}
        >
          <Text style={{ color: COLORS.accent, fontSize: 40, fontWeight: '900' }}>5</Text>
          <Text style={{ color: COLORS.text, fontSize: 22, fontWeight: '800', marginTop: 8 }}>A steady threshold crossed</Text>
          <View style={{ marginTop: 16, width: 160 }}>
            <Pressable
              accessibilityLabel="Dismiss level up"
              onPress={() => setLevelUp(false)}
              style={{ minHeight: 48, borderRadius: RADII.control, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text style={{ color: COLORS.onAccent, fontWeight: '800' }}>Continue</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </Screen>
  );
}
