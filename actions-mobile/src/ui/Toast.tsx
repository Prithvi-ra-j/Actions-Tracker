import { useEffect, useRef } from 'react';
import Animated, { FadeInDown, FadeOutDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../theme/colors';
import { DURATION, EXIT_EASING, MOTION_EASING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';

export function Toast({
  message,
  action,
  onAction,
  onDismiss,
  duration = 6500,
  toastKey,
}: {
  message: string;
  action?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  duration?: number;
  toastKey?: string | number;
}) {
  const insets = useSafeAreaInsets();
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const dismissRef = useRef(onDismiss);
  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!duration || duration <= 0) return;
    const timer = setTimeout(() => {
      dismissRef.current?.();
    }, duration);
    return () => clearTimeout(timer);
  }, [message, toastKey, duration]);

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeInDown.duration(DURATION.enter).easing(MOTION_EASING)}
      exiting={reduceMotion ? undefined : FadeOutDown.duration(DURATION.navSwap).easing(EXIT_EASING)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        left: SPACE.md,
        right: SPACE.md,
        bottom: insets.bottom + 94,
        minHeight: 54,
        borderRadius: RADII.control,
        backgroundColor: COLORS.cream,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 6,
        borderWidth: 1,
        borderColor: COLORS.border,
        shadowColor: COLORS.shadow,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.45,
        shadowRadius: 12,
        elevation: 10,
        zIndex: 50,
      }}
    >
      <Text style={{ ...TYPOGRAPHY.button, color: COLORS.ink, flex: 1 }}>{message}</Text>
      {action && onAction ? (
        <Pressable
          accessibilityLabel={action}
          pressSize="control"
          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
          onPress={onAction}
          style={{
            minHeight: 44,
            paddingHorizontal: 14,
            marginLeft: 12,
            borderRadius: RADII.control,
            backgroundColor: COLORS.darkButton,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ ...TYPOGRAPHY.button, color: COLORS.cream, fontSize: 13 }}>{action}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
