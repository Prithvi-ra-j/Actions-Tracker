import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import { localDateStr } from '../core/dateHelpers';
import { createOccurrenceRecord, HabitFrequency, isHabitDue } from '../core/occurrenceEngine';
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
    { identifier: 'SNOOZE', buttonTitle: 'Snooze 10 min' },
  ]);
  const permission = await Notifications.requestPermissionsAsync();
  return permission.status === 'granted';
}

export async function scheduleHabitReminder(habitName: string, hour: number, minute: number, habitId: string, frequency: HabitFrequency) {
  const content = { title: 'Actions Tracker', body: `Take one step: ${habitName}`, categoryIdentifier: 'habit_reminder', data: { habitName, habitId } };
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

export async function completeReminderHabit(habitId: string, reminderDate: string) {
  const habit = await habitsRepository.getById(habitId);
  const today = localDateStr();
  if (reminderDate !== today) return;
  const restDay = await settingsRepository.getById('restDay');
  if (!habit || habit.status !== 'active' || restDay?.value === today || !isHabitDue(habit.frequency, new Date(`${today}T12:00:00`).getDay())) return;
  const id = `occ_${habitId}_${today}`;
  const occurrence = await occurrencesRepository.getById(id);
  if (occurrence && occurrence.status !== 'expected' && occurrence.status !== 'unknown') return;
  const completed = { ...(occurrence ?? createOccurrenceRecord({ habitId, scheduledFor: today, status: 'expected' })), status: 'completed' as const, completedAt: new Date().toISOString() };
  await occurrencesRepository.update(completed as OccurrenceRecord);
}

export async function getScheduledHabitReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  return scheduled.filter(notification => typeof notification.content.data?.habitName === 'string');
}

export async function cancelHabitReminders() {
  const reminders = await getScheduledHabitReminders();
  await Promise.all(reminders.map(reminder => Notifications.cancelScheduledNotificationAsync(reminder.identifier)));
}
