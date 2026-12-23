import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';
import { COLORS } from '../../theme/colors';
import { CEREMONY_DURATION, DURATION, MOTION_EASING, SPRING } from '../../theme/motion';
import { useMotionPreference } from '../../theme/MotionPreference';

const LOGO_ROWS = [
  '01000',
  '01110',
  '10001',
  '10001',
  '11111',
  '10001',
  '10001',
  '10001',
];

type DotCell = { key: string; active: boolean; accent: boolean; delay: number };

const TOTAL_ACTIVE_DOTS = LOGO_ROWS.reduce(
  (sum, row) => sum + row.split('').filter(cell => cell === '1').length,
  0,
);

const COMPUTED_ROWS: DotCell[][] = (() => {
  let order = 0;
  return LOGO_ROWS.map((row, rowIndex) =>
    row.split('').map((cell, colIndex) => {
      const active = cell === '1';
      const accent = rowIndex === 0 && active;
      let delay = 0;
      if (active) {
        delay = accent
          ? TOTAL_ACTIVE_DOTS * CEREMONY_DURATION.bootDotStagger + 90
          : order * CEREMONY_DURATION.bootDotStagger;
        order += 1;
      }
      return { key: `${rowIndex}-${colIndex}`, active, accent, delay };
    }),
  );
})();

function MatrixDot({ active, accent, delay, reduceMotion, size }: { active: boolean; accent: boolean; delay: number; reduceMotion: boolean; size: number }) {
  const opacity = useSharedValue(active ? (reduceMotion ? 1 : 0) : 0);
  const scale = useSharedValue(active ? (reduceMotion ? 1 : 0.3) : 0);

  useEffect(() => {
    if (!active) return;
    if (reduceMotion) {
      opacity.value = withTiming(1, { duration: DURATION.navSwap, easing: MOTION_EASING });
      scale.value = 1;
      return;
    }
    opacity.value = withDelay(delay, withTiming(1, { duration: DURATION.state, easing: MOTION_EASING }));
    scale.value = withDelay(delay, withSpring(1, accent ? SPRING.pop : SPRING.snap));
  }, [accent, active, delay, opacity, reduceMotion, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  if (!active) return <View style={{ width: size, height: size }} />;
  return (
    <Animated.View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: accent ? COLORS.accent : COLORS.text,
        },
        animatedStyle,
      ]}
    />
  );
}

/**
 * Signature Actions dot-matrix "A" emblem with staggered boot reveal.
 * Ember apex dot lands last so the mark reads with quiet craft.
 */
export function DotMatrixMark({ size = 7, gap = 5 }: { size?: number; gap?: number }) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ gap }}
    >
      {COMPUTED_ROWS.map((row, rowIndex) => (
        <View key={rowIndex} style={{ flexDirection: 'row', gap }}>
          {row.map(dot => (
            <MatrixDot
              key={dot.key}
              active={dot.active}
              accent={dot.accent}
              delay={dot.delay}
              reduceMotion={reduceMotion}
              size={size}
            />
          ))}
        </View>
      ))}
    </View>
  );
}
