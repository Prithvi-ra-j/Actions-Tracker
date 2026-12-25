import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Geist_400Regular, Geist_600SemiBold } from '@expo-google-fonts/geist';
import { GeistMono_400Regular, GeistMono_500Medium } from '@expo-google-fonts/geist-mono';
import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';
import { AppState, View } from 'react-native';
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { COLORS } from '../src/theme/colors';
import { MotionPreferenceProvider } from '../src/theme/MotionPreference';
import { ErrorBoundary } from '../src/ui/ErrorBoundary';
import { completeReminderHabit, syncHabitReminders } from '../src/native/notifications';
import { localDateStr } from '../src/core/dateHelpers';
import { getDatabase } from '../src/db/sqlite';
import { flushDatabaseSnapshot } from '../src/db/snapshots';
import { flushFlightLog, initFlightLog } from '../src/db/flightRecorderStorage';
import { recordFlightEvent } from '../src/core/flightRecorder';

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({ Geist_400Regular, Geist_600SemiBold, GeistMono_400Regular, GeistMono_500Medium, InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic });
  useEffect(() => {
    if (!fontsLoaded && !fontError) return;
    let active = true;
    let lastHandled = '';
    const handleResponse = async (response: Notifications.NotificationResponse) => {
      const key = `${response.notification.request.identifier}:${response.notification.date}:${response.actionIdentifier}`;
      if (key === lastHandled) return;
      lastHandled = key;
      const action = response.actionIdentifier;
      const habitId = response.notification.request.content.data?.habitId;
      recordFlightEvent('notification', `action_${action.toLowerCase()}`, { ok: true });
      if ((action === 'DONE' || action === 'TINY') && typeof habitId === 'string') {
        await completeReminderHabit(
          habitId,
          localDateStr(new Date(response.notification.date)),
          action === 'TINY' ? 'tiny' : 'full',
        ).catch(() => undefined);
      }
      if (action === 'SNOOZE') {
        void Notifications.scheduleNotificationAsync({
          content: {
            title: 'Actions',
            body: 'You have an action planned.',
            categoryIdentifier: 'habit_reminder',
            data: { habitId },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 600,
          },
        });
      }
      if (active && action !== 'SNOOZE') {
        if (typeof habitId === 'string') router.push({ pathname: '/habit/[id]', params: { id: habitId } });
        else router.push('/(tabs)/today');
      }
      await Notifications.clearLastNotificationResponseAsync().catch(() => undefined);
    };
    const subscription = Notifications.addNotificationResponseReceivedListener(response => { void handleResponse(response); });
    void Notifications.getLastNotificationResponseAsync().then(response => {
      if (active && response) void handleResponse(response);
    }).catch(() => undefined);
    return () => { active = false; subscription.remove(); };
  }, [fontsLoaded, fontError]);
  useEffect(() => {
    void initFlightLog();
    recordFlightEvent('lifecycle', 'app_boot', { ok: true });
    const subscription = AppState.addEventListener('change', state => {
      recordFlightEvent('lifecycle', `app_${state}`, { ok: true });
      if (state === 'active') void syncHabitReminders().catch(() => undefined);
      if (state === 'background' || state === 'inactive') {
        void (async () => {
          await flushFlightLog().catch(() => undefined);
          await flushDatabaseSnapshot(await getDatabase()).catch(() => undefined);
        })();
      }
    });
    return () => subscription.remove();
  }, []);
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: COLORS.bg }} />;
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <SafeAreaProvider style={{ backgroundColor: COLORS.bg }}>
          <MotionPreferenceProvider><BottomSheetModalProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'slide_from_right',
                animationDuration: 240,
                contentStyle: { backgroundColor: COLORS.bg },
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="onboarding" />
              <Stack.Screen name="habit/[id]" options={{ contentStyle: { backgroundColor: COLORS.bg } }} />
              <Stack.Screen name="debug" />
              <Stack.Screen name="habit-create" options={{ presentation: 'modal', contentStyle: { backgroundColor: COLORS.bg } }} />
            </Stack>
          </BottomSheetModalProvider></MotionPreferenceProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
