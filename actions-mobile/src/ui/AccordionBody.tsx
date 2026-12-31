import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useReducedMotion } from 'react-native-reanimated';
import { DURATION, SPRING } from '../theme/motion';

const unfold = LinearTransition.springify().damping(SPRING.sheet.damping).stiffness(SPRING.sheet.stiffness);

export function AccordionBody({ open, children }: { open: boolean; children: ReactNode }) {
  const animate = !useReducedMotion();
  return (
    <Animated.View layout={animate ? unfold : undefined} style={styles.frame} pointerEvents={open ? 'auto' : 'none'}
      accessibilityElementsHidden={!open} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}>
      {open ? <Animated.View entering={animate ? FadeIn.duration(DURATION.navFade) : undefined}
        exiting={animate ? FadeOut.duration(DURATION.press) : undefined}>{children}</Animated.View> : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({ frame: { overflow: 'hidden' } });
