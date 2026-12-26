import { useEffect } from 'react';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { COLORS } from '../theme/colors';
import { SPRING } from '../theme/motion';
import { useMotionPreference } from '../theme/MotionPreference';
import { Pressable } from './Pressable';

/**
 * Editorial pill toggle matching the warm obsidian / cream / ember design system
 * (replaces stock Android Material Switch).
 */
export function Toggle({
  value,
  onValueChange,
  disabled = false,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (next: boolean) => void;
  disabled?: boolean;
  accessibilityLabel: string;
}) {
  const osReduced = useReducedMotion();
  const { liteMotion } = useMotionPreference();
  const reduceMotion = osReduced || liteMotion;
  const knobX = useSharedValue(value ? 20 : 0);

  useEffect(() => {
    knobX.set(reduceMotion ? (value ? 20 : 0) : withSpring(value ? 20 : 0, SPRING.snap));
  }, [knobX, reduceMotion, value]);

  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: knobX.get() }],
  }));

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      haptic="selection"
      pressSize="icon"
      hitSlop={{ top: 9, bottom: 9, left: 0, right: 0 }}
      onPress={() => onValueChange(!value)}
      style={{
        width: 50,
        height: 30,
        borderRadius: 15,
        padding: 3,
        justifyContent: 'center',
        backgroundColor: value ? COLORS.accent : COLORS.bg,
        borderWidth: 1,
        borderColor: value ? COLORS.accent : COLORS.border,
        opacity: disabled ? 0.45 : 1,
      }}
    >
      <Animated.View
        style={[
          {
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: value ? COLORS.cream : COLORS.muted,
          },
          knobStyle,
        ]}
      />
    </Pressable>
  );
}
