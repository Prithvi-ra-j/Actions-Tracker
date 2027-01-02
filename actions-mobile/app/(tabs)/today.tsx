import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, BackHandler, useWindowDimensions, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import Animated, { FadeInDown, LinearTransition, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COPY, scheduledCompletion } from '../../src/copy';
import { COLORS } from '../../src/theme/colors';
import { AppText as Text } from '../../src/ui/AppText';
import { DURATION, SPRING } from '../../src/theme/motion';
import { RADII } from '../../src/theme/radii';
import { dockContentBottom, SPACE } from '../../src/theme/spacing';
import { addDays, daysBetween, localDateStr, parseLocalDate, subtractDays } from '../../src/core/dateHelpers';
import { checkInStatusLabel } from '../../src/core/habitPresentation';
import { notifyActivityChanged, subscribeToActivityChanges } from '../../src/core/dataEvents';
import { computeTodayMetrics } from '../../src/core/activityMetrics';
import { detectHabitProofSpec, formatHabitProofSummary, HabitProof, HabitProofSpec } from '../../src/core/habitProof';
import {
  CheckInChange, HabitProofContext, completeHabitCheckIn, loadHabitProofContext,
  reopenHabitCheckIn, undoHabitCheckIn,
} from '../../src/db/habitProof';
import { logFunnelEvent } from '../../src/db/funnelLog';
import { recordBackendOp, recordCompletionSignal, recordUndoSignal } from '../../src/core/flightRecorder';
import { ONBOARDING_ARRIVAL_KEY } from '../../src/db/onboardingCommit';
import {
  settingsRepository,
  HabitRecord,
  OccurrenceRecord,
} from '../../src/db/launchRepositories';
import { syncAndSettleHabitOccurrences } from '../../src/db/settleOccurrences';
import { groupRoutineActions, Routine, routineScheduleMeta, routinesRepository, routineWeekProgress, routineWindowRank } from '../../src/db/routinePlanning';
import { ActionScheduleError, changePlannedActions, setActionRestDay, latestScheduleUndo, undoPlannedActions } from '../../src/db/actionSchedule';
import { type DatabaseContext, getDatabase, getDatabaseContext, DEMO_DB_NAME, MAIN_DB_NAME, setActiveDatabase } from '../../src/db/sqlite';
import { useDatabaseContext } from '../../src/ui/useDatabaseContext';
import { seedThirtyDaySampleData } from '../../src/db/sampleData';
import { selectionHaptic, successHaptic } from '../../src/native/haptics';
import { AnimatedCheck } from '../../src/ui/AnimatedCheck';
import { Button } from '../../src/ui/Button';
import { Screen } from '../../src/ui/Screen';
import { Pressable } from '../../src/ui/Pressable';
import { EmptyState } from '../../src/ui/EmptyState';
import { Toast } from '../../src/ui/Toast';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { MotionItem } from '../../src/ui/MotionItem';
import { MotionProgress } from '../../src/ui/MotionProgress';
import { NumberRoll } from '../../src/ui/NumberRoll';
import { Skeleton } from '../../src/ui/Skeleton';
import { HabitProofSheet } from '../../src/ui/HabitProofSheet';
import { ItemActionMenu } from '../../src/ui/ItemActionMenu';

type TodayRow = HabitRecord & { occurrence: OccurrenceRecord | null };
type TodayItem = { kind: 'heading'; id: string; routine: Routine; actions: TodayRow[] }
  | { kind: 'action'; id: string; row: TodayRow; optional?: boolean };
type WeekDot = { date: string; label: string; completed: number; rest: boolean; isToday: boolean };

const LIFETIME_MILESTONES = [1, 5, 10, 25, 50, 100, 365] as const;
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

let nextUndoId = 1;

let swipeHintShown = false;

