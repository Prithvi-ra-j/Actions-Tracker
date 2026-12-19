import { View } from 'react-native';
import { router } from 'expo-router';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';

const filters = [
  { key: 'goals', label: 'Goals', href: '/goals' },
  { key: 'learn', label: 'Learning', href: '/learn' },
] as const;

export function ChapterFilter({ selected }: { selected: 'goals' | 'learn' }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
      {filters.map(filter => {
        const on = filter.key === selected;
        return (
          <Pressable key={filter.key} accessibilityLabel={filter.label} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => { if (!on) router.navigate(filter.href); }} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 15, borderRadius: RADII.chip, borderWidth: 1, borderColor: on ? COLORS.cream : COLORS.border, backgroundColor: on ? COLORS.cream : 'transparent' }}>
            <Text style={{ color: on ? COLORS.ink : COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{filter.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
