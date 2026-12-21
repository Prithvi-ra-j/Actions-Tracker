import { View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { GROWTH_AREAS, GrowthAreaKey } from '../data/growthAreas';
import { AXIS_COLORS, COLORS } from '../theme/colors';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';

const SIZE = 290;
const CENTER = SIZE / 2;
const RADIUS = 88;
const LABEL_RADIUS = 122;

function vertex(index: number, count: number, radius: number) {
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  return {
    x: CENTER + radius * Math.cos(angle),
    y: CENTER + radius * Math.sin(angle),
  };
}

export function AxisRadarChart({
  counts,
  selectedKey,
  onSelect,
}: {
  counts: Partial<Record<GrowthAreaKey, number>>;
  selectedKey: GrowthAreaKey;
  onSelect: (key: GrowthAreaKey) => void;
}) {
  const totalAxes = GROWTH_AREAS.length;
  const activeMax = Math.max(
    1,
    ...GROWTH_AREAS.filter(a => !a.comingSoon).map(a => counts[a.key] ?? 0),
  );

  const ringPoints = (scale: number) =>
    GROWTH_AREAS.map((_, i) => {
      const p = vertex(i, totalAxes, RADIUS * scale);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const dataCoords = GROWTH_AREAS.map((area, i) => {
    const raw = area.comingSoon ? 0 : (counts[area.key] ?? 0);
    const ratio = area.comingSoon ? 0.08 : Math.max(0.16, raw / activeMax);
    return {
      area,
      point: vertex(i, totalAxes, RADIUS * ratio),
      outer: vertex(i, totalAxes, RADIUS),
      labelPoint: vertex(i, totalAxes, LABEL_RADIUS),
    };
  });

  const dataPolygon = dataCoords
    .map(item => `${item.point.x.toFixed(1)},${item.point.y.toFixed(1)}`)
    .join(' ');

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', marginVertical: 4 }}>
      <View style={{ width: SIZE, height: SIZE, position: 'relative' }}>
        <Svg width={SIZE} height={SIZE}>
          {[0.33, 0.66, 1].map(scale => (
            <Polygon
              key={scale}
              points={ringPoints(scale)}
              fill="none"
              stroke={COLORS.border}
              strokeWidth={1}
              strokeOpacity={scale === 1 ? 0.95 : 0.45}
            />
          ))}

          {dataCoords.map(({ area, outer }) => {
            const isSelected = area.key === selectedKey;
            const color = AXIS_COLORS[area.key] ?? COLORS.accent;
            return (
              <Line
                key={`spoke-${area.key}`}
                x1={CENTER}
                y1={CENTER}
                x2={outer.x}
                y2={outer.y}
                stroke={isSelected ? color : COLORS.border}
                strokeWidth={isSelected ? 1.6 : 1}
                strokeDasharray={area.comingSoon ? '4 4' : undefined}
                strokeOpacity={area.comingSoon ? 0.45 : isSelected ? 0.95 : 0.55}
              />
            );
          })}

          <Polygon
            points={dataPolygon}
            fill={COLORS.accent}
            fillOpacity={0.14}
            stroke={COLORS.cream}
            strokeWidth={1.6}
            strokeOpacity={0.8}
          />

          {dataCoords.map(({ area, point }) => {
            const isSelected = area.key === selectedKey;
            const color = AXIS_COLORS[area.key] ?? COLORS.accent;
            return (
              <Circle
                key={`dot-${area.key}`}
                cx={point.x}
                cy={point.y}
                r={isSelected ? 6.5 : area.comingSoon ? 3.5 : 4.5}
                fill={area.comingSoon ? COLORS.surface2 : color}
                stroke={isSelected ? COLORS.cream : color}
                strokeWidth={isSelected ? 2 : 1.2}
                opacity={area.comingSoon ? 0.55 : 1}
              />
            );
          })}
        </Svg>

        {dataCoords.map(({ area, labelPoint }) => {
          const isSelected = area.key === selectedKey;
          const color = AXIS_COLORS[area.key] ?? COLORS.accent;
          const width = 90;
          const height = 44;
          return (
            <Pressable
              key={`btn-${area.key}`}
              accessibilityLabel={area.comingSoon ? `${area.label}, coming soon` : `Select ${area.label}`}
              accessibilityState={{ selected: isSelected }}
              haptic="selection"
              pressSize="control"
              onPress={() => onSelect(area.key)}
              style={{
                position: 'absolute',
                left: labelPoint.x - width / 2,
                top: labelPoint.y - height / 2,
                width,
                height,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: color,
                    opacity: area.comingSoon ? 0.45 : isSelected ? 1 : 0.7,
                  }}
                />
                <Text
                  numberOfLines={1}
                  style={{
                    color: isSelected ? COLORS.text : COLORS.muted,
                    fontFamily: isSelected ? 'Geist_600SemiBold' : 'Geist_400Regular',
                    fontSize: 12,
                    opacity: area.comingSoon && !isSelected ? 0.65 : 1,
                  }}
                >
                  {area.label}
                </Text>
              </View>
              {area.comingSoon ? (
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, opacity: 0.55 }}>
                  Soon
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
