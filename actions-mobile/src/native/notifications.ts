import * as Notifications from 'expo-notifications';
import { COPY } from '../copy';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { addDays, localDateStr, parseLocalDate } from '../core/dateHelpers';
import { notifyActivityChanged } from '../core/dataEvents';
import { recordBackendOp, recordFlightEvent } from '../core/flightRecorder';
import { isActionDue } from '../core/occurrenceEngine';
import { completeReminderCheckIn } from '../db/habitProof';
import { habitsRepository, settingsRepository } from '../db/launchRepositories';
import { readReminderCalendar, readReminderDeliveryState, REMINDER_HORIZON_DAYS, saveReminderDeliveryState } from '../db/reminderCalendar';
import { isUsingDemoDatabase } from '../db/sqlite';

const CATEGORY = 'habit_reminder';
const CHANNEL = 'habit-reminders';
const DEFAULT_QUIET_HOURS = { start: '22:00', end: '07:00' };
const BACKOFF_MS = 30_000;
let reminderQueue: Promise<unknown> = Promise.resolve();
let nextBackgroundAttempt = 0;

function queueReminderChange<T>(change: () => Promise<T>): Promise<T> {
  const result = reminderQueue.then(change);
  reminderQueue = result.catch(() => undefined);
  return result;
}

function reminderContent(habitId: string, snoozeUntil?: number): Notifications.NotificationContentInput {
  return {
    title: COPY.reminderTitle, body: COPY.reminderBody, categoryIdentifier: CATEGORY,
    data: { habitId, ...(snoozeUntil === undefined ? {} : { snoozeUntil }) },
  };
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export async function prepareHabitReminders() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Habit reminders',
      importance: AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  await Notifications.setNotificationCategoryAsync(CATEGORY, [
    { identifier: 'DONE', buttonTitle: 'Done' },
    { identifier: 'TINY', buttonTitle: 'Tiny' },
    { identifier: 'SNOOZE', buttonTitle: 'Snooze 10 min' },
  ]);
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !current.canAskAgain) return current.granted;
  const permission = await Notifications.requestPermissionsAsync();
  return permission.status === 'granted';
}

export function parseReminderTime(value: unknown): { hour: number; minute: number } {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return { hour: 8, minute: 0 };
  const [hour, minute] = value.split(':').map(Number);
  return { hour: hour!, minute: minute! };
}

export function isWithinQuietHours(time: string, quietHours: { start?: string; end?: string } | null): boolean {
  if (!quietHours?.start || !quietHours.end) return false;
  const current = parseReminderTime(time);
  const start = parseReminderTime(quietHours.start);
  const end = parseReminderTime(quietHours.end);
  const value = current.hour * 60 + current.minute;
  const from = start.hour * 60 + start.minute;
  const to = end.hour * 60 + end.minute;
  if (from === to) return false;
  return from < to ? value >= from && value < to : value >= from || value < to;
}

async function eligibleReminders() {
  const enabled = await settingsRepository.getById('remindersEnabled');
  if (enabled?.value !== true || !(await Notifications.getPermissionsAsync()).granted) {
    return { habits: [], quiet: DEFAULT_QUIET_HOURS };
  }
  const [habits, quietHours] = await Promise.all([habitsRepository.getAll(), settingsRepository.getById('quietHours')]);
  const quiet = quietHours?.value && typeof quietHours.value === 'object'
    ? quietHours.value as { start?: string; end?: string }
    : DEFAULT_QUIET_HOURS;
  return { habits: habits.filter(item => item.status === 'active' && !item.oneOffDate && item.reminderEnabled !== false), quiet };
}

function localTime(date: Date) {
  return [date.getHours(), date.getMinutes()].map(part => String(part).padStart(2, '0')).join(':');
}

