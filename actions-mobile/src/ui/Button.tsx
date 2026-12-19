import { ViewStyle } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';

export function Button({
  label,
  onPress,
  secondary = false,
  disabled = false,
  style,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={[{
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: RADII.control,
        backgroundColor: secondary ? COLORS.surface : COLORS.cream,
        borderWidth: secondary ? 1 : 0,
        borderColor: secondary ? COLORS.border : 'transparent',
        paddingHorizontal: 20,
        opacity: disabled ? 0.45 : 1,
      }, style]}
    >
      <Text style={{ ...TYPOGRAPHY.button, color: secondary ? COLORS.text : COLORS.ink }}>{label}</Text>
    </Pressable>
  );
}
