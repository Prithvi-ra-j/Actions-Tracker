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
          <Pressable
            key={filter.key}
            accessibilityLabel={filter.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            haptic="selection"
            onPress={() => { if (!on) router.navigate(filter.href); }}
            style={{
              minHeight: 44,
              justifyContent: 'center',
              paddingHorizontal: 16,
              borderRadius: RADII.pill,
              borderWidth: 1,
              borderColor: on ? COLORS.accentBorder : COLORS.border,
              backgroundColor: on ? COLORS.surface2 : 'transparent',
            }}
          >
            <Text style={{ color: on ? COLORS.text : COLORS.muted, fontFamily: on ? 'Geist_600SemiBold' : 'Geist_400Regular', fontSize: 13 }}>{filter.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
