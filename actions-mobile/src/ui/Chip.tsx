import { Text, View } from 'react-native';
import { COLORS } from '../theme/colors';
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
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: selected ? COLORS.cream : COLORS.border,
        backgroundColor: selected ? COLORS.cream : 'transparent',
        paddingHorizontal: 14,
      }}
    >
      {dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dot }} /> : null}
      <Text style={{ color: selected ? COLORS.ink : COLORS.text, fontFamily: 'Geist_400Regular' }}>{label}</Text>
    </Pressable>
  );
}
