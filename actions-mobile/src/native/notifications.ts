import * as Notifications from 'expo-notifications';
import { COPY } from '../copy';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { localDateStr } from '../core/dateHelpers';
import { notifyActivityChanged } from '../core/dataEvents';
import { recordBackendOp, recordFlightEvent } from '../core/flightRecorder';
import { HabitFrequency } from '../core/occurrenceEngine';
import { completeReminderCheckIn } from '../db/habitProof';
import { habitsRepository, settingsRepository } from '../db/launchRepositories';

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

function reminderRequests(hour: number, minute: number, habitId: string, frequency: HabitFrequency): (Notifications.NotificationRequestInput & { identifier: string })[] {
  const prefix = `habit:${encodeURIComponent(habitId)}:${hour}:${minute}`;
  const content = reminderContent(habitId);
  if (frequency.type === 'daily') {
    return [{ identifier: `${prefix}:daily`, content, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: CHANNEL } }];
  }
  const days = [...new Set(frequency.days.filter(day => Number.isInteger(day) && day >= 0 && day <= 6))];
  return days.map(day => ({ identifier: `${prefix}:${day}`, content, trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: day + 1, hour, minute, channelId: CHANNEL } }));
}

export function parseReminderTime(value: unknown): { hour: number; minute: number } {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return { hour: 8, minute: 0 };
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
    const started = Date.now();
    if (background && started < nextBackgroundAttempt) return;
    try {
      const { habits, quiet } = await eligibleReminders();
      const requests = habits.filter(habit => !isWithinQuietHours(habit.reminderTime ?? '08:00', quiet))
        .sort((a, b) => (a.reminderTime ?? '08:00').localeCompare(b.reminderTime ?? '08:00') || a.id.localeCompare(b.id))
        .slice(0, 3).flatMap(habit => {
          const { hour, minute } = parseReminderTime(habit.reminderTime);
          return reminderRequests(hour, minute, habit.id, habit.frequency ?? { type: 'daily' });
        });
      const wanted = new Set(requests.map(item => item.identifier));
      const existing = await getScheduledHabitReminders();
      const keep = new Set<string>();
      const eligibleIds = new Set(habits.map(item => item.id));
      for (const item of existing) {
        const { habitId, snoozeUntil } = item.content.data ?? {};
        const validSnooze = typeof snoozeUntil === 'number' && snoozeUntil > started && typeof habitId === 'string' &&
          eligibleIds.has(habitId) && !isWithinQuietHours(localTime(new Date(snoozeUntil)), quiet);
        if (wanted.has(item.identifier) || validSnooze) keep.add(item.identifier);
        else await Notifications.cancelScheduledNotificationAsync(item.identifier);
      }
      for (const request of requests) {
        if (!keep.has(request.identifier)) await Notifications.scheduleNotificationAsync(request);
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
    const { habits, quiet } = await eligibleReminders();
    const until = new Date(Date.now() + 10 * 60_000);
    if (!habits.some(item => item.id === habitId) || isWithinQuietHours(localTime(until), quiet)) return;
    const identifier = `habit:${encodeURIComponent(habitId)}:snooze`;
    if ((await getScheduledHabitReminders()).some(item => item.identifier === identifier)) return;
    await Notifications.scheduleNotificationAsync({
      identifier, content: reminderContent(habitId, until.getTime()),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: until, channelId: CHANNEL },
    });
  });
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
  });
}
