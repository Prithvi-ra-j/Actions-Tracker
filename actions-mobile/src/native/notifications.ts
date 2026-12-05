import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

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
  await Notifications.setNotificationCategoryAsync('habit-reminder', [
    { identifier: 'DONE', buttonTitle: 'Done' },
    { identifier: 'SNOOZE', buttonTitle: 'Snooze 10 min' },
  ]);
  const permission = await Notifications.requestPermissionsAsync();
  return permission.status === 'granted';
}

export async function scheduleHabitReminder(habitName: string, hour: number, minute: number) {
  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'Actions Tracker',
      body: `Take one step: ${habitName}`,
      categoryIdentifier: 'habit-reminder',
      data: { habitName },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: 'habit-reminders',
    },
  });
}
