import { ReactNode } from 'react';
import { Pressable as RNPressable, StyleProp, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { lightHaptic } from '../native/haptics';
import { DURATION, PRESS_SCALE, SPRING } from '../theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(RNPressable);

export function Pressable({
  children,
  onPress,
  style,
  accessibilityLabel,
  accessibilityRole = 'button',
  disabled = false,
  haptic = true,
  accessibilityState,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab';
  disabled?: boolean;
  haptic?: boolean;
  accessibilityState?: { disabled?: boolean; selected?: boolean; checked?: boolean; expanded?: boolean };
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <AnimatedPressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...accessibilityState, disabled }}
      disabled={disabled}
      onPressIn={() => {
        scale.set(withTiming(PRESS_SCALE, { duration: DURATION.press }));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, SPRING.pop));
      }}
      onPress={() => {
        if (haptic) void lightHaptic();
        onPress?.();
      }}
      style={[style, animatedStyle]}
    >
      {children}
    </AnimatedPressable>
  );
}
