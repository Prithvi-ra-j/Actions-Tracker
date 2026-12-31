import { TextInput as NativeTextInput, TextInputProps } from 'react-native';
import { COLORS } from '../theme/colors';
import { TYPOGRAPHY } from '../theme/typography';

export function AppTextInput({
  style,
  placeholderTextColor = COLORS.muted,
  selectionColor = COLORS.accent,
  ...props
}: TextInputProps) {
  return (
    <NativeTextInput
      {...props}
      placeholderTextColor={placeholderTextColor}
      selectionColor={selectionColor}
      style={[{ ...TYPOGRAPHY.input, color: COLORS.text }, style]}
    />
  );
}
