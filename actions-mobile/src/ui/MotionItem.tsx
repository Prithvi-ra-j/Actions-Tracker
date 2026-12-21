import { ReactNode, useMemo } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { CONTENT_STAGGER, CONTENT_STAGGER_CAP, DURATION, MOTION_EASING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';

export function MotionItem({
  children,
  index = 0,
  variant = 'rise',
  style,
}: {
  children: ReactNode;
  index?: number;
  variant?: 'rise' | 'pop';
  style?: StyleProp<ViewStyle>;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;

  const entering = useMemo(() => {
    const builder = variant === 'pop' ? ZoomIn : FadeInDown;
    return builder
      .delay(Math.min(index, CONTENT_STAGGER_CAP) * CONTENT_STAGGER)
      .duration(DURATION.enter)
      .easing(MOTION_EASING);
  }, [index, variant]);

  if (reduceMotion) return <View style={style}>{children}</View>;
  return <Animated.View entering={entering} style={style}>{children}</Animated.View>;
}
