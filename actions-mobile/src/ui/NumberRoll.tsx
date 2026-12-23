import { useEffect, useRef } from 'react';
import { TextStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { SPRING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';
import { AppText as Text } from './AppText';

/**
 * Lightweight animated number readout with District-style vertical settle and generous Android serif lineHeight.
 * Runs purely on the UI thread via transform/opacity — zero extra React re-renders or setState in effects.
 */
export function NumberRoll({
  value,
  style,
}: {
  value: number;
  style?: TextStyle;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const previousRef = useRef(value);
  const translateY = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    const previous = previousRef.current;
    previousRef.current = value;
    if (value === previous || reduceMotion) return;
    const direction = value > previous ? 1 : -1;
    translateY.value = direction * 8;
    opacity.value = 0.25;
    translateY.value = withSpring(0, SPRING.snap);
    opacity.value = withSpring(1, SPRING.gentle);
  }, [opacity, reduceMotion, translateY, value]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  const fontSize = style?.fontSize ?? 34;
  return (
    <Animated.View style={animatedStyle}>
      <Text
        style={[
          {
            fontFamily: 'InstrumentSerif_400Regular',
            fontSize,
            lineHeight: Math.ceil(fontSize * 1.32),
            includeFontPadding: true,
            fontVariant: ['tabular-nums'],
          },
          style,
        ]}
      >
        {value}
      </Text>
    </Animated.View>
  );
}
