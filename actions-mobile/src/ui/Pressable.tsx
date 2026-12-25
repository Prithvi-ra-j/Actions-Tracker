import { ReactNode } from 'react';
import { Insets, Pressable as RNPressable, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { lightHaptic, selectionHaptic } from '../native/haptics';
import { recordUiTap } from '../core/flightRecorder';
import { DURATION, PRESS_SCALES, SPRING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

export function Pressable({
  children,
  onPress,
  style,
  accessibilityLabel,
  accessibilityRole = 'button',
  disabled = false,
  haptic = true,
  pressSize = 'control',
  hitSlop,
  accessibilityState,
  trackId,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab' | 'switch' | 'checkbox';
  disabled?: boolean;
  haptic?: boolean | 'light' | 'selection';
  pressSize?: keyof typeof PRESS_SCALES;
  hitSlop?: number | Insets;
  accessibilityState?: { disabled?: boolean; selected?: boolean; checked?: boolean; expanded?: boolean };
  trackId?: string;
}) {
  const scale = useSharedValue(1);
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const targetScale = PRESS_SCALES[pressSize];
  const releaseSpring = pressSize === 'icon' ? SPRING.gentle : SPRING.snap;
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...accessibilityState, disabled }}
      disabled={disabled}
      hitSlop={hitSlop}
      onPressIn={() => {
        if (reduceMotion) return;
        scale.set(withTiming(targetScale, { duration: DURATION.press }));
      }}
      onPressOut={() => {
        if (reduceMotion) return;
        scale.set(withSpring(1, releaseSpring));
      }}
      onPress={() => {
        if (trackId) recordUiTap(trackId);
        if (haptic === 'selection') void selectionHaptic();
        else if (haptic) void lightHaptic();
        onPress?.();
      }}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
