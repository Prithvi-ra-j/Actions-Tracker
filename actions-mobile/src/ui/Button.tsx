import { TextStyle, View, ViewStyle } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';
import { DotLoader } from './DotLoader';

export function Button({
  label,
  accessibilityLabel,
  onPress,
  secondary = false,
  dark = false,
  disabled = false,
  busy = false,
  style,
  textStyle,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  secondary?: boolean;
  dark?: boolean;
  disabled?: boolean;
  busy?: boolean;
  style?: ViewStyle;
  textStyle?: TextStyle;
}) {
  const backgroundColor = disabled || busy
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
      disabled={disabled || busy}
      accessibilityState={{ busy }}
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
        opacity: disabled && !busy ? 0.45 : 1,
      }, style]}
    >
      {busy ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <DotLoader color={COLORS.text} />
        <Text style={[{ ...TYPOGRAPHY.button, color: COLORS.text, flexShrink: 1 }, textStyle]}>{label}</Text>
      </View> : <Text style={[{ ...TYPOGRAPHY.button, color: textColor }, textStyle]}>{label}</Text>}
    </Pressable>
  );
}
