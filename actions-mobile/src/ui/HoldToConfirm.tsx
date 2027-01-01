import { useState } from 'react';
import { Alert, View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { COLORS } from '../theme/colors';
import { DURATION, MOTION_EASING } from '../theme/motion';
import { RADII } from '../theme/radii';
import { AppText as Text } from './AppText';
import { PrototypeIcon } from './PrototypeIcon';
import { heavyHaptic } from '../native/haptics';
import { Button } from './Button';

export function HoldToConfirm({
  label,
  onConfirm,
  destructive = false,
  disabled = false,
}: {
  label: string;
  onConfirm: () => void;
  destructive?: boolean;
  disabled?: boolean;
}) {
  const progress = useSharedValue(0);
  const reduceMotion = useReducedMotion();
  const [holding, setHolding] = useState(false);
  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.value }],
  }));

  async function confirm() {
    if (disabled) return;
    await heavyHaptic();
    onConfirm();
  }

  const gesture = Gesture.LongPress()
    .enabled(!disabled)
    .minDuration(DURATION.hold)
    .onBegin(() => {
      runOnJS(setHolding)(true);
      if (reduceMotion) progress.set(1);
      else progress.set(withTiming(1, { duration: DURATION.hold, easing: MOTION_EASING }));
    })
    .onEnd((_event, success) => {
      runOnJS(setHolding)(false);
      progress.set(withTiming(0, { duration: DURATION.press, easing: MOTION_EASING }));
      if (success) runOnJS(confirm)();
    })
    .onFinalize(() => {
      runOnJS(setHolding)(false);
      progress.set(withTiming(0, { duration: DURATION.press, easing: MOTION_EASING }));
    });

  return (
    <View style={{ gap: 8 }}>
      <GestureDetector gesture={gesture}>
      <View
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        accessibilityLabel={`${label}. Hold for 600 milliseconds to confirm.`}
        accessibilityHint="Long press for 600 milliseconds to confirm"
        accessibilityActions={disabled ? undefined : [{ name: 'longpress', label: `Confirm ${label}` }]}
        onAccessibilityAction={event => {
          if (!disabled && event.nativeEvent.actionName === 'longpress') openConfirmation();
        }}
        style={{
          minHeight: 48,
          borderRadius: RADII.control,
          backgroundColor: destructive ? COLORS.accentSoft : COLORS.surface2,
          borderWidth: destructive ? 1 : 0,
          borderColor: destructive ? COLORS.accentBorder : 'transparent',
          opacity: disabled ? 0.5 : 1,
          overflow: 'hidden',
          flexDirection: 'row',
          gap: 8,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 14,
        }}
      >
        <Animated.View
          style={[
            barStyle,
            {
              position: 'absolute',
              left: 0,
              right: 0,
              top: 0,
              bottom: 0,
              backgroundColor: COLORS.danger,
              transformOrigin: 'left center',
            },
          ]}
        />
        {destructive ? <PrototypeIcon name="trash" size={16} color={holding ? COLORS.white : COLORS.danger} /> : null}
        <Text variant="itemTitle" style={{ color: holding ? COLORS.white : destructive ? COLORS.danger : COLORS.text }}>
          {holding ? 'Keep holding…' : label}
        </Text>
      </View>
      </GestureDetector>
      <Button label="Confirm without holding" accessibilityLabel={`Review confirmation for ${label}`} secondary disabled={disabled} onPress={openConfirmation} />
    </View>
  );

  function openConfirmation() {
    if (disabled) return;
    const action = label.replace(/^Hold to /i, '');
    Alert.alert('Confirm action', `Do you want to ${action}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Confirm', style: destructive ? 'destructive' : 'default', onPress: () => void confirm() },
    ], { cancelable: true });
  }
}