function HabitRow({ row, onComplete, onUncomplete, featured = false, showSwipeHint = false, onOpenOptions, optionsDisabled = false }: { row: TodayRow; onComplete: (row: TodayRow, version?: 'full' | 'tiny') => void; onUncomplete?: (row: TodayRow) => void; featured?: boolean; showSwipeHint?: boolean; onOpenOptions?: () => void; optionsDisabled?: boolean }) {
  const reduced = useReducedMotion();
  const offset = useSharedValue(0);
  const crossedThreshold = useSharedValue(false);
  const canComplete = row.occurrence?.status === 'expected' || row.occurrence?.status === 'unknown';

  useEffect(() => {
    if (!showSwipeHint || !canComplete || reduced || swipeHintShown) return;
    swipeHintShown = true;
    offset.set(
      withDelay(
        650,
        withSequence(
          withTiming(18, { duration: 240 }),
          withSpring(0, SPRING.gentle),
        ),
      ),
    );
  }, [canComplete, offset, reduced, showSwipeHint]);

  const gesture = Gesture.Pan()
    .activeOffsetX([-8, 8])
    .onUpdate(event => {
      if (!canComplete) return;
      if (event.translationX >= 0) {
        offset.set(Math.min(event.translationX, 116));
        if (offset.get() >= 72 && !crossedThreshold.get()) {
          crossedThreshold.set(true);
          runOnJS(selectionHaptic)();
        } else if (offset.get() < 72 && crossedThreshold.get()) {
          crossedThreshold.set(false);
        }
      } else {
        // Rubber-band resistance on the non-actionable left pull.
        offset.set(-Math.min(Math.abs(event.translationX) * 0.16, 22));
      }
    })
    .onEnd(event => {
      // Velocity flick OR distance threshold completes cleanly (Apple HIG feel).
      if (canComplete && (offset.get() >= 72 || event.velocityX >= 650)) {
        runOnJS(onComplete)(row);
      }
      crossedThreshold.set(false);
      offset.set(withSpring(0, SPRING.gentle));
    });
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));
  const revealStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, Math.min(1, offset.get() / 72)),
    transform: [{ scale: 0.75 + Math.max(0, Math.min(0.3, offset.get() / 260)) }],
  }));

  if (featured) {
    return (
      <Animated.View
        entering={FadeInDown.duration(DURATION.enter)}
        layout={LinearTransition.springify().damping(22).stiffness(240)}
        style={{ backgroundColor: COLORS.cream, borderRadius: RADII.hero, padding: 18, marginBottom: 14, overflow: 'hidden' }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
            <Text variant="fieldLabel" style={{ color: COLORS.creamMuted }}>Next up</Text>
            {row.reminderEnabled !== false && typeof row.reminderTime === 'string' && row.reminderTime ? (
              <Text variant="dataLabel" style={{ color: COLORS.creamMuted }}>{row.reminderTime}</Text>
            ) : null}
          </View>
          {onOpenOptions ? (
            <Pressable
              accessibilityLabel={`Options for ${row.name}`}
              accessibilityRole="button"
              disabled={optionsDisabled}
              haptic="selection"
              pressSize="icon"
              hitSlop={8}
              onPress={onOpenOptions}
              style={{
                width: 34,
                height: 34,
                borderRadius: 17,
                backgroundColor: COLORS.selectedCream,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <PrototypeIcon name="more" size={18} color={COLORS.ink} />
            </Pressable>
          ) : null}
        </View>
        <Pressable accessibilityLabel={`View ${row.name} details`} haptic="selection" onPress={() => router.push(`/habit/${row.id}`)} style={{ minHeight: 48, justifyContent: 'center' }}>
          <Text variant="title" style={{ color: COLORS.ink, marginTop: 12 }}>{row.name}</Text>
          {typeof row.cue === 'string' && row.cue ? <Text variant="bodySmall" style={{ color: COLORS.ink, marginTop: 4 }}>{row.cue}</Text> : null}
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 14, marginHorizontal: -18 }}>
          <View style={{ width: 9, height: 18, borderTopRightRadius: 9, borderBottomRightRadius: 9, backgroundColor: COLORS.bg }} />
          <View style={{ flex: 1, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: COLORS.creamMuted, opacity: 0.42 }} />
          <View style={{ width: 9, height: 18, borderTopLeftRadius: 9, borderBottomLeftRadius: 9, backgroundColor: COLORS.bg }} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable accessibilityLabel={`Mark ${row.name} complete`} trackId="today.next_up.done" onPress={() => onComplete(row)} style={{ flex: 1, minHeight: 48, padding: SPACE.xs, borderRadius: RADII.control, backgroundColor: COLORS.darkButton, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <PrototypeIcon name="check" size={18} color={COLORS.cream} />
            <Text variant="button" style={{ color: COLORS.cream, flexShrink: 1, textAlign: 'center' }}>Mark complete</Text>
          </Pressable>
          {row.tinyVersion ? <Pressable accessibilityLabel={`Complete tiny version of ${row.name}`} trackId="today.next_up.tiny" onPress={() => onComplete(row, 'tiny')} style={{ flex: 1, minHeight: 48, padding: SPACE.xs, borderRadius: RADII.control, borderWidth: 1, borderColor: COLORS.creamMuted, alignItems: 'center', justifyContent: 'center' }}><Text variant="button" style={{ color: COLORS.ink, textAlign: 'center' }}>Tiny version</Text></Pressable> : null}
        </View>
        {typeof row.tinyVersion === 'string' && row.tinyVersion ? <Text variant="bodyLarge" style={{ color: COLORS.creamMuted, marginTop: 11 }}>{`Tiny · ${row.tinyVersion}`}</Text> : null}
      </Animated.View>
    );
  }

  const isOffSchedule = !row.occurrence;
  return (
    <View style={{ marginBottom: 10, borderRadius: RADII.card, backgroundColor: COLORS.accentSoft, overflow: 'hidden', opacity: isOffSchedule ? 0.58 : 1 }}>
      <Animated.View
        pointerEvents="none"
        style={[
          revealStyle,
          { position: 'absolute', left: 20, top: 0, bottom: 0, justifyContent: 'center' },
        ]}
      >
        <PrototypeIcon name="check" size={20} color={COLORS.accent} />
      </Animated.View>
      <GestureDetector gesture={gesture}>
        <Animated.View style={[animatedStyle, {
          minHeight: 72,
          borderRadius: RADII.card,
          backgroundColor: COLORS.surface,
          borderWidth: 1,
          borderColor: COLORS.border,
          flexDirection: 'row',
          alignItems: 'center',
          padding: 16,
        }]}>
          <Pressable accessibilityLabel={`View ${row.name} details`} onPress={() => router.push(`/habit/${row.id}`)} style={{ flex: 1, minHeight: 48, justifyContent: 'center' }}>
            <Text variant="itemTitle" style={{ color: COLORS.text }}>{row.name}</Text>
            <Text variant="body" style={{ color: COLORS.muted, marginTop: 4 }}>
              {(row.occurrence?.status === 'completed' ? formatHabitProofSummary(row.occurrence.proof) : null)
                ?? checkInStatusLabel(row.occurrence)}
            </Text>
          </Pressable>
          {canComplete ? (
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
              <AnimatedCheck size={20} color={COLORS.ink} />
            </Pressable>
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export default function TodayScreen() {
  const context = useDatabaseContext();
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [demoToast, setDemoToast] = useState<string | null>(null);

  async function loadDemoData() {
    if (!__DEV__ || seedingDemo) return;
    setSeedingDemo(true);
    try {
      if (context.name === DEMO_DB_NAME) {
        await setActiveDatabase(MAIN_DB_NAME);
        setDemoToast('Returned to your real data.');
      } else {
        await seedThirtyDaySampleData();
        setDemoToast('Opened your demo database.');
      }
    } catch {
      setDemoToast('Could not switch demo database.');
    } finally {
      setSeedingDemo(false);
    }
  }

  return <TodayContent key={context.generation} context={context} seedingDemo={seedingDemo}
    demoToast={demoToast} clearDemoToast={() => setDemoToast(null)} loadDemoData={loadDemoData} />;
}

function TodayContent({ context, seedingDemo, demoToast, clearDemoToast, loadDemoData }: {
  context: DatabaseContext;
  seedingDemo: boolean;
  demoToast: string | null;
  clearDemoToast: () => void;
  loadDemoData: () => Promise<void>;
}) {
  const { width, fontScale } = useWindowDimensions();
  const [rows, setRows] = useState<TodayRow[]>([]);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [goalsByAction, setGoalsByAction] = useState<Map<string, string[]>>(() => new Map());
  const [routineWeek, setRoutineWeek] = useState<{ occurrences: OccurrenceRecord[]; restDates: ReadonlySet<string> } | null>(null);
  const [localTime, setLocalTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [recentOpenRows, setRecentOpenRows] = useState<{ habit: HabitRecord; occurrence: OccurrenceRecord; dayLabel: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{
    id: number; message: string; change: CheckInChange;
  } | null>(null);
  const [startedRoutine, setStartedRoutine] = useState<{ id: string; day: string } | null>(null);
  const [planOptionsId, setPlanOptionsId] = useState<string | null>(null);
  const [scheduleBusy, setScheduleBusy] = useState(false);
  const schedulePending = useRef(false);
  const [checkInError, setCheckInError] = useState<string | null>(null);
  const checkInsPending = useRef(new Set<string>());
  const listRef = useRef<FlashListRef<TodayItem>>(null);
  const loadRequest = useRef(0);
  const [milestone, setMilestone] = useState<number | null>(null);
  const [lifetimeCompleted, setLifetimeCompleted] = useState(0);
  const [weekDots, setWeekDots] = useState<WeekDot[]>([]);
  const [arrivalNotice, setArrivalNotice] = useState<string | null>(null);
  const [welcomeBackDay, setWelcomeBackDay] = useState<string | null>(null);
  const [restDay, setRestDay] = useState(false);
  const [restReason, setRestReason] = useState<string | null>(null);
  const inDemoDb = context.name === DEMO_DB_NAME;
  const [pendingProof, setPendingProof] = useState<{
    habit: HabitRecord;
    occurrence: OccurrenceRecord;
    version: 'full' | 'tiny';
    spec: HabitProofSpec;
    context: HabitProofContext | null;
    dayLabel?: string;
  } | null>(null);
  const seenMilestonesRef = useRef<Set<number>>(new Set());

  const load = useCallback(async () => {
    if (context !== getDatabaseContext()) return;
    const request = ++loadRequest.current;
    setLoading(true);
    setError(null);
    try {
      const today = localDateStr();
      const yesterday = subtractDays(today, 1);
      const twoDaysAgo = subtractDays(today, 2);
      const db = await getDatabase(context.name);
      const { habits, occurrences: refreshed, restDates } = await syncAndSettleHabitOccurrences(today, db, true);
      const [lastActive, arrival, reasonRecord, savedRoutines, lifetime, goalLinks] = await Promise.all([
        settingsRepository.read(db, 'lastActiveDate'),
        settingsRepository.read(db, ONBOARDING_ARRIVAL_KEY),
        settingsRepository.read(db, `restReason:${today}`),
        routinesRepository.readAll(db),
        db.getFirstAsync<{ total: number }>("SELECT count(*) AS total FROM habitOccurrences WHERE status = 'completed'"),
        db.getAllAsync<{ actionId: string; title: string }>(`
          SELECT link.targetId AS actionId, json_extract(goal.data, '$.title') AS title
          FROM relations link JOIN goals goal ON goal.id = link.sourceId
          WHERE link.type = 'goal_action' AND (goal.status IS NULL OR goal.status <> 'archived')
          ORDER BY goal.id
        `).catch(() => []),
      ]);
      if (request !== loadRequest.current || context !== getDatabaseContext()) return;
      const returning = typeof lastActive?.value === 'string'
        && parseLocalDate(lastActive.value) !== null
        && daysBetween(lastActive.value, today) > 1;
      setWelcomeBackDay(current => returning || current === today ? today : null);
      if (lastActive?.value !== today) await settingsRepository.write(db, { id: 'lastActiveDate', key: 'lastActiveDate', value: today });
      if (request !== loadRequest.current || context !== getDatabaseContext()) return;
      setRoutines(savedRoutines);
      const goalTitles = new Map<string, string[]>();
      for (const { actionId, title } of goalLinks) {
        if (!title) continue;
        const titles = goalTitles.get(actionId) ?? [];
        titles.push(title);
        goalTitles.set(actionId, titles);
      }
      setGoalsByAction(goalTitles);
      setRoutineWeek({ occurrences: refreshed.filter(item => item.scheduledFor.slice(0, 10) >= subtractDays(today, 6)), restDates });
      if (arrival?.value === 'logged' || arrival?.value === 'ready') {
        setArrivalNotice(arrival.value === 'logged' ? COPY.todayCopy.arrivedLogged : COPY.todayCopy.arrivedReady);
        void settingsRepository.remove(db, ONBOARDING_ARRIVAL_KEY).catch(() => undefined);
      }
      setRestReason(typeof reasonRecord?.value === 'string' ? reasonRecord.value : null);
      setRestDay(restDates.has(today));
      setLifetimeCompleted(lifetime?.total ?? 0);
      const occurrencesByDate = new Map<string, Map<string, OccurrenceRecord>>();
      const completionsByDate = new Map<string, number>();
      for (const item of refreshed) {
        let occurrences = occurrencesByDate.get(item.scheduledFor);
        if (!occurrences) {
          occurrences = new Map();
          occurrencesByDate.set(item.scheduledFor, occurrences);
        }
        if (!occurrences.has(item.habitId)) occurrences.set(item.habitId, item);
        if (item.status === 'completed') completionsByDate.set(item.scheduledFor, (completionsByDate.get(item.scheduledFor) ?? 0) + 1);
      }
      const ribbon: WeekDot[] = [];
      for (let i = 6; i >= 0; i -= 1) {
        const d = subtractDays(today, i);
        const weekday = parseLocalDate(d)?.getDay() ?? 0;
        ribbon.push({
          date: d,
          label: DAY_LETTERS[weekday] ?? '',
          completed: completionsByDate.get(d) ?? 0,
          rest: restDates.has(d),
          isToday: d === today,
        });
      }
      setWeekDots(ribbon);
      const activeHabits = habits.filter(habit => habit.status === 'active');
      setRows(activeHabits.map(habit => ({
        ...habit,
        occurrence: occurrencesByDate.get(today)?.get(habit.id) ?? null,
      })).filter(row => !row.oneOffDate || row.occurrence));
      const recent: { habit: HabitRecord; occurrence: OccurrenceRecord; dayLabel: string }[] = [];
      for (const habit of activeHabits) {
        for (const [date, label] of [[yesterday, 'Yesterday'], [twoDaysAgo, '2 days ago']] as const) {
          const occ = occurrencesByDate.get(date)?.get(habit.id);
          if (occ && (occ.status === 'expected' || occ.status === 'unknown')) {
            recent.push({ habit, occurrence: occ, dayLabel: label });
          }
        }
      }
      setRecentOpenRows(recent);
    } catch (caught) {
      recordBackendOp('load_today', 0, false, caught instanceof Error ? caught.message : undefined);
      if (request === loadRequest.current) setError('Could not load Today. Try again.');
    } finally {
      if (request === loadRequest.current) setLoading(false);
    }
  }, [context]);

  useFocusEffect(useCallback(() => {
    void load();
    let day = localDateStr();
    const checkDate = () => {
      setLocalTime(new Date().toTimeString().slice(0, 5));
      const current = localDateStr();
      if (current === day) return;
      day = current;
      setPendingProof(null);
      setUndo(null);
      setPlanOptionsId(null);
      void load();
    };
    const unsubscribe = subscribeToActivityChanges(() => { void load(); });
    const resume = AppState.addEventListener('change', state => {
      if (state === 'active') checkDate();
    });
    const timer = setInterval(checkDate, 30_000);
    return () => {
      clearInterval(timer);
      resume.remove();
      unsubscribe();
    };
  }, [load, setPendingProof, setPlanOptionsId, setUndo]));

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (milestone !== null) {
        setMilestone(null);
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [milestone, setMilestone]));

  async function finalizeCompletion(
    habit: HabitRecord,
    occurrence: OccurrenceRecord,
    version: 'full' | 'tiny',
    proof?: HabitProof,
    dayLabel?: string,
  ) {
    if (checkInsPending.current.has(occurrence.id)) return;
    checkInsPending.current.add(occurrence.id);
    setCheckInError(null);
    let change: CheckInChange | null;
    try {
      change = await completeHabitCheckIn(habit, occurrence.id, version, proof);
    } catch {
      setCheckInError('Could not save the check-in. Try again.');
      return;
    } finally {
      checkInsPending.current.delete(occurrence.id);
    }
    if (proof) setPendingProof(null);
    if (!change) return;
    const completed = change.after;
    void successHaptic();

    const proofSummary = formatHabitProofSummary(completed.proof);
    if (dayLabel) {
      setRecentOpenRows(current => current.filter(item => item.occurrence.id !== occurrence.id));
      setUndo({
        id: nextUndoId++,
        message: proofSummary
          ? `Logged for ${dayLabel.toLowerCase()} · ${proofSummary}`
          : `Logged for ${dayLabel.toLowerCase()}.`,
        change,
      });
      return;
    }

    const today = localDateStr();
    const nextLifetime = lifetimeCompleted + 1;
    setLifetimeCompleted(count => count + 1);
    setWeekDots(current => current.map(dot => dot.date === today ? { ...dot, completed: dot.completed + 1 } : dot));
    setRows(current => current.map(item => item.id === habit.id ? { ...item, occurrence: completed } : item));
    setUndo({
      id: nextUndoId++,
      message: proofSummary
        ? `${proofSummary}`
        : version === 'tiny' ? 'Tiny version logged.' : 'Action completed.',
      change,
    });
    void logFunnelEvent(version === 'tiny' ? 'tiny_completed' : 'habit_completed');
    recordCompletionSignal();
    if (LIFETIME_MILESTONES.includes(nextLifetime as (typeof LIFETIME_MILESTONES)[number]) && !seenMilestonesRef.current.has(nextLifetime)) {
      seenMilestonesRef.current.add(nextLifetime);
      setMilestone(nextLifetime);
      void logFunnelEvent('milestone_reached', String(nextLifetime));
    }
  }

  async function complete(row: TodayRow, version: 'full' | 'tiny' = 'full') {
    if (!row.occurrence || (row.occurrence.status !== 'expected' && row.occurrence.status !== 'unknown')) return;
    const spec = detectHabitProofSpec(row.name, row.cue);
    if (spec.kind !== 'simple') {
      const context = await loadHabitProofContext(row.id).catch(() => null);
      setPendingProof({ habit: row, occurrence: row.occurrence, version, spec, context });
      return;
    }
    await finalizeCompletion(row, row.occurrence, version);
  }

  async function uncomplete(row: TodayRow) {
    if (!row.occurrence || row.occurrence.status !== 'completed') return;
    let change: CheckInChange | null;
    setCheckInError(null);
    try {
      change = await reopenHabitCheckIn(row.occurrence.id);
    } catch {
      setCheckInError('Could not reopen the check-in. Try again.');
      return;
    }
    if (!change) return;
    const updated = change.after;
    const today = localDateStr();
    setLifetimeCompleted(current => Math.max(0, current - 1));
    setWeekDots(current => current.map(dot => dot.date === today ? { ...dot, completed: Math.max(0, dot.completed - 1) } : dot));
    setRows(current => current.map(item => item.id === row.id ? { ...item, occurrence: updated } : item));
    setUndo({ id: nextUndoId++, message: 'Marked incomplete.', change });
    void logFunnelEvent('undo_tapped');
    recordUndoSignal('today_row_uncheck');
  }

  async function undoCompletion() {
    if (!undo || schedulePending.current) return;
    schedulePending.current = true;
    setScheduleBusy(true);
    try {
      const result = await undoHabitCheckIn(undo.change);
      if (!result) setCheckInError('This action already changed.');
      void logFunnelEvent('undo_tapped');
      recordUndoSignal('today_toast_undo');
      setUndo(current => current?.id === undo.id ? null : current);
      await load();
    } catch {
      setCheckInError('Could not undo the change. Try again.');
    } finally {
      schedulePending.current = false;
      setScheduleBusy(false);
    }
  }

  async function completeRecent(entry: { habit: HabitRecord; occurrence: OccurrenceRecord; dayLabel: string }) {
    const spec = detectHabitProofSpec(entry.habit.name, entry.habit.cue);
    if (spec.kind !== 'simple') {
      const context = await loadHabitProofContext(entry.habit.id).catch(() => null);
      setPendingProof({
        habit: entry.habit,
        occurrence: entry.occurrence,
        version: 'full',
        spec,
        context,
        dayLabel: entry.dayLabel,
      });
      return;
    }
    await finalizeCompletion(entry.habit, entry.occurrence, 'full', undefined, entry.dayLabel);
  }

  async function markRestDay() {
    try {
      await setActionRestDay(localDateStr(), true);
    } catch {
      setCheckInError('Could not save the rest day. Try again.');
      return;
    }
    await selectionHaptic();
    void logFunnelEvent('rest_day_tapped');
    await load();
  }

  async function saveRestReason(reason: string) {
    const today = localDateStr();
    setRestReason(reason);
    await settingsRepository.create({ id: `restReason:${today}`, key: `restReason:${today}`, value: reason });
    await selectionHaptic();
  }

  async function endRestDay() {
    try {
      await setActionRestDay(localDateStr(), false);
    } catch {
      setCheckInError('Could not end the rest day. Try again.');
      return;
    }
    setRestReason(null);
    await selectionHaptic();
    await load();
  }

  async function changeTodayPlan(ids: readonly string[], change: 'skip' | { moveTo: string }) {
    if (schedulePending.current) return;
    schedulePending.current = true;
    setScheduleBusy(true);
    setCheckInError(null);
    try {
      const changes = await changePlannedActions(ids, change, { todayOnly: todayStr });
      if (changes.length > 0) {
        setPlanOptionsId(null);
        void selectionHaptic();
      } else {
        setCheckInError('This check-in is no longer available to change.');
      }
      await load();
    } catch (caught) {
      setCheckInError(caught instanceof ActionScheduleError ? caught.message : 'Could not update the plan. Try again.');
    } finally {
      schedulePending.current = false;
      setScheduleBusy(false);
    }
  }

  const todayStr = localDateStr();
  const todayOccurrences = rows.flatMap(row => (row.occurrence ? [row.occurrence] : []));
  const { allDone, completedCount, scheduledCount, nextHabit: nextScheduled, openScheduled } = computeTodayMetrics(
    rows,
    todayOccurrences,
    todayStr,
    restDay,
  );
  const weeklyProgress = new Map(routines.map(routine => [
    routine.id, routineWeek ? routineWeekProgress(routine, routineWeek.occurrences, todayStr, routineWeek.restDates) : null,
  ]));
  const priorityFor = (routine: Routine) => {
    if (startedRoutine?.day === todayStr && startedRoutine.id === routine.id) return -1;
    const progress = weeklyProgress.get(routine.id);
    return progress && progress.completed >= progress.target ? 4 : routineWindowRank(routine, localTime);
  };
  const orderedRoutines = [...routines].sort((a, b) => priorityFor(a) - priorityFor(b));
  const { groups, remaining } = groupRoutineActions(!loading && !error ? rows : [], orderedRoutines, todayStr);
  const windowPriority = new Map<string, number>();
  for (const { routine, actions } of groups) {
    const rank = priorityFor(routine);
    for (const action of actions) windowPriority.set(action.id, rank);
  }
  const prioritized = openScheduled.reduce<typeof nextScheduled>((best, row) =>
    !best || (windowPriority.get(row.id) ?? 1) < (windowPriority.get(best.id) ?? 1) ? row : best, nextScheduled);
  const selectedGroup = startedRoutine?.day === todayStr ? groups.find(group => group.routine.id === startedRoutine.id) : undefined;
  const openById = new Map(openScheduled.map(row => [row.id, row]));
  const openRoutineActions = selectedGroup?.actions.flatMap(row => {
    const open = openById.get(row.id);
    return open ? [open] : [];
  });
  const nextRoutineAction = openRoutineActions?.find(row => !selectedGroup?.routine.optionalActionIds?.includes(row.id)) ?? openRoutineActions?.[0];
  const nextHabit = restDay ? undefined : nextRoutineAction ?? prioritized;
  const nextOccurrence = nextHabit?.occurrence;
  const nextGoals = nextHabit ? goalsByAction.get(nextHabit.id) : undefined;
  const scheduleUndo = latestScheduleUndo(rows.flatMap(row => row.occurrence ? [row.occurrence] : []), todayStr);

  async function undoSchedule() {
    if (schedulePending.current) return;
    schedulePending.current = true;
    setScheduleBusy(true);
    setCheckInError(null);
    try {
      if (await undoPlannedActions(scheduleUndo)) notifyActivityChanged();
      else setCheckInError('This check-in has already changed.');
      await load();
    } catch {
      setCheckInError('Could not undo the schedule change. Try again.');
    } finally {
      schedulePending.current = false;
      setScheduleBusy(false);
    }
  }

  const planOptionsOpen = nextOccurrence?.id === planOptionsId;
  const hour = new Date().getHours();
  const isEvening = hour >= 18;
  const date = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: '2-digit', month: 'short' }).format(new Date());

  const listHeader = (
    <View>
      <Animated.View entering={FadeInDown.duration(DURATION.enter)} style={{ marginBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text variant="screenTitle" accessibilityRole="header">{COPY.today}</Text>
            <Text variant="caption" style={{ color: COLORS.muted }}>{date}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', flexShrink: 1, gap: 8 }}>
            {__DEV__ ? (
              <Pressable
                accessibilityLabel={inDemoDb ? 'Exit demo database' : 'Open demo database'}
                disabled={seedingDemo}
                hitSlop={4}
                onPress={() => void loadDemoData()}
                style={{
                  minHeight: 34,
                  paddingHorizontal: 10,
                  borderRadius: RADII.pill,
                  backgroundColor: inDemoDb ? COLORS.accentSoft : COLORS.surface,
                  borderWidth: 1,
                  borderColor: inDemoDb ? COLORS.accentBorder : COLORS.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: seedingDemo ? 0.6 : 1,
                }}
              >
                <Text variant="caption" style={{ color: inDemoDb ? COLORS.accent : COLORS.muted }}>
                  {seedingDemo ? 'Loading…' : inDemoDb ? 'Exit demo' : 'Demo'}
                </Text>
              </Pressable>
            ) : null}
            {!loading && !error && !restDay && scheduledCount > 0 ? (
              <View
                accessible
                accessibilityLabel={scheduledCompletion(completedCount, scheduledCount).full}
                style={{
                  minHeight: 34,
                  paddingHorizontal: 12,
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
                <Text variant="dataLabel" style={{ color: COLORS.text }}>
                  {completedCount}<Text style={{ color: COLORS.muted }}> / {scheduledCount}</Text>
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Animated.View>
      {!loading && !error && nextHabit && nextOccurrence ? (
        <>
        {nextGoals?.length ? (
          <Text variant="bodySmall" style={{ color: COLORS.muted, marginBottom: SPACE.xs }}>
            Goal: {nextGoals[0]}{nextGoals.length > 1 ? ` and ${nextGoals.length - 1} more` : ''}
          </Text>
        ) : null}
        <HabitRow
          row={nextHabit}
          onComplete={complete}
          onUncomplete={uncomplete}
          featured
          optionsDisabled={scheduleBusy}
          onOpenOptions={() => setPlanOptionsId(nextOccurrence.id)}
        />
        </>
      ) : null}
      {!loading && !error && scheduleUndo.length ? <Button label="Undo schedule change" secondary disabled={scheduleBusy} onPress={() => void undoSchedule()} style={{ marginBottom: SPACE.sm }} /> : null}
      {!loading && !error && !restDay && !allDone && !nextHabit && todayOccurrences.length > 0 ? (
        <Text variant="body" accessibilityLiveRegion="polite" style={{ color: COLORS.muted, marginBottom: SPACE.sm }}>
          {COPY.todayCopy.noOpen}
        </Text>
      ) : null}
      {selectedGroup && !restDay ? <View style={{ gap: SPACE.xs }}>
        <Text variant="body" style={{ color: COLORS.muted }}>
          {nextRoutineAction ? selectedGroup.routine.title : 'No open steps in ' + selectedGroup.routine.title}
          {nextRoutineAction && selectedGroup.routine.optionalActionIds?.includes(nextRoutineAction.id) ? ' · Optional step' : ''}
        </Text>
        <Button label="Finish routine for now" secondary onPress={() => setStartedRoutine(null)} />
      </View> : null}
      {!loading && arrivalNotice ? (
        <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.accentBorder, padding: 14, marginBottom: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <Text variant="body" style={{ color: COLORS.text, flex: 1 }}>{arrivalNotice}</Text>
          <Pressable accessibilityLabel="Dismiss welcome note" pressSize="icon" onPress={() => setArrivalNotice(null)} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
            <PrototypeIcon name="close" size={14} color={COLORS.muted} />
          </Pressable>
        </View>
      ) : null}
      {!loading && !error && welcomeBackDay === todayStr && nextHabit ? (
        <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 14, marginBottom: 12 }}>
          <Text variant="itemTitle" style={{ color: COLORS.text }}>Welcome back.</Text>
          <Text variant="body" style={{ color: COLORS.muted, marginTop: 4 }}>Start with the check-in above. Earlier days can stay as they are.</Text>
        </View>
      ) : null}
      {!loading && restDay ? (
        <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <PrototypeIcon name="rest" size={16} color={COLORS.cream} />
              <Text variant="itemTitle">{COPY.todayCopy.restDay}</Text>
            </View>
            <Pressable
              accessibilityLabel="End rest day"
              onPress={() => void endRestDay()}
              style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.creamMuted, backgroundColor: COLORS.surface2 }}
            >
              <Text variant="caption" style={{ color: COLORS.cream }}>End rest day</Text>
            </Pressable>
          </View>
          <Text variant="body" style={{ color: COLORS.muted, marginTop: 6 }}>Planned actions are excused today.</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {COPY.restReasons.map(reason => {
              const selected = restReason === reason;
              return (
                <Pressable
                  key={reason}
                  accessibilityLabel={`Rest reason ${reason}`}
                  accessibilityState={{ selected }}
                  onPress={() => void saveRestReason(reason)}
                  style={{
                    minHeight: 34,
                    paddingHorizontal: 11,
                    borderRadius: RADII.pill,
                    borderWidth: 1,
                    borderColor: selected ? COLORS.cream : COLORS.border,
                    backgroundColor: selected ? COLORS.selectedSurface : 'transparent',
                    justifyContent: 'center',
                  }}
                >
                  <Text variant="caption" style={{ color: selected ? COLORS.cream : COLORS.muted }}>{reason}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}
      {!loading && !error && rows.length > 0 ? (
        <View style={{ marginBottom: 14 }}>
          {restDay ? (
            <MotionProgress progress={0} color={COLORS.creamMuted} style={{ opacity: 0.45 }} />
          ) : (
            <MotionProgress progress={scheduledCount > 0 ? completedCount / scheduledCount : 0} color={allDone ? COLORS.accent : COLORS.cream} />
          )}
          <View style={{ alignItems: 'center', gap: 12, marginTop: 14 }}>
            {weekDots.length === 7 ? (
              <View
                accessible
                accessibilityLabel={`Last 7 days: ${weekDots.filter(dot => dot.completed > 0).length} active, ${weekDots.filter(dot => dot.rest).length} rest`}
                style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20, width: '100%' }}
              >
                {weekDots.map(dot => (
                  <View key={dot.date} style={{ alignItems: 'center', gap: 5, minWidth: 20 }}>
                    <View
                      style={{
                        width: 9,
                        height: 9,
                        borderRadius: 4.5,
                        backgroundColor: dot.completed > 0 ? COLORS.accent : dot.rest ? COLORS.surface2 : COLORS.border,
                        borderWidth: dot.rest ? 1 : dot.isToday && dot.completed === 0 ? 1 : 0,
                        borderStyle: dot.rest ? 'dashed' : 'solid',
                        borderColor: dot.rest ? COLORS.creamMuted : dot.isToday ? COLORS.cream : 'transparent',
                      }}
                    />
                    <Text variant="dataLabel" style={{ color: dot.isToday ? COLORS.text : COLORS.muted }}>
                      {dot.label}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
            {!restDay && !allDone ? (
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                {isEvening && openScheduled.length > 0 ? (
                  <Pressable accessibilityLabel="Move remaining check-ins to tomorrow" disabled={scheduleBusy} hitSlop={4} onPress={() => {
                    void changeTodayPlan(openScheduled.map(row => row.occurrence.id), { moveTo: addDays(todayStr, 1) });
                  }} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface }}>
                    <Text variant="chip" style={{ color: COLORS.cream }}>Close day</Text>
                  </Pressable>
                ) : null}
                <Pressable accessibilityLabel="Take a rest day" hitSlop={4} onPress={() => void markRestDay()} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface }}>
                  <Text variant="caption" style={{ color: COLORS.text }}>Rest day</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </View>
      ) : null}
      {!loading && !error && allDone && !restDay ? (
        <View style={{ marginBottom: 12, borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.accentBorder, backgroundColor: COLORS.surface, padding: 16 }}>
          <Text variant="title" accessibilityLiveRegion="polite" style={{ color: COLORS.text }}>
            {COPY.todayCopy.allDone}
          </Text>
        </View>
      ) : null}
    </View>
  );

  const listData: TodayItem[] = [
    ...groups.flatMap(({ routine, actions }) => [
      { kind: 'heading' as const, id: routine.id, routine, actions },
      ...actions.filter(row => row.id !== nextHabit?.id).map(row => ({
        kind: 'action' as const, id: row.id, row, optional: routine.optionalActionIds?.includes(row.id),
      })),
    ]),
    ...remaining.filter(row => row.id !== nextHabit?.id).map(row => ({ kind: 'action' as const, id: row.id, row, optional: false })),
  ];

  return (
    <Screen scroll={false}>
      <View style={{ flex: 1 }}>
        <FlashList
          ref={listRef}
          data={listData}
          keyExtractor={item => item.kind + ':' + item.id}
          getItemType={item => item.kind}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            loading ? (
              <View style={{ gap: 10 }}>
                <Skeleton height={156} borderRadius={RADII.hero} />
                <Skeleton height={72} />
                <Skeleton height={72} />
              </View>
            ) : error ? (
              <EmptyState title={error} action="Retry" onAction={() => void load()} />
            ) : rows.length === 0 && !restDay && todayOccurrences.length === 0 ? (
              <EmptyState title={COPY.todayCopy.notScheduled} action="Add action" onAction={() => router.push('/habit-create')} />
            ) : null
          }
          ListFooterComponent={
            !loading && !error && recentOpenRows.length > 0 ? (
              <View style={{ marginTop: 18 }}>
                <Text variant="fieldLabel" style={{ color: COLORS.muted, marginBottom: 10 }}>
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
                        <Text variant="itemTitle" style={{ color: COLORS.text }}>{entry.habit.name}</Text>
                        <Text variant="caption" style={{ color: COLORS.muted, marginTop: 3 }}>{entry.dayLabel}</Text>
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
          contentContainerStyle={{ paddingBottom: dockContentBottom(width, fontScale) }}
          renderItem={({ item, index }) => {
            if (item.kind === 'heading') {
              const required = item.actions.filter(row => row.occurrence && row.occurrence.status !== 'excused' && !item.routine.optionalActionIds?.includes(row.id));
              const done = required.filter(row => row.occurrence?.status === 'completed').length;
              const active = selectedGroup?.routine.id === item.id;
              const canStart = !active && !restDay && item.actions.some(row => openById.has(row.id));
              const scheduleMeta = routineScheduleMeta(item.routine);
              const progress = weeklyProgress.get(item.id);
              return <View style={{ gap: SPACE.xs, marginVertical: SPACE.xs }}>
                <Text variant="title" accessibilityRole="header" style={{ color: COLORS.text }}>{item.routine.title}</Text>
                {scheduleMeta || required.length ? (
                  <Text variant="body" style={{ color: COLORS.muted }}>
                    {[scheduleMeta, progress ? `${progress.completed} of ${progress.target} days done this week` : '',
                      required.length ? `${done} of ${required.length} required steps done` : ''].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
                {canStart ? <Button
                  label="Start routine"
                  accessibilityLabel={`Start ${item.routine.title}`}
                  secondary
                  onPress={() => {
                    setStartedRoutine({ id: item.id, day: todayStr });
                    listRef.current?.scrollToOffset({ offset: 0, animated: false });
                  }}
                /> : null}
              </View>;
            }
            return (
              <MotionItem index={index}>
                {item.optional ? <Text variant="caption" style={{ color: COLORS.muted }}>Optional routine step</Text> : null}
                <HabitRow row={item.row} onComplete={complete} onUncomplete={uncomplete} showSwipeHint={index === 0} />
              </MotionItem>
            );
          }}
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
          onDismiss={clearDemoToast}
        />
      ) : null}
      {milestone !== null ? (
        <View
          accessibilityRole="alert"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: COLORS.overlay, alignItems: 'center', justifyContent: 'center', padding: 24, zIndex: 45 }}
        >
          <Animated.View
            entering={FadeInDown.duration(DURATION.enter)}
            style={{ width: '100%', borderRadius: RADII.hero, backgroundColor: COLORS.cream, padding: 24, overflow: 'hidden' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text variant="caption" style={{ color: COLORS.creamMuted }}>Milestone</Text>
              <PrototypeIcon name="milestone" size={20} color={COLORS.ink} />
            </View>
            <NumberRoll value={milestone} variant="numberCompact" style={{ color: COLORS.ink, marginTop: 8 }} />
            <Text variant="sectionTitle" style={{ color: COLORS.ink }}>{milestone === 1 ? 'Action logged' : 'Actions logged'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 18, marginHorizontal: -24 }}>
              <View style={{ width: 10, height: 20, borderTopRightRadius: 10, borderBottomRightRadius: 10, backgroundColor: COLORS.bg }} />
              <View style={{ flex: 1, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: COLORS.creamMuted, opacity: 0.45 }} />
              <View style={{ width: 10, height: 20, borderTopLeftRadius: 10, borderBottomLeftRadius: 10, backgroundColor: COLORS.bg }} />
            </View>
            <Pressable
              accessibilityLabel="Dismiss milestone"
              onPress={() => setMilestone(null)}
              style={{ minHeight: 48, borderRadius: RADII.control, backgroundColor: COLORS.darkButton, alignItems: 'center', justifyContent: 'center' }}
            >
              <Text variant="itemTitle" style={{ color: COLORS.cream }}>Continue</Text>
            </Pressable>
          </Animated.View>
        </View>
      ) : null}
      {checkInError ? <Toast key={checkInError} message={checkInError} onDismiss={() => setCheckInError(null)} /> : null}
      {pendingProof ? (
        <HabitProofSheet
          key={`${pendingProof.occurrence.id}:${pendingProof.version}`}
          visible
          habitName={pendingProof.habit.name}
          spec={pendingProof.spec}
          context={pendingProof.context}
          version={pendingProof.version}
          onConfirm={proof => {
            const pending = pendingProof;
            void finalizeCompletion(pending.habit, pending.occurrence, pending.version, proof, pending.dayLabel);
          }}
          onCancel={() => setPendingProof(null)}
        />
      ) : null}
      {nextHabit && nextOccurrence ? (
        <ItemActionMenu
          open={planOptionsOpen}
          title={nextHabit.name}
          subtitle="Today's check-in"
          onClose={() => setPlanOptionsId(null)}
          actions={[
            {
              label: 'Move to tomorrow',
              description: 'Shift this check-in to tomorrow',
              icon: 'forward',
              onPress: () => { void changeTodayPlan([nextOccurrence.id], { moveTo: addDays(todayStr, 1) }); },
            },
            {
              label: 'Choose another date',
              description: 'Pick a future day on your schedule',
              icon: 'calendar',
              onPress: () => router.push({ pathname: '/habit/[id]', params: { id: nextHabit.id, move: 'date' } }),
            },
            {
              label: 'Skip today',
              description: 'Leave today open with no penalty',
              icon: 'rest',
              onPress: () => { void changeTodayPlan([nextOccurrence.id], 'skip'); },
            },
          ]}
        />
      ) : null}
    </Screen>
  );
}
