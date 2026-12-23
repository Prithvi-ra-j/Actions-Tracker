import { ScrollView, View } from 'react-native';
import { ACTIVE_GROWTH_AREAS } from '../data/growthAreas';
import { AXIS_COLORS, COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';

export function GrowthAreaPicker({
  label = 'Growth area',
  selected,
  onSelect,
  style,
}: {
  label?: string;
  selected: string;
  onSelect: (key: string) => void;
  style?: object;
}) {
  return (
    <View style={style}>
      {label ? (
        <Text style={{ ...TYPOGRAPHY.label, color: COLORS.muted, marginBottom: 8 }}>
          {label}
        </Text>
      ) : null}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingRight: 16 }}
      >
        {ACTIVE_GROWTH_AREAS.map(area => {
          const active = selected === area.key;
          const dotColor = AXIS_COLORS[area.key] ?? COLORS.accent;
          return (
            <Pressable
              key={area.key}
              accessibilityLabel={area.label}
              accessibilityState={{ selected: active }}
              haptic="selection"
              pressSize="control"
              hitSlop={2}
              onPress={() => onSelect(area.key)}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: RADII.pill,
                borderWidth: 1,
                borderColor: active ? dotColor : COLORS.border,
                backgroundColor: active ? COLORS.surface2 : 'transparent',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: dotColor,
                  opacity: active ? 1 : 0.6,
                }}
              />
              <Text
                style={{
                  color: active ? COLORS.text : COLORS.muted,
                  fontFamily: active ? 'Geist_600SemiBold' : 'Geist_400Regular',
                  fontSize: 13,
                }}
              >
                {area.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
