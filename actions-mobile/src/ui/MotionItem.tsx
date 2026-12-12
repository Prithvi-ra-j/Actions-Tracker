import { ReactNode, useMemo } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { CONTENT_STAGGER, MOTION_EASING } from '../theme/motion';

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
  const entering = useMemo(() => {
    const builder = variant === 'pop' ? ZoomIn : FadeInDown;
    return builder
      .delay(Math.min(index, 8) * CONTENT_STAGGER)
      .duration(600)
      .easing(MOTION_EASING);
  }, [index, variant]);

  return <Animated.View entering={entering} style={style}>{children}</Animated.View>;
}
