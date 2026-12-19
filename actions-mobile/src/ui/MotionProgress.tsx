import { useEffect } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { COLORS } from '../theme/colors';
import { DURATION } from '../theme/motion';

export function MotionProgress({
  progress,
  color = COLORS.text,
  style,
}: {
  progress: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const value = useSharedValue(0);
  const target = Math.max(0, Math.min(1, progress));

  useEffect(() => {
    value.set(withTiming(target, { duration: DURATION.fill, easing: Easing.linear }));
  }, [target, value]);

  const fillStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: value.value }] }));

  return (
    <View style={[{ height: 4, borderRadius: 2, backgroundColor: COLORS.border, overflow: 'hidden' }, style]}>
      <Animated.View
        style={[{ width: '100%', height: '100%', backgroundColor: color, transformOrigin: 'left center' }, fillStyle]}
      />
    </View>
  );
}
