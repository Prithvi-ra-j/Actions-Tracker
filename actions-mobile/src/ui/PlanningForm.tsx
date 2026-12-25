import { StyleSheet, TextInputProps, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { AppTextInput } from './AppTextInput';

export const planningStyles = StyleSheet.create({
  display: { ...TYPOGRAPHY.display, color: COLORS.text },
  heading: { ...TYPOGRAPHY.title, color: COLORS.text },
  label: { ...TYPOGRAPHY.label, color: COLORS.muted },
  text: { ...TYPOGRAPHY.body, color: COLORS.text },
  muted: { ...TYPOGRAPHY.body, color: COLORS.muted },
  stack: { gap: SPACE.md },
  card: {
    gap: SPACE.sm, padding: SPACE.md, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: RADII.card, backgroundColor: COLORS.surface,
  },
  row: { minHeight: 48, justifyContent: 'center', paddingVertical: SPACE.xs },
  input: {
    minHeight: 48, borderWidth: 1, borderColor: COLORS.border, borderRadius: RADII.control,
    paddingHorizontal: SPACE.sm, paddingVertical: SPACE.xs, backgroundColor: COLORS.bg,
  },
});

export function PlanningField({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: SPACE.xxs }}>
      <Text style={planningStyles.muted}>{label}</Text>
      <AppTextInput accessibilityLabel={label} {...props} style={planningStyles.input} />
    </View>
  );
}
