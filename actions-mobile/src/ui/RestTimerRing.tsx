import { useEffect } from 'react';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { COLORS } from '../theme/colors';
import { MOTION_EASING } from '../theme/motion';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/**
 * Radial SVG countdown ring for the Body → Train sticky rest timer pill.
 * Animates strokeDashoffset on the UI thread with zero layout thrashing.
 */
export function RestTimerRing({
  progress,
  size = 28,
  strokeWidth = 2.6,
  color = COLORS.accent,
}: {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
}) {
  const reduced = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const value = useSharedValue(clamped);

  useEffect(() => {
    value.set(reduced ? clamped : withTiming(clamped, { duration: 380, easing: MOTION_EASING }));
  }, [clamped, reduced, value]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * (1 - value.get()),
  }));

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={COLORS.border}
        strokeWidth={strokeWidth}
        fill="none"
      />
      <AnimatedCircle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        fill="none"
        strokeDasharray={circumference}
        animatedProps={animatedProps}
        originX={size / 2}
        originY={size / 2}
        rotation={-90}
      />
    </Svg>
  );
}
