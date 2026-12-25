import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { localDateStr } from '../core/dateHelpers';
import { recordBackendOp, recordFlightEvent } from '../core/flightRecorder';
import { createOccurrenceRecord, HabitFrequency, isActionDue } from '../core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, settingsRepository, OccurrenceRecord } from '../db/launchRepositories';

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
    await Notifications.setNotificationChannelAsync('habit-reminders', {
      name: 'Habit reminders',
      importance: AndroidImportance.DEFAULT,
      vibrationPattern: [0, 250, 250, 250],
    });
  }
  await Notifications.setNotificationCategoryAsync('habit_reminder', [
    { identifier: 'DONE', buttonTitle: 'Done' },
    { identifier: 'TINY', buttonTitle: 'Tiny' },
    { identifier: 'SNOOZE', buttonTitle: 'Snooze 10 min' },
  ]);
  const permission = await Notifications.requestPermissionsAsync();
  return permission.status === 'granted';
}

export async function scheduleHabitReminder(_habitName: string, hour: number, minute: number, habitId: string, frequency: HabitFrequency) {
  const content = { title: 'Actions', body: 'You have an action planned.', categoryIdentifier: 'habit_reminder', data: { habitId } };
  if (frequency.type === 'daily') {
    return [await Notifications.scheduleNotificationAsync({ content, trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute, channelId: 'habit-reminders' } })];
  }
  const days = [...new Set(frequency.days.filter(day => Number.isInteger(day) && day >= 0 && day <= 6))];
  const identifiers: string[] = [];
  for (const day of days) {
    identifiers.push(await Notifications.scheduleNotificationAsync({ content, trigger: { type: Notifications.SchedulableTriggerInputTypes.WEEKLY, weekday: day + 1, hour, minute, channelId: 'habit-reminders' } }));
  }
  return identifiers;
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

export async function syncHabitReminders() {
  const started = Date.now();
  try {
    const enabled = await settingsRepository.getById('remindersEnabled');
    if (enabled?.value !== true) return;
    await cancelHabitReminders();
    const [habits, quietHours] = await Promise.all([
      habitsRepository.getAll(),
      settingsRepository.getById('quietHours'),
    ]);
    const quiet = quietHours?.value && typeof quietHours.value === 'object'
      ? quietHours.value as { start?: string; end?: string }
      : { start: '22:00', end: '07:00' };
    let scheduledCount = 0;
    const eligible = habits.filter(item => item.status === 'active' && !item.oneOffDate && item.reminderEnabled !== false)
      .filter(habit => !isWithinQuietHours(habit.reminderTime ?? '08:00', quiet))
      .sort((a, b) => (a.reminderTime ?? '08:00').localeCompare(b.reminderTime ?? '08:00') || a.id.localeCompare(b.id));
    for (const habit of eligible.slice(0, 3)) {
      const time = typeof habit.reminderTime === 'string' ? habit.reminderTime : '08:00';
      const { hour, minute } = parseReminderTime(time);
      const ids = await scheduleHabitReminder(habit.name, hour, minute, habit.id, habit.frequency ?? { type: 'daily' });
      scheduledCount += ids.length;
    }
    recordBackendOp('sync_habit_reminders', Date.now() - started, true, `${scheduledCount} scheduled`);
    recordFlightEvent('notification', 'reminders_synced', { ok: true, meta: `${scheduledCount}` });
  } catch (error) {
    recordBackendOp('sync_habit_reminders', Date.now() - started, false, error instanceof Error ? error.message : 'sync_error');
    throw error;
  }
}

export async function completeReminderHabit(habitId: string, reminderDate: string, version: 'full' | 'tiny' = 'full') {
  const started = Date.now();
  const habit = await habitsRepository.getById(habitId);
  const today = localDateStr();
  if (reminderDate !== today) return;
  const [restDay, datedRestDay] = await Promise.all([
    settingsRepository.getById('restDay'),
    settingsRepository.getById(`restDay:${today}`),
  ]);
  if (!habit || habit.status !== 'active' || restDay?.value === today || datedRestDay?.value === true || !isActionDue(habit, today)) return;
  const id = `occ_${habitId}_${today}`;
  const occurrence = await occurrencesRepository.getById(id);
  if (occurrence && occurrence.status !== 'expected' && occurrence.status !== 'unknown') return;
  const completed = {
    ...(occurrence ?? createOccurrenceRecord({ habitId, scheduledFor: today, status: 'expected' })),
    status: 'completed' as const,
    completionVersion: version,
    ...(version === 'tiny' && habit.tinyVersion ? { completionVersionText: habit.tinyVersion } : {}),
    completedAt: new Date().toISOString(),
  };
  await occurrencesRepository.update(completed as OccurrenceRecord);
  recordBackendOp('complete_reminder_habit', Date.now() - started, true, version);
}

export async function getScheduledHabitReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.filter(notification => typeof notification.content.data?.habitName === 'string' ||
    (typeof notification.content.data?.habitId === 'string' && notification.content.categoryIdentifier === 'habit_reminder'));
}

export async function cancelHabitReminders() {
  const reminders = await getScheduledHabitReminders();
  await Promise.all(reminders.map(reminder => Notifications.cancelScheduledNotificationAsync(reminder.identifier)));
}
