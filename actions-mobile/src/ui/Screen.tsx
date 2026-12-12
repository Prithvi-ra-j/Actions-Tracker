import { ReactNode, useCallback } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, usePathname } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';
import { MOTION_EASING, SCREEN_TRANSITION_DURATION } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';

const SCREEN_ORDER: Record<string, number> = {
  today: 0,
  stats: 1,
  goals: 2,
  body: 3,
  habits: 4,
  recaps: 4.1,
  audits: 4.15,
  ved: 4.2,
  you: 4.3,
  settings: 4.4,
};
let lastFocusedScreen = '';

function routeOrder(route: string, transitionKey: string) {
  const base = SCREEN_ORDER[route] ?? 4;
  if (route !== 'body') return base;
  return base + (transitionKey === 'Fuel' ? 0.1 : transitionKey === 'Records' ? 0.2 : 0);
}

export function Screen({ children, scroll = true, transitionKey = '' }: { children: ReactNode; scroll?: boolean; transitionKey?: string }) {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const route = pathname.split('/').filter(Boolean).pop() ?? 'today';
  const focusedScreen = `${route}:${transitionKey}`;
  const { liteMotion } = useMotionPreference();
  const opacity = useSharedValue(1);
  const translateX = useSharedValue(0);

  useFocusEffect(useCallback(() => {
    if (lastFocusedScreen === focusedScreen) return;
    const previousScreen = lastFocusedScreen;
    lastFocusedScreen = focusedScreen;
    const [previousRoute = '', previousTransitionKey = ''] = previousScreen.split(':', 2);
    const direction = previousScreen && routeOrder(route, transitionKey) < routeOrder(previousRoute, previousTransitionKey) ? -1 : 1;
    opacity.set(liteMotion ? 1 : 0);
    translateX.set(liteMotion ? 0 : direction * 16);
    if (!liteMotion) {
      opacity.set(withTiming(1, { duration: SCREEN_TRANSITION_DURATION, easing: MOTION_EASING }));
      translateX.set(withTiming(0, { duration: SCREEN_TRANSITION_DURATION, easing: MOTION_EASING }));
    }
  }, [focusedScreen, liteMotion, opacity, route, transitionKey, translateX]));

  const transitionStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));
  const content = <Animated.View style={[styles.content, { paddingTop: insets.top + 12 }, transitionStyle]}>{children}</Animated.View>;
  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom }]}>
      {scroll ? <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">{content}</ScrollView> : content}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { flexGrow: 1, paddingHorizontal: 18, paddingBottom: 24 },
});
