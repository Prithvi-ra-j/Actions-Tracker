import { useEffect } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { COLORS } from '../theme/colors';
import { DURATION, MOTION_EASING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';

export function MotionProgress({
  progress,
  color = COLORS.text,
  style,
}: {
  progress: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const value = useSharedValue(0);
  const target = Math.max(0, Math.min(1, progress));

  useEffect(() => {
    if (reduceMotion) {
      value.set(target);
      return;
    }
    value.set(withTiming(target, { duration: DURATION.fill, easing: MOTION_EASING }));
  }, [reduceMotion, target, value]);

  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: value.value }] }));

  return (
    <View style={[{ height: 4, borderRadius: 2, backgroundColor: COLORS.border, overflow: 'hidden' }, style]}>
      <Animated.View
        style={[{ width: '100%', height: '100%', backgroundColor: color, transformOrigin: 'left center' }, fillStyle]}
      />
    </View>
  );
}