export function syncHabitReminders({ background = false } = {}) {
  return queueReminderChange(async () => {
    if (isUsingDemoDatabase()) return;
    const started = Date.now();
    if (background && started < nextBackgroundAttempt) return;
    try {
      const { habits, quiet } = await eligibleReminders();
      const existing = await getScheduledHabitReminders();
      const eligibleIds = new Set(habits.map(item => item.id));
      const state = await readReminderDeliveryState();
      const previousState = JSON.stringify(state);
      const now = new Date(started);
      const { closed, rest, dailyLimit } = await readReminderCalendar(now, state);
      const occurrence = (habitId: string, date: string) => closed.get(JSON.stringify([habitId, date]));
      for (const item of state.pending.filter(item => item.at <= started).sort((a, b) => a.at - b.at)) {
        if (!eligibleIds.has(item.habitId)) continue;
        const date = localDateStr(new Date(item.at));
        const status = occurrence(item.habitId, date);
        if (status === 'completed') delete state.unanswered[item.habitId];
        else if (!rest.has(date) && status !== 'excused') {
          state.unanswered[item.habitId] = Math.min(3, (state.unanswered[item.habitId] ?? 0) + 1);
        }
      }
      state.pending = [];
      const wanted = new Map<string, { habitId: string; at: number }>();
      const scheduledPerHabit = new Map<string, number>();
      const orderedHabits = habits.filter(habit => !isWithinQuietHours(habit.reminderTime ?? '08:00', quiet))
        .sort((a, b) => (a.reminderTime ?? '08:00').localeCompare(b.reminderTime ?? '08:00') || a.id.localeCompare(b.id));
      for (let offset = 0; offset < REMINDER_HORIZON_DAYS; offset++) {
        const date = addDays(localDateStr(now), offset);
        if (rest.has(date)) continue;
        let count = 0;
        for (const habit of orderedHabits) {
          if (count >= dailyLimit) break;
          const outstanding = scheduledPerHabit.get(habit.id) ?? 0;
          if ((state.unanswered[habit.id] ?? 0) + outstanding >= 3 ||
              !isActionDue(habit, date) || occurrence(habit.id, date)) continue;
          const time = parseLocalDate(date)!;
          const { hour, minute } = parseReminderTime(habit.reminderTime);
          time.setHours(hour, minute, 0, 0);
          if (time.getTime() <= started || isWithinQuietHours(localTime(time), quiet)) continue;
          wanted.set(`habit:${encodeURIComponent(habit.id)}:${time.getTime()}`, { habitId: habit.id, at: time.getTime() });
          scheduledPerHabit.set(habit.id, outstanding + 1);
          count++;
        }
      }
      const existingIds = new Set(existing.map(item => item.identifier));
      for (const [id, item] of wanted) {
        if (existingIds.has(id)) state.pending.push(item);
      }
      try {
        for (const item of existing) {
          const { habitId, snoozeUntil } = item.content.data ?? {};
          const date = typeof snoozeUntil === 'number' ? localDateStr(new Date(snoozeUntil)) : '';
          const validSnooze = typeof snoozeUntil === 'number' && snoozeUntil > started && typeof habitId === 'string' &&
            eligibleIds.has(habitId) && !rest.has(date) && !occurrence(habitId, date) &&
            !isWithinQuietHours(localTime(new Date(snoozeUntil)), quiet);
          if (!wanted.has(item.identifier) && !validSnooze) await Notifications.cancelScheduledNotificationAsync(item.identifier);
        }
        for (const [identifier, item] of wanted) {
          if (existingIds.has(identifier)) continue;
          await Notifications.scheduleNotificationAsync({
            identifier, content: reminderContent(item.habitId),
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(item.at), channelId: CHANNEL },
          });
          state.pending.push(item);
        }
      } finally {
        state.pending.sort((a, b) => a.at - b.at || a.habitId.localeCompare(b.habitId));
        if (JSON.stringify(state) !== previousState) await saveReminderDeliveryState(state);
      }
      nextBackgroundAttempt = 0;
      recordBackendOp('sync_habit_reminders', Date.now() - started, true);
      recordFlightEvent('notification', 'reminders_synced', { ok: true });
    } catch (error) {
      nextBackgroundAttempt = Date.now() + BACKOFF_MS;
      recordBackendOp('sync_habit_reminders', Date.now() - started, false);
      throw error;
    }
  });
}

export function snoozeHabitReminder(habitId: string) {
  return queueReminderChange(async () => {
    if (isUsingDemoDatabase()) return;
    const { habits, quiet } = await eligibleReminders();
    const until = new Date(Date.now() + 10 * 60_000);
    if (!habits.some(item => item.id === habitId) || isWithinQuietHours(localTime(until), quiet)) return;
    const state = await readReminderDeliveryState();
    const { closed, rest } = await readReminderCalendar(new Date(), state);
    const date = localDateStr(until);
    if (rest.has(date) || closed.has(JSON.stringify([habitId, date]))) return;
    const identifier = `habit:${encodeURIComponent(habitId)}:snooze`;
    if ((await getScheduledHabitReminders()).some(item => item.identifier === identifier)) return;
    await Notifications.scheduleNotificationAsync({
      identifier, content: reminderContent(habitId, until.getTime()),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: until, channelId: CHANNEL },
    });
    delete state.unanswered[habitId];
    state.pending = state.pending.filter(item => item.habitId !== habitId || item.at > Date.now());
    await saveReminderDeliveryState(state);
  });
}

export async function resumeHabitReminder(habitId: string) {
  await queueReminderChange(async () => {
    const state = await readReminderDeliveryState();
    delete state.unanswered[habitId];
    state.pending = state.pending.filter(item => item.habitId !== habitId || item.at > Date.now());
    await saveReminderDeliveryState(state);
  });
  await syncHabitReminders();
}

export async function completeReminderHabit(habitId: string, deliveredAt: number, version: 'full' | 'tiny' = 'full') {
  const started = Date.now();
  const today = localDateStr();
  if (!Number.isFinite(deliveredAt)) return;
  const reminderDate = localDateStr(new Date(deliveredAt));
  if (reminderDate !== today) return;
  if (await completeReminderCheckIn(habitId, today, version, deliveredAt)) {
    recordBackendOp('complete_reminder_habit', Date.now() - started, true, version);
    notifyActivityChanged();
    await syncHabitReminders();
  }
}

export async function getScheduledHabitReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.filter(notification => typeof notification.content.data?.habitName === 'string' ||
    (typeof notification.content.data?.habitId === 'string' && notification.content.categoryIdentifier === 'habit_reminder'));
}

export function cancelHabitReminders() {
  return queueReminderChange(async () => {
    const reminders = await getScheduledHabitReminders();
    await Promise.all(reminders.map(reminder => Notifications.cancelScheduledNotificationAsync(reminder.identifier)));
    const state = await readReminderDeliveryState();
    if (state.pending.length) await saveReminderDeliveryState({ ...state, pending: [] });
  });
}
