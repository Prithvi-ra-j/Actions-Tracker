import { useEffect } from 'react';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { DURATION, MOTION_EASING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK_LENGTH = 26;

/**
 * UI-thread stroke-drawn checkmark using Reanimated + react-native-svg.
 * Respects OS Reduce Motion and the app's Lite motion setting.
 */
export function AnimatedCheck({
  visible = true,
  size = 18,
  color,
  strokeWidth = 2.1,
}: {
  visible?: boolean;
  size?: number;
  color: string;
  strokeWidth?: number;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const progress = useSharedValue(visible ? (reduceMotion ? 1 : 0) : 0);

  useEffect(() => {
    if (!visible) {
      progress.value = 0;
      return;
    }
    if (reduceMotion) {
      progress.value = 1;
      return;
    }
    progress.value = 0;
    progress.value = withTiming(1, { duration: DURATION.state, easing: MOTION_EASING });
  }, [progress, reduceMotion, visible]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: CHECK_LENGTH * (1 - progress.value),
  }));

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <AnimatedPath
        d="m5 12.5 4.5 4.5L19 7.5"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={CHECK_LENGTH}
        animatedProps={animatedProps}
      />
    </Svg>
  );
}
