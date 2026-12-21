import { useEffect, useState } from 'react';
import { TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { DURATION } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';
import { AppText as Text } from './AppText';

/**
 * Smoothly counts up/down to a target integer while respecting reduced motion.
 * Always pairs explicit generous lineHeight so Instrument Serif glyphs never clip on Android.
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
  const [shown, setShown] = useState(value);

  useEffect(() => {
    if (reduceMotion) return;
    const start = performance.now();
    const duration = Math.min(DURATION.count, 420);
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(value * eased));
      if (t < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reduceMotion, value]);

  const fontSize = style?.fontSize ?? 34;
  return (
    <Text
      style={[
        {
          fontFamily: 'InstrumentSerif_400Regular',
          fontSize,
          lineHeight: Math.ceil(fontSize * 1.32),
          includeFontPadding: true,
        },
        style,
      ]}
    >
      {reduceMotion ? value : shown}
    </Text>
  );
}
