import { type ComponentRef, useRef, useState } from 'react';
import { Keyboard, Modal, Pressable as NativePressable, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseReminderTime } from '../native/notifications';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { Pressable } from './Pressable';
import { PrototypeIcon } from './PrototypeIcon';

type Time = ReturnType<typeof parseReminderTime>;
const hours = Array.from({ length: 24 }, (_, index) => index);
const minutes = Array.from({ length: 60 }, (_, index) => index);
const maxDigitScale = 1.8;
const twoDigits = (number: number) => String(number).padStart(2, '0');

// The centered selection band follows the beUI wheel interaction.
// https://beui.dev/react-native/wheel-picker
function Wheel({ label, options, value, onChange, reduceMotion, rowHeight }: {
  label: string;
  options: number[];
  value: number;
  onChange: (value: number) => void;
  reduceMotion: boolean;
  rowHeight: number;
}) {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const dragging = useRef(false);
  const initialized = useRef(false);
  const [initialOffset] = useState(() => ({ x: 0, y: value * rowHeight }));
  const last = options.length - 1;

  function select(next: number) {
    const position = Math.max(0, Math.min(last, next));
    dragging.current = false;
    onChange(position);
    scroll.current?.scrollTo({ y: position * rowHeight, animated: !reduceMotion });
  }

  return (
    <View style={styles.wheelColumn}>
      <Text accessibilityElementsHidden importantForAccessibility="no" style={styles.caption}>{label}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: last, now: value, text: twoDigits(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={event => {
          const action = event.nativeEvent.actionName;
          if (action === 'increment' || action === 'decrement') select(value + (action === 'increment' ? 1 : -1));
        }}
        style={[styles.wheel, { height: rowHeight * 3 }]}
      >
        <View pointerEvents="none" style={[styles.selection, { top: rowHeight, height: rowHeight }]} />
        <ScrollView
          ref={scroll}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.scroll}
          contentContainerStyle={{ paddingVertical: rowHeight }}
          contentOffset={initialOffset}
          onContentSizeChange={() => {
            if (initialized.current) return;
            initialized.current = true;
            scroll.current?.scrollTo({ y: initialOffset.y, animated: false });
          }}
          contentInsetAdjustmentBehavior="never"
          showsVerticalScrollIndicator={false}
          bounces={false}
          overScrollMode="never"
          decelerationRate="fast"
          disableIntervalMomentum={reduceMotion}
          snapToInterval={rowHeight}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => { dragging.current = true; }}
          onScroll={event => {
            if (!dragging.current) return;
            const index = Math.round(event.nativeEvent.contentOffset.y / rowHeight);
            const next = Math.max(0, Math.min(last, index));
            onChange(next);
          }}
        >
          {options.map(option => (
            <NativePressable key={option} accessible={false} onPress={() => select(option)} style={[styles.option, { height: rowHeight }]}>
              <Text maxFontSizeMultiplier={maxDigitScale} style={[styles.digits, { color: option === value ? COLORS.text : COLORS.muted }]}>{twoDigits(option)}</Text>
            </NativePressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

export function TimeWheelField({ label, title = label, value, onChange, disabled = false, style }: {
  label: string;
  title?: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const [draft, setDraft] = useState<Time | null>(null);
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const rowHeight = Math.max(48, Math.ceil(32 * Math.min(fontScale, maxDigitScale)));
  const close = () => setDraft(null);

  function update(part: keyof Time, next: number) {
    setDraft(current => current && current[part] !== next ? { ...current, [part]: next } : current);
  }

  return (
    <View style={style}>
      <Pressable accessibilityLabel={`${title}, ${value}`} accessibilityState={{ expanded: draft !== null }} disabled={disabled} onPress={() => {
        Keyboard.dismiss();
        setDraft(parseReminderTime(value));
      }} style={[styles.trigger, disabled && styles.disabled]}>
        <View style={styles.fieldText}>
          <Text style={styles.caption}>{label}</Text>
          <Text style={styles.fieldValue}>{value}</Text>
        </View>
        <PrototypeIcon name="down" size={16} color={COLORS.muted} />
      </Pressable>
      {draft ? (
        <Modal visible transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={close}>
          <View style={[styles.modal, { paddingTop: Math.max(insets.top, SPACE.md), paddingBottom: Math.max(insets.bottom, SPACE.md) }]}>
            <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
              <NativePressable style={StyleSheet.absoluteFill} onPress={close} />
            </View>
            <View accessibilityViewIsModal onAccessibilityEscape={close} style={styles.panel}>
              <Text accessibilityRole="header" style={styles.title}>{title}</Text>
              <View style={styles.columns}>
                <Wheel label="Hour" options={hours} value={draft.hour} onChange={next => update('hour', next)} reduceMotion={reduceMotion} rowHeight={rowHeight} />
                <Wheel label="Minute" options={minutes} value={draft.minute} onChange={next => update('minute', next)} reduceMotion={reduceMotion} rowHeight={rowHeight} />
              </View>
              <View style={styles.buttons}>
                <Button label="Cancel" secondary onPress={close} style={styles.button} />
                <Button label="Set time" onPress={() => {
                  onChange(`${twoDigits(draft.hour)}:${twoDigits(draft.minute)}`);
                  close();
                }} style={styles.button} />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, padding: SPACE.sm, borderRadius: RADII.chip, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg },
  disabled: { opacity: 0.55 },
  fieldText: { flex: 1, gap: SPACE.xxs },
  fieldValue: { ...TYPOGRAPHY.body, color: COLORS.text, fontVariant: ['tabular-nums'] },
  caption: { ...TYPOGRAPHY.label, color: COLORS.muted },
  modal: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: SPACE.md, backgroundColor: COLORS.overlay },
  panel: { width: '100%', maxWidth: 380, gap: SPACE.md, padding: SPACE.md, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADII.sheet, backgroundColor: COLORS.surface },
  title: { ...TYPOGRAPHY.title, color: COLORS.text },
  columns: { flexDirection: 'row', gap: SPACE.xs },
  wheelColumn: { flex: 1, alignItems: 'center', gap: SPACE.xs },
  wheel: { alignSelf: 'stretch', overflow: 'hidden' },
  scroll: { flex: 1 },
  selection: { position: 'absolute', left: 0, right: 0, borderRadius: RADII.chip, backgroundColor: COLORS.selectedSurface },
  option: { alignItems: 'center', justifyContent: 'center' },
  digits: { ...TYPOGRAPHY.title, fontFamily: 'GeistMono_500Medium', fontVariant: ['tabular-nums'] },
  buttons: { flexDirection: 'row', gap: SPACE.xs },
  button: { flex: 1 },
});
