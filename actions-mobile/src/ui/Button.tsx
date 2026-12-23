import { TextStyle, ViewStyle } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';

export function Button({
  label,
  accessibilityLabel,
  onPress,
  secondary = false,
  dark = false,
  disabled = false,
  style,
  textStyle,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  secondary?: boolean;
  dark?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}) {
  const backgroundColor = disabled
    ? secondary
      ? COLORS.surface
      : COLORS.surface2
    : dark
      ? COLORS.darkButton
      : secondary
        ? COLORS.surface
        : COLORS.cream;
  const textColor = disabled
    ? COLORS.disabledText
    : dark
      ? COLORS.cream
      : secondary
        ? COLORS.text
        : COLORS.ink;
  const borderWidth = secondary || (disabled && !dark) ? 1 : 0;
  const borderColor = secondary || disabled ? COLORS.border : 'transparent';

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      disabled={disabled}
      onPress={onPress}
      style={[{
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: RADII.control,
        backgroundColor,
        borderWidth,
        borderColor,
        paddingHorizontal: 20,
        opacity: disabled ? 0.45 : 1,
      }, style]}
    >
      <Text style={[{ ...TYPOGRAPHY.button, color: textColor }, textStyle]}>{label}</Text>
    </Pressable>
  );
}
