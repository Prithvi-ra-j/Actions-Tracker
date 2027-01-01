import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { Sora_600SemiBold } from '@expo-google-fonts/sora/600SemiBold';
import { Sora_700Bold } from '@expo-google-fonts/sora/700Bold';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { JetBrainsMono_500Medium } from '@expo-google-fonts/jetbrains-mono/500Medium';
import { AppState, View } from 'react-native';
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { COLORS } from '../src/theme/colors';
import { ErrorBoundary } from '../src/ui/ErrorBoundary';
import { completeReminderHabit, snoozeHabitReminder, syncHabitReminders } from '../src/native/notifications';
import { getDatabase, subscribeToMainDatabaseWrites } from '../src/db/sqlite';
import { flushDatabaseSnapshot } from '../src/db/snapshots';
import { flushFlightLog, initFlightLog } from '../src/db/flightRecorderStorage';
import { recordFlightEvent } from '../src/core/flightRecorder';
import { keepTodayWidgetUpdated } from '../src/native/todayWidget';

export default function RootLayout() {
  useEffect(keepTodayWidgetUpdated, []);
  const [fontsLoaded, fontError] = useFonts({
    Sora_600SemiBold,
    Sora_700Bold,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_600SemiBold,
    JetBrainsMono_500Medium,
  });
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
          response.notification.date,
          action === 'TINY' ? 'tiny' : 'full',
        ).catch(() => undefined);
      }
      if (action === 'SNOOZE' && typeof habitId === 'string') await snoozeHabitReminder(habitId).catch(() => undefined);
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
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refreshReminders = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = undefined;
        void syncHabitReminders({ background: true }).catch(() => undefined);
      }, 350);
    };
    const unsubscribe = subscribeToMainDatabaseWrites(refreshReminders);
    refreshReminders();
    const subscription = AppState.addEventListener('change', state => {
      recordFlightEvent('lifecycle', `app_${state}`, { ok: true });
      if (state === 'active') void syncHabitReminders({ background: true }).catch(() => undefined);
      if (state === 'background' || state === 'inactive') {
        void (async () => {
          await flushFlightLog().catch(() => undefined);
          await getDatabase().then(db => flushDatabaseSnapshot(db)).catch(() => undefined);
        })();
      }
    });
    return () => {
      subscription.remove();
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);
  if (!fontsLoaded && !fontError) return <View style={{ flex: 1, backgroundColor: COLORS.bg }} />;
  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: COLORS.bg }}>
        <SafeAreaProvider style={{ backgroundColor: COLORS.bg }}>
          <ReducedMotionConfig mode={ReduceMotion.System} /><BottomSheetModalProvider>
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
          </BottomSheetModalProvider>
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
