import { AppText as Text } from './AppText';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { Pressable } from './Pressable';

export function Chip({
  label,
  selected = false,
  onPress,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: RADII.chip,
        borderWidth: 1,
        borderColor: selected ? COLORS.cream : COLORS.border,
        backgroundColor: selected ? COLORS.cream : 'transparent',
        paddingHorizontal: 14,
      }}
    >
      <Text style={{ color: selected ? COLORS.ink : COLORS.text, fontFamily: 'Geist_400Regular' }}>{label}</Text>
    </Pressable>
  );
}
