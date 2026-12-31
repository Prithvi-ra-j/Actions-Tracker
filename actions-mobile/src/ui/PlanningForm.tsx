import { StyleSheet, TextInputProps, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { AppTextInput } from './AppTextInput';
import { Pressable } from './Pressable';
import { PrototypeIcon } from './PrototypeIcon';

export const planningStyles = StyleSheet.create({
  display: { ...TYPOGRAPHY.screenTitle, color: COLORS.text },
  heading: { ...TYPOGRAPHY.sectionTitle, color: COLORS.text },
  label: { ...TYPOGRAPHY.caption, color: COLORS.muted },
  text: { ...TYPOGRAPHY.body, color: COLORS.text },
  muted: { ...TYPOGRAPHY.bodySmall, color: COLORS.muted },
  stack: { gap: SPACE.md },
  card: {
    gap: SPACE.sm, padding: SPACE.md, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADII.card, backgroundColor: COLORS.surface,
  },
  row: { minHeight: 48, justifyContent: 'center', paddingVertical: SPACE.xs },
  itemHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  itemText: { flex: 1, minWidth: 0, gap: SPACE.xxs },
  itemOptions: {
    width: 48, height: 48, alignItems: 'center', justifyContent: 'center',
    borderRadius: RADII.control,
  },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADII.control,
    paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, backgroundColor: COLORS.bg,
  },
});

export function PlanningItemOptions({ name, expanded, disabled, onPress, paper = false }: {
  name: string;
  expanded: boolean;
  disabled: boolean;
  onPress: () => void;
  paper?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={`Options for ${name}`}
      accessibilityState={{ expanded }}
      disabled={disabled}
      haptic="selection"
      pressSize="icon"
      onPress={onPress}
      style={planningStyles.itemOptions}
    >
      <View style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: RADII.pill,
        backgroundColor: paper ? COLORS.selectedCream : expanded ? COLORS.selectedSurface : COLORS.surface2 }}>
        <PrototypeIcon name="more" size={20} color={paper ? disabled ? COLORS.creamMuted : COLORS.ink : disabled ? COLORS.disabledText : COLORS.text} />
      </View>
    </Pressable>
  );
}

export function PlanningField({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: SPACE.xxs }}>
      <Text variant="fieldLabel" style={{ color: COLORS.muted }}>{label}</Text>
      <AppTextInput accessibilityLabel={label} {...props} style={[planningStyles.input, props.style]} />
    </View>
  );
}
