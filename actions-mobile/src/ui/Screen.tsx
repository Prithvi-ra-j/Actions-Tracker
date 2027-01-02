import { ComponentRef, ReactNode, RefObject, useCallback } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useFocusEffect, usePathname } from 'expo-router';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../theme/colors';
import { MOTION_EASING, SCREEN_TRANSITION_DURATION } from '../theme/motion';
import { dockContentBottom, SPACE } from '../theme/spacing';

export type ScreenScrollRef = ComponentRef<typeof ScrollView>;

const SCREEN_ORDER: Record<string, number> = {
  today: 0,
  stats: 1,
  goals: 2,
  learn: 2.1,
  body: 3,
  habits: 4,
  recaps: 4.1,
  you: 4.3,
  settings: 4.4,
};
let lastFocusedScreen = '';

function routeOrder(route: string, transitionKey: string) {
  const base = SCREEN_ORDER[route] ?? 4;
  if (route !== 'body') return base;
  return base + (transitionKey === 'Fuel' ? 0.1 : transitionKey === 'Records' ? 0.2 : 0);
}

export function Screen({ children, scroll = true, transitionKey = '', scrollRef, additionalBottomPadding = 0 }: {
  children: ReactNode; scroll?: boolean; transitionKey?: string; scrollRef?: RefObject<ScreenScrollRef | null>;
  additionalBottomPadding?: number;
}) {
  const insets = useSafeAreaInsets();
  const topInset = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0);
  const pathname = usePathname();
  const route = pathname.split('/').filter(Boolean).pop() ?? 'today';
  const { width, fontScale } = useWindowDimensions();
  const bottomClearance = scroll && route in SCREEN_ORDER ? dockContentBottom(width, fontScale) : SPACE.xl;
  const focusedScreen = `${route}:${transitionKey}`;
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const translateX = useSharedValue(0);

  useFocusEffect(useCallback(() => {
    if (lastFocusedScreen === focusedScreen) return;
    const previousScreen = lastFocusedScreen;
    lastFocusedScreen = focusedScreen;
    const [previousRoute = '', previousTransitionKey = ''] = previousScreen.split(':', 2);
    const direction = previousScreen && routeOrder(route, transitionKey) < routeOrder(previousRoute, previousTransitionKey) ? -1 : 1;
    opacity.set(reduceMotion ? 1 : 0);
    translateX.set(reduceMotion ? 0 : direction * 16);
    if (!reduceMotion) {
      opacity.set(withTiming(1, { duration: SCREEN_TRANSITION_DURATION, easing: MOTION_EASING }));
      translateX.set(withTiming(0, { duration: SCREEN_TRANSITION_DURATION, easing: MOTION_EASING }));
    }
  }, [focusedScreen, opacity, reduceMotion, route, transitionKey, translateX]));

  const transitionStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }],
  }));
  const content = <Animated.View style={[styles.content, { paddingTop: SPACE.md, paddingBottom: bottomClearance + additionalBottomPadding }, transitionStyle]}>{children}</Animated.View>;
  return (
    <KeyboardAvoidingView
      style={[styles.screen, { paddingBottom: insets.bottom }]}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View pointerEvents="none" style={{ height: topInset, backgroundColor: COLORS.bg, zIndex: 20 }} />
      {scroll ? (
        <View style={{ flex: 1 }}>
          <ScrollView ref={scrollRef} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}>
            {content}
          </ScrollView>
          <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 22, zIndex: 15 }}>
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={COLORS.bg} stopOpacity="1" />
                  <Stop offset="1" stopColor={COLORS.bg} stopOpacity="0" />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="100%" fill="url(#topFade)" />
            </Svg>
          </View>
        </View>
      ) : (
        <View style={{ flex: 1 }}>{content}</View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: {
    flexGrow: 1,
    alignSelf: 'center',
    width: '100%',
    maxWidth: 430,
    paddingHorizontal: SPACE.screen,
    paddingBottom: SPACE.xl,
  },
});
