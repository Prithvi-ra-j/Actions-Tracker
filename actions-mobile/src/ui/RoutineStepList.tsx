import { type ReactNode, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable as NativePressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { selectionHaptic } from '../native/haptics';
import { COLORS } from '../theme/colors';
import { DURATION, SPRING } from '../theme/motion';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { PrototypeIcon } from './PrototypeIcon';

type Step = { id: string; name: string; controls: ReactNode };
const settle = LinearTransition.springify().damping(SPRING.sheet.damping).stiffness(SPRING.sheet.stiffness);

export function RoutineStepList({ steps, disabled, onReorder }: {
  steps: Step[];
  disabled: boolean;
  onReorder: (source: string, target: string) => void;
}) {
  const [options, setOptions] = useState<string | null>(null);
  const centers = useRef(new Map<string, number>());
  const osReduced = useReducedMotion();

  function move(step: Step, target: Step | undefined) {
    if (disabled || !target || step.id === target.id) return;
    onReorder(step.id, target.id);
    const position = steps.findIndex(item => item.id === target.id) + 1;
    AccessibilityInfo.announceForAccessibility(`${step.name} moved to step ${position} of ${steps.length}`);
  }

  function drop(step: Step, distance: number) {
    const origin = centers.current.get(step.id);
    if (origin === undefined) return;
    const end = origin + distance;
    let closest = step;
    let margin = Math.abs(distance);
    for (const other of steps) {
      const center = centers.current.get(other.id);
      if (center === undefined || Math.abs(center - end) >= margin) continue;
      margin = Math.abs(center - end);
      closest = other;
    }
    move(step, closest);
  }

  if (!steps.length) return null;
  return (
    <View style={styles.list}>
      <Text accessibilityRole="header" style={styles.heading}>Steps</Text>
      {steps.map((step, index) => {
        const expanded = options === step.id;
        return (
          <RoutineStep key={step.id} step={step} canReorder={steps.length > 1 && !disabled} expanded={expanded}
            animated={!osReduced} onToggle={() => setOptions(expanded ? null : step.id)}
            onMeasure={center => centers.current.set(step.id, center)} onDrop={distance => drop(step, distance)}
            onEarlier={index > 0 ? () => move(step, steps[index - 1]) : undefined}
            onLater={index + 1 < steps.length ? () => move(step, steps[index + 1]) : undefined} />
        );
      })}
    </View>
  );
}

function RoutineStep({ step, canReorder, expanded, animated, onToggle, onMeasure, onDrop, onEarlier, onLater }: {
  step: Step;
  canReorder: boolean;
  expanded: boolean;
  animated: boolean;
  onToggle: () => void;
  onMeasure: (center: number) => void;
  onDrop: (distance: number) => void;
  onEarlier?: () => void;
  onLater?: () => void;
}) {
  const translation = useSharedValue(0);
  const dragging = useSharedValue(false);
  const pan = Gesture.Pan().enabled(canReorder).activateAfterLongPress(DURATION.navSwap)
    .onStart(() => { dragging.set(true); scheduleOnRN(selectionHaptic); })
    .onUpdate(event => translation.set(event.translationY))
    .onEnd((event, success) => { if (success) scheduleOnRN(onDrop, event.translationY); })
    .onFinalize(() => { dragging.set(false); translation.set(0); });
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: translation.get() }], zIndex: dragging.get() ? 10 : 0,
    borderColor: dragging.get() ? COLORS.creamMuted : COLORS.border,
  }));

  return (
    <Animated.View layout={animated ? settle : undefined} style={[styles.step, lift]}
      onLayout={({ nativeEvent: { layout } }) => onMeasure(layout.y + layout.height / 2)}>
      <View style={styles.header}>
        <Text style={styles.stepName}>{step.name}</Text>
        {canReorder ? <GestureDetector gesture={pan}>
          <NativePressable accessibilityRole="button" accessibilityLabel={`Reorder ${step.name}`}
            accessibilityHint="Hold and drag, or open move options" accessibilityState={{ expanded }} onPress={onToggle}
            style={({ pressed }) => [styles.handle, pressed && styles.pressed]}>
            <PrototypeIcon name="grip" size={20} color={COLORS.text} />
          </NativePressable>
        </GestureDetector> : null}
      </View>
      {canReorder && expanded ? <View style={styles.controls}>
        {onEarlier ? <Button label="Move up" accessibilityLabel={`Move ${step.name} up`} secondary onPress={onEarlier} /> : null}
        {onLater ? <Button label="Move down" accessibilityLabel={`Move ${step.name} down`} secondary onPress={onLater} /> : null}
      </View> : null}
      <View style={styles.controls}>{step.controls}</View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { gap: SPACE.xs },
  heading: { ...TYPOGRAPHY.sectionTitle, color: COLORS.text },
  step: { padding: SPACE.xs, gap: SPACE.xs, backgroundColor: COLORS.surface, borderRadius: RADII.chip, borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, paddingLeft: SPACE.xxs },
  stepName: { flex: 1, ...TYPOGRAPHY.body, color: COLORS.text },
  handle: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: RADII.chip, backgroundColor: COLORS.surface2 },
  pressed: { backgroundColor: COLORS.selectedSurface },
  controls: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs },
});
