import Constants, { ExecutionEnvironment } from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { AppState, Platform } from 'react-native';
import { COPY, scheduledCompletion } from '../copy';
import { computeTodayMetrics } from '../core/activityMetrics';
import { subscribeToActivityChanges } from '../core/dataEvents';
import { localDateStr } from '../core/dateHelpers';
import { applyInactivePeriod, createOccurrenceRecord, isActionDue } from '../core/occurrenceEngine';
import { habitsRepository, settingsRepository, type OccurrenceRecord } from '../db/launchRepositories';
import { getDatabase, isUsingDemoDatabase, subscribeToDatabaseChanges, subscribeToMainDatabaseWrites } from '../db/sqlite';

export async function readTodayWidgetSnapshot(now: Date) {
  const date = localDateStr(now);
  const db = await getDatabase();
  const [habits, rows, rest, datedRest] = await Promise.all([
    habitsRepository.readAll(db),
    db.getAllAsync<{ data: string }>('SELECT data FROM habitOccurrences WHERE scheduledFor = ?', date),
    settingsRepository.read(db, 'restDay'),
    settingsRepository.read(db, `restDay:${date}`),
  ]);
  const stored = rows.map(row => JSON.parse(row.data) as OccurrenceRecord);
  const restDay = rest?.value === date || datedRest?.value === true || datedRest?.value === 'true' ||
    stored.some(item => item.status === 'excused' && item.reason === 'rest_day');
  const byHabit = new Map(habits.map(habit => [habit.id, habit]));
  const storedIds = new Set(stored.map(item => item.habitId));
  const occurrences = stored.map(item => applyInactivePeriod(item, byHabit.get(item.habitId)));
  if (!restDay) {
    for (const habit of habits) {
      if (habit.status === 'active' && !storedIds.has(habit.id) && isActionDue(habit, date)) {
        occurrences.push(createOccurrenceRecord({ habitId: habit.id, scheduledFor: date, status: 'expected' }));
      }
    }
  }
  const metrics = computeTodayMetrics(habits, occurrences, date, restDay);
  const activeIds = new Set(habits.filter(habit => habit.status === 'active').map(habit => habit.id));
  const hasPlan = occurrences.some(item => item.scheduledFor.slice(0, 10) === date && activeIds.has(item.habitId));
  const dateLabel = now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return {
    expiresAt: tomorrow.getTime(),
    dateLabel: `Updated ${dateLabel}`,
    status: restDay ? COPY.todayCopy.restDay : metrics.nextHabit?.name
      ?? (metrics.allDone ? 'All actions complete' : hasPlan ? COPY.todayCopy.noOpen : COPY.todayCopy.notScheduled),
    progress: !restDay && metrics.scheduledCount ? scheduledCompletion(metrics.completedCount, metrics.scheduledCount).compact : '',
  };
}

export type TodayWidgetSnapshot = Awaited<ReturnType<typeof readTodayWidgetSnapshot>>;

export function supportsTodayWidget() {
  return Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
    && requireOptionalNativeModule('ExpoWidgets') !== null;
}

export function keepTodayWidgetUpdated() {
  if (!supportsTodayWidget()) return;
  let stopped = false;
  let request = 0;
  let renderedDate = '';
  let renderedSnapshot = '';
  let pending: ReturnType<typeof setTimeout> | undefined;

  function schedule() {
    const update = ++request;
    clearTimeout(pending);
    if (isUsingDemoDatabase()) return;
    pending = setTimeout(async () => {
      try {
        const { default: widget } = await import('./ActionsTodayWidget');
        if (stopped || update !== request || isUsingDemoDatabase()) return;
        const now = new Date();
        const date = localDateStr(now);
        const snapshot = await readTodayWidgetSnapshot(now);
        if (stopped || update !== request || isUsingDemoDatabase()) return;
        const serialized = JSON.stringify(snapshot);
        if (serialized !== renderedSnapshot) {
          widget.updateSnapshot(snapshot);
          renderedSnapshot = serialized;
        }
        renderedDate = date;
      } catch {
        // Native widget support depends on the installed build.
      }
    }, 350);
  }

  schedule();
  const writeSubscription = subscribeToMainDatabaseWrites(schedule);
  const activitySubscription = subscribeToActivityChanges(schedule);
  const databaseSubscription = subscribeToDatabaseChanges(schedule);
  const appSubscription = AppState.addEventListener('change', state => { if (state === 'active') schedule(); });
  const dateCheck = setInterval(() => {
    if (AppState.currentState === 'active' && renderedDate !== localDateStr()) schedule();
  }, 30_000);
  return () => {
    stopped = true;
    clearTimeout(pending);
    clearInterval(dateCheck);
    writeSubscription();
    activitySubscription();
    databaseSubscription();
    appSubscription.remove();
  };
}
