import { TextStyle, View, ViewStyle } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';
import { DotLoader } from './DotLoader';

export function Button({
  label,
  accessibilityLabel,
  accessibilityState,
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
  accessibilityState?: { selected?: boolean };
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
      accessibilityState={{ ...accessibilityState, busy }}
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
        paddingVertical: 8,
        opacity: disabled && !busy ? 0.45 : 1,
      }, style]}
    >
      {busy ? <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        <DotLoader color={COLORS.text} />
        <Text variant="button" style={[{ color: COLORS.text, flexShrink: 1, textAlign: 'center' }, textStyle]}>{label}</Text>
      </View> : <Text variant="button" style={[{ color: textColor, textAlign: 'center' }, textStyle]}>{label}</Text>}
    </Pressable>
  );
}
