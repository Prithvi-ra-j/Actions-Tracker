import { useEffect, useState } from 'react';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AccordionBody } from './AccordionBody';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';
import { PrototypeIcon } from './PrototypeIcon';

export function SelectField<Value extends string>({ label, options, value, onChange, disabled }: {
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const expanded = open && !disabled;
  const selected = options.find(option => option.value === value);

  useEffect(() => {
    if (!expanded) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setOpen(false);
      return true;
    });
    return () => subscription.remove();
  }, [expanded]);

  return (
    <View>
      <Pressable accessibilityRole="combobox" accessibilityLabel={`${label}, ${selected?.label ?? 'Choose an option'}`}
        accessibilityState={{ expanded }} disabled={disabled} onPress={() => {
          if (!expanded) Keyboard.dismiss();
          setOpen(!expanded);
        }}
        haptic="selection" style={styles.trigger}>
        <View style={styles.textBlock}>
          <Text style={styles.caption}>{label}</Text>
          <Text style={styles.value}>{selected?.label ?? 'Choose an option'}</Text>
        </View>
        <PrototypeIcon name={expanded ? 'up' : 'down'} color={COLORS.muted} size={18} />
      </Pressable>
      <AccordionBody open={expanded}>
        <View style={styles.panel}>
          {options.map(option => (
            <Pressable key={option.value} accessibilityLabel={option.label} accessibilityState={{ selected: option.value === value }}
              onPress={() => { onChange(option.value); setOpen(false); }} haptic="selection"
              style={[styles.option, option.value === value && styles.selected]}>
              <Text style={styles.optionText}>{option.label}</Text>
              {option.value === value ? <PrototypeIcon name="check" color={COLORS.cream} size={18} /> : null}
            </Pressable>
          ))}
        </View>
      </AccordionBody>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { minHeight: 48, padding: SPACE.sm, borderRadius: RADII.chip, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  textBlock: { flex: 1, gap: SPACE.xxs },
  caption: { ...TYPOGRAPHY.fieldLabel, color: COLORS.muted },
  value: { ...TYPOGRAPHY.body, color: COLORS.text },
  panel: { marginTop: SPACE.xxs, padding: SPACE.xxs, borderRadius: RADII.row, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface },
  option: { minHeight: 48, gap: SPACE.xs, paddingHorizontal: SPACE.sm, alignItems: 'center', flexDirection: 'row', borderRadius: RADII.chip },
  selected: { backgroundColor: COLORS.selectedSurface },
  optionText: { flex: 1, ...TYPOGRAPHY.body, color: COLORS.text },
});
