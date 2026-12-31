import Constants, { ExecutionEnvironment } from 'expo-constants';
import { requireOptionalNativeModule } from 'expo';
import { AppState, Platform } from 'react-native';
import { computeTodayMetrics } from '../core/activityMetrics';
import { subscribeToActivityChanges } from '../core/dataEvents';
import { localDateStr } from '../core/dateHelpers';
import { syncAndSettleHabitOccurrences } from '../db/settleOccurrences';
import { isUsingDemoDatabase, subscribeToDatabaseChanges, subscribeToMainDatabaseWrites } from '../db/sqlite';

export function supportsTodayWidget() {
  return Platform.OS === 'android' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
    && requireOptionalNativeModule('ExpoWidgets') !== null;
}

export function keepTodayWidgetUpdated() {
  if (!supportsTodayWidget()) return;
  let stopped = false;
  let request = 0;
  let renderedDate = '';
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
        const { habits, occurrences, restDates } = await syncAndSettleHabitOccurrences(date);
        if (stopped || update !== request || isUsingDemoDatabase()) return;
        const restDay = restDates.has(date);
        const metrics = computeTodayMetrics(habits, occurrences, date, restDay);
        widget.updateSnapshot({
          dateLabel: now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
          status: restDay ? 'Rest day' : metrics.nextHabit?.name ?? (metrics.allDone ? 'All done' : 'No open check-ins'),
          progress: metrics.scheduledCount ? `${metrics.completedCount} of ${metrics.scheduledCount} done` : '',
        });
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
