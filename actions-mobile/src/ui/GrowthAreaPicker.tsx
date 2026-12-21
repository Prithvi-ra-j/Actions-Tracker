import { ScrollView, View } from 'react-native';
import { GROWTH_AREAS } from '../data/growthAreas';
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
        {GROWTH_AREAS.map(area => {
          const disabled = Boolean(area.comingSoon);
          const active = !disabled && selected === area.key;
          const dotColor = AXIS_COLORS[area.key] ?? COLORS.accent;
          return (
            <Pressable
              key={area.key}
              accessibilityLabel={disabled ? `${area.label}, coming soon` : area.label}
              accessibilityState={{ selected: active, disabled }}
              disabled={disabled}
              haptic="selection"
              pressSize="control"
              hitSlop={2}
              onPress={() => onSelect(area.key)}
              style={{
                minHeight: 44,
                paddingHorizontal: 14,
                borderRadius: RADII.pill,
                borderWidth: 1,
                borderStyle: disabled ? 'dashed' : 'solid',
                borderColor: active ? dotColor : COLORS.border,
                backgroundColor: active ? COLORS.surface2 : 'transparent',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                opacity: disabled ? 0.5 : 1,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: dotColor,
                  opacity: active ? 1 : disabled ? 0.35 : 0.6,
                }}
              />
              <Text
                style={{
                  color: active ? COLORS.text : COLORS.muted,
                  fontFamily: active ? 'Geist_600SemiBold' : 'Geist_400Regular',
                  fontSize: 13,
                }}
              >
                {area.label}{disabled ? ' · Soon' : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
