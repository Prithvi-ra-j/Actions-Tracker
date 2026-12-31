import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { COPY } from '../copy';
import type { TodayWidgetSnapshot } from '../native/todayWidget';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { AppText as Text } from './AppText';
import { NumberRoll } from './NumberRoll';
import { PrototypeIcon } from './PrototypeIcon';

const MINI_MARK = [
  '010',
  '101',
  '111',
  '101',
];

function buildTicketPath(width: number, height: number, radius: number, notchY: number, notchR: number): string {
  const w = Math.max(width, radius * 2 + 10);
  const h = Math.max(height, radius * 2 + notchR * 2 + 10);
  const r = Math.min(radius, w / 2, h / 2);
  const ny = Math.max(r + notchR + 4, Math.min(h - r - notchR - 4, notchY));
  return [
    `M ${r} 0`,
    `H ${w - r}`,
    `Q ${w} 0 ${w} ${r}`,
    `V ${ny - notchR}`,
    `A ${notchR} ${notchR} 0 0 0 ${w} ${ny + notchR}`,
    `V ${h - r}`,
    `Q ${w} ${h} ${w - r} ${h}`,
    `H ${r}`,
    `Q 0 ${h} 0 ${h - r}`,
    `V ${ny + notchR}`,
    `A ${notchR} ${notchR} 0 0 0 0 ${ny - notchR}`,
    `V ${r}`,
    `Q 0 0 ${r} 0`,
    'Z',
  ].join(' ');
}

function MiniDotMark({ inkColor }: { inkColor: string }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 2 }}>
      {MINI_MARK.map((row, rowIndex) => (
        <View key={rowIndex} style={{ flexDirection: 'row', gap: 2 }}>
          {row.split('').map((cell, colIndex) => (
            <View
              key={`${rowIndex}-${colIndex}`}
              style={{
                width: 3.5,
                height: 3.5,
                borderRadius: 2,
                backgroundColor: cell === '1'
                  ? rowIndex === 0 ? COLORS.accent : inkColor
                  : 'transparent',
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

/**
 * Renders both the dark recap poster and the inverted cream edition card with
 * true alpha-transparent SVG notch cutouts.
 */
export function RecapShareCard({
  variant = 'poster',
  periodTitle,
  periodLabel,
  completed,
  activeDays,
  restDays,
}: {
  variant?: 'poster' | 'edition';
  periodTitle: string;
  periodLabel: string;
  completed: number;
  activeDays: number;
  restDays: number;
}) {
  const isEdition = variant === 'edition';
  const fg = isEdition ? COLORS.ink : COLORS.text;
  const sub = isEdition ? COLORS.creamMuted : COLORS.muted;
  const rule = isEdition ? COLORS.creamMuted : COLORS.border;
  const cardBg = isEdition ? COLORS.cream : COLORS.surface2;
  const cardStroke = isEdition ? COLORS.cream : COLORS.border;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [notchCenterY, setNotchCenterY] = useState(148);

  return (
    <View
      accessible
      accessibilityLabel={`${periodTitle} for ${periodLabel}: ${completed} ${completed === 1 ? 'completion' : 'completions'}, ${activeDays} active ${activeDays === 1 ? 'day' : 'days'}, ${restDays} rest ${restDays === 1 ? 'day' : 'days'}`}
      onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        if (width !== size.width || height !== size.height) setSize({ width, height });
      }}
      style={{
        minHeight: 300,
        padding: 20,
        justifyContent: 'space-between',
      }}
    >
      {size.width > 0 && size.height > 0 ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size.width, height: size.height }}>
          <Svg width={size.width} height={size.height}>
            <Path
              d={buildTicketPath(size.width, size.height, RADII.hero, notchCenterY, 10)}
              fill={cardBg}
              stroke={cardStroke}
              strokeWidth={1}
            />
          </Svg>
        </View>
      ) : null}
      <View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MiniDotMark inkColor={fg} />
            <Text variant="caption" style={{ color: sub }}>
              {periodTitle}
            </Text>
          </View>
          <PrototypeIcon name={isEdition ? 'milestone' : 'ticket'} size={16} color={sub} />
        </View>
        <Text variant="displayCompact" style={{ color: fg, marginTop: 18 }}>
          {periodLabel}
        </Text>
      </View>

      <View
        onLayout={event => {
          const nextY = event.nativeEvent.layout.y + event.nativeEvent.layout.height / 2;
          if (Math.abs(nextY - notchCenterY) > 1) setNotchCenterY(nextY);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', marginTop: 22, marginHorizontal: -8, height: 20 }}
      >
        <View style={{ flex: 1, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: rule, opacity: isEdition ? 0.45 : 1 }} />
      </View>

      <View>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 14 }}>
          {[
            { value: completed, label: 'Completions' },
            { value: activeDays, label: activeDays === 1 ? 'Active day' : 'Active days' },
            { value: restDays, label: restDays === 1 ? 'Rest day' : 'Rest days' },
          ].map(item => (
            <View key={item.label} style={{ flex: 1, alignItems: 'center' }}>
              <NumberRoll value={item.value} variant="metricSmall" style={{ color: fg, textAlign: 'center' }} />
              <Text variant="caption" style={{ color: sub, marginTop: 2, textAlign: 'center' }}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>
        <View style={{ alignItems: 'flex-end', marginTop: 16 }}>
          <Text variant="navLabel" style={{ color: sub }}>
            {COPY.appName}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function HomeWidgetPreview({ dateLabel, status, progress }: TodayWidgetSnapshot) {
  return (
    <View
      accessible
      accessibilityLabel={['Widget preview', dateLabel || 'Today', status, progress].filter(Boolean).join(', ')}
      style={{
        borderRadius: RADII.card,
        backgroundColor: COLORS.surface2,
        borderWidth: 1,
        borderColor: COLORS.border,
        padding: 12,
        minHeight: 100,
      }}
    >
      <Text variant="navLabel" style={{ color: COLORS.cream }}>{dateLabel || 'Today'}</Text>
      <Text variant="bodyLarge">{status}</Text>
      {progress ? <Text variant="caption" style={{ color: COLORS.cream }}>{progress}</Text> : null}
    </View>
  );
}
