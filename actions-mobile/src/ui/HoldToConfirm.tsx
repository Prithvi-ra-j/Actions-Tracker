import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { COLORS } from '../theme/colors';
import { DURATION } from '../theme/motion';
import { RADII } from '../theme/radii';
import { AppText as Text } from './AppText';
import { heavyHaptic } from '../native/haptics';

export function HoldToConfirm({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const progress = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [holding, setHolding] = useState(false);
  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function confirm() {
    await heavyHaptic();
    onConfirm();
  }

  const gesture = Gesture.LongPress()
    .minDuration(600)
    .onStart(() => {
      runOnJS(setHolding)(true);
      progress.value = withTiming(1, { duration: DURATION.hold });
    })
    .onEnd(() => {
      runOnJS(setHolding)(false);
      progress.value = withTiming(0, { duration: DURATION.press });
      runOnJS(confirm)();
    })
    .onFinalize(() => {
      runOnJS(setHolding)(false);
      progress.value = withTiming(0, { duration: DURATION.press });
    });

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessibilityRole="button"
        accessibilityLabel={`${label}. Hold for 600 milliseconds to confirm.`}
        style={{ minHeight: 48, borderRadius: RADII.control, backgroundColor: COLORS.surface2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
      >
        <Animated.View style={[barStyle, { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: COLORS.danger }]} />
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_600SemiBold' }}>{holding ? 'Keep holding...' : label}</Text>
      </View>
    </GestureDetector>
  );
}
