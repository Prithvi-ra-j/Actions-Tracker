import { Text, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { Pressable } from './Pressable';

export function Chip({
  label,
  selected = false,
  onPress,
  dot,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  dot?: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: RADII.chip,
        borderWidth: 1,
        borderColor: selected ? COLORS.accent : COLORS.surface2,
        backgroundColor: selected ? COLORS.surface2 : COLORS.surface,
        paddingHorizontal: 14,
      }}
    >
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      <Text style={{ color: COLORS.text, fontWeight: selected ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );
}
