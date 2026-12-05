import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Geist_400Regular, Geist_700Bold } from '@expo-google-fonts/geist';
import { View } from 'react-native';
import { useEffect } from 'react';
import * as Notifications from 'expo-notifications';

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Geist_400Regular, Geist_700Bold });
  useEffect(() => {
    const subscription = Notifications.addNotificationResponseReceivedListener(response => {
      const action = response.actionIdentifier;
      if (action === 'SNOOZE') {
        void Notifications.scheduleNotificationAsync({
          content: {
            title: response.notification.request.content.title ?? 'Actions Tracker',
            body: response.notification.request.content.body ?? 'Take one step.',
            categoryIdentifier: 'habit-reminder',
            data: response.notification.request.content.data,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 600,
          },
        });
      }
      router.push('/(tabs)/today');
    });
    return () => subscription.remove();
  }, []);
  if (!fontsLoaded) return <View style={{ flex: 1, backgroundColor: '#0c0d0f' }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <BottomSheetModalProvider>
          <StatusBar style="light" />
          <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="onboarding" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="debug" />
            <Stack.Screen name="habit-create" options={{ presentation: 'modal' }} />
          </Stack>
        </BottomSheetModalProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
