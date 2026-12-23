import { useEffect } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { COLORS } from '../theme/colors';
import { useMotionPreference } from '../theme/MotionPreference';
import { RADII } from '../theme/radii';

/**
 * M3 perceived-performance shimmer placeholder (warm obsidian tone, UI-thread opacity only).
 * Falls back cleanly to a steady muted block when Reduce Motion is enabled.
 */
export function Skeleton({
  height = 72,
  width,
  borderRadius = RADII.card,
  style,
}: {
  height?: number;
  width?: number | `${number}%`;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduced = osReduced || liteMotion;
  const opacity = useSharedValue(reduced ? 0.65 : 0.45);

  useEffect(() => {
    if (reduced) {
      opacity.set(0.65);
      return;
    }
    opacity.set(
      withRepeat(
        withSequence(
          withTiming(0.88, { duration: 760, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.42, { duration: 760, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        false,
      ),
    );
  }, [opacity, reduced]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.get() }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          height,
          ...(width !== undefined ? { width } : {}),
          borderRadius,
          backgroundColor: COLORS.surface,
          borderWidth: 1,
          borderColor: COLORS.border,
        },
        animatedStyle,
        style,
      ]}
    />
  );
}
