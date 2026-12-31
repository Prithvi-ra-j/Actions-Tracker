import { ReactNode, useMemo } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import Animated, { FadeInDown, ZoomIn, useReducedMotion } from 'react-native-reanimated';
import { CONTENT_STAGGER, CONTENT_STAGGER_CAP, DURATION, MOTION_EASING } from '../theme/motion';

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
  const reduceMotion = useReducedMotion();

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
