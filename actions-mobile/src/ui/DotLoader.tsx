import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { DURATION } from '../theme/motion';

const dots = [0, 1, 2, 2, 3, 4] as const;

function Dot({ index, color, animate }: { index: number; color: string; animate: boolean }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    if (animate) opacity.set(withDelay(index * DURATION.press, withRepeat(withTiming(0.25, { duration: DURATION.count }), -1, true)));
    else opacity.set(1);
    return () => cancelAnimation(opacity);
  }, [animate, index, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.get() }));
  return <Animated.View style={[{ width: 4, height: 4, borderRadius: 2, backgroundColor: color }, style]} />;
}

export function DotLoader({ color }: { color: string }) {
  const osReduced = useReducedMotion();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: 16, flexDirection: 'row', flexWrap: 'wrap', gap: 2 }}>
      {dots.map((index, position) => <Dot key={position} index={index} color={color} animate={!osReduced} />)}
    </View>
  );
}
