import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, LinearGradient, Polygon, Stop } from 'react-native-svg';
import { ACTIVE_GROWTH_AREAS, GrowthAreaKey } from '../data/growthAreas';
import { AXIS_COLORS, COLORS } from '../theme/colors';
import { SPRING } from '../theme/motion';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';

const SIZE = 300;
const CENTER = SIZE / 2;
const RADIUS = 88;
const LABEL_RADIUS = 126;

function vertex(index: number, count: number, radius: number) {
  // Start at 12 o'clock so 3 axes form an upright equilateral triangle.
  const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
  return {
    x: CENTER + radius * Math.cos(angle),
    y: CENTER + radius * Math.sin(angle),
  };
}

/**
 * Dynamic geometric balance instrument driven strictly by ACTIVE_GROWTH_AREAS:
 * 3 axes -> upright equilateral triangle, 4 -> diamond, 5 -> pentagon.
 * Shows live center-of-gravity pull dot + crisp drafting guides + corner counts.
 */
export function AxisRadarChart({
  counts,
  selectedKey,
  onSelect,
}: {
  counts: Partial<Record<GrowthAreaKey, number>>;
  selectedKey: GrowthAreaKey;
  onSelect: (key: GrowthAreaKey) => void;
}) {
  const reduceMotion = useReducedMotion();
  const { width: screenWidth, fontScale } = useWindowDimensions();

  const areas = ACTIVE_GROWTH_AREAS;
  const totalAxes = areas.length;
  const activeMax = Math.max(1, ...areas.map(area => counts[area.key] ?? 0));
  const totalWeight = areas.reduce((sum, area) => sum + (counts[area.key] ?? 0), 0);

  const shapePoints = (scale: number) =>
    areas.map((_, i) => {
      const p = vertex(i, totalAxes, RADIUS * scale);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const dataCoords = areas.map((area, i) => {
    const raw = counts[area.key] ?? 0;
    const ratio = totalWeight === 0 ? 0.22 : Math.max(0.18, raw / activeMax);
    return {
      area,
      raw,
      point: vertex(i, totalAxes, RADIUS * ratio),
      outer: vertex(i, totalAxes, RADIUS),
      labelPoint: vertex(i, totalAxes, LABEL_RADIUS),
    };
  });

  const dataPolygon = dataCoords
    .map(item => `${item.point.x.toFixed(1)},${item.point.y.toFixed(1)}`)
    .join(' ');

  // Center-of-gravity marker pulls gently toward the strongest active axis.
  const cogTarget = totalWeight > 0
    ? {
        x: dataCoords.reduce((sum, item) => sum + item.point.x * item.raw, 0) / totalWeight - CENTER,
        y: dataCoords.reduce((sum, item) => sum + item.point.y * item.raw, 0) / totalWeight - CENTER,
      }
    : { x: 0, y: 0 };

  const cogX = useSharedValue(cogTarget.x);
  const cogY = useSharedValue(cogTarget.y);

  useEffect(() => {
    if (reduceMotion) {
      cogX.set(cogTarget.x);
      cogY.set(cogTarget.y);
      return;
    }
    cogX.set(withSpring(cogTarget.x, SPRING.gentle));
    cogY.set(withSpring(cogTarget.y, SPRING.gentle));
  }, [cogTarget.x, cogTarget.y, cogX, cogY, reduceMotion]);

  const cogStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: cogX.get() }, { translateY: cogY.get() }],
  }));

  const activeColor = AXIS_COLORS[selectedKey] ?? COLORS.accent;

  if (screenWidth < 360 || fontScale > 1.25) {
    return (
      <View style={{ gap: 8 }}>
        {dataCoords.map(({ area, raw }) => {
          const selected = area.key === selectedKey;
          return (
            <Pressable
              key={area.key}
              accessibilityLabel={`${area.label}, ${raw.toLocaleString()} recorded`}
              accessibilityState={{ selected }}
              onPress={() => onSelect(area.key)}
              style={{
                minHeight: 48, padding: 12, gap: 8, flexDirection: 'row', alignItems: 'center',
                borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
                backgroundColor: selected ? COLORS.selectedSurface : 'transparent',
              }}
            >
              <Text variant="itemTitle" style={{ flex: 1 }}>{area.label}</Text>
              <Text variant="dataLabel">{raw.toLocaleString()}</Text>
            </Pressable>
          );
        })}
      </View>
    );
  }

  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', marginVertical: 4 }}>
      <View style={{ width: SIZE, height: SIZE, position: 'relative' }}>
        <Svg width={SIZE} height={SIZE}>
          <Defs>
            <LinearGradient id="triadFill" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={COLORS.accent} stopOpacity="0.22" />
              <Stop offset="1" stopColor={COLORS.cream} stopOpacity="0.1" />
            </LinearGradient>
          </Defs>

          {/* Outer drafting compass circle */}
          <Circle
            cx={CENTER}
            cy={CENTER}
            r={RADIUS}
            fill="none"
            stroke={COLORS.border}
            strokeWidth={1}
            strokeDasharray="2 5"
            strokeOpacity={0.65}
          />

          {/* Nested geometric frames (triangle for 3 axes, diamond for 4, etc.) */}
          {[0.36, 0.68, 1].map(scale => (
            <Polygon
              key={scale}
              points={shapePoints(scale)}
              fill="none"
              stroke={COLORS.border}
              strokeWidth={scale === 1 ? 1.15 : 0.9}
              strokeOpacity={scale === 1 ? 0.95 : 0.4}
            />
          ))}

          {/* Spoke rails + corner drafting ticks */}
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
                strokeOpacity={isSelected ? 0.95 : 0.5}
              />
            );
          })}

          {/* Static centroid crosshair */}
          <Line x1={CENTER - 5} y1={CENTER} x2={CENTER + 5} y2={CENTER} stroke={COLORS.muted} strokeWidth={1} strokeOpacity={0.5} />
          <Line x1={CENTER} y1={CENTER - 5} x2={CENTER} y2={CENTER + 5} stroke={COLORS.muted} strokeWidth={1} strokeOpacity={0.5} />

          {/* Live balance shape */}
          <Polygon
            points={dataPolygon}
            fill="url(#triadFill)"
            stroke={COLORS.cream}
            strokeWidth={1.6}
            strokeLinejoin="round"
            strokeOpacity={0.9}
          />

          {/* Outer vertex anchor dots */}
          {dataCoords.map(({ area, outer }) => (
            <Circle
              key={`anchor-${area.key}`}
              cx={outer.x}
              cy={outer.y}
              r={2.2}
              fill={COLORS.border}
            />
          ))}

          {/* Live data vertices */}
          {dataCoords.map(({ area, point }) => {
            const isSelected = area.key === selectedKey;
            const color = AXIS_COLORS[area.key] ?? COLORS.accent;
            return (
              <Circle
                key={`dot-${area.key}`}
                cx={point.x}
                cy={point.y}
                r={isSelected ? 7 : 5}
                fill={color}
                stroke={isSelected ? COLORS.cream : COLORS.bg}
                strokeWidth={isSelected ? 2 : 1.5}
              />
            );
          })}
        </Svg>

        {/* Spring-animated center-of-gravity pull dot */}
        <Animated.View
          pointerEvents="none"
          style={[
            cogStyle,
            {
              position: 'absolute',
              left: CENTER - 5,
              top: CENTER - 5,
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: totalWeight > 0 ? activeColor : COLORS.muted,
              borderWidth: 2,
              borderColor: COLORS.bg,
            },
          ]}
        />

        {/* Vertex labels + live tabular counts */}
        {dataCoords.map(({ area, raw, labelPoint }) => {
          const isSelected = area.key === selectedKey;
          const color = AXIS_COLORS[area.key] ?? COLORS.accent;
          const width = 96;
          const height = 48;
          // Push bottom labels slightly down so they breathe comfortably outside the triangle base.
          const offsetY = labelPoint.y > CENTER ? 10 : -4;
          return (
            <Pressable
              key={`btn-${area.key}`}
              accessibilityLabel={`Select ${area.label}, ${raw} recorded`}
              accessibilityState={{ selected: isSelected }}
              haptic="selection"
              pressSize="control"
              onPress={() => onSelect(area.key)}
              style={{
                position: 'absolute',
                left: labelPoint.x - width / 2,
                top: labelPoint.y - height / 2 + offsetY,
                width,
                height,
                borderRadius: 12,
                backgroundColor: isSelected ? COLORS.selectedSurface : 'transparent',
                borderWidth: isSelected ? 1 : 0,
                borderColor: COLORS.border,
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
                    opacity: isSelected ? 1 : 0.78,
                  }}
                />
                <Text variant={isSelected ? 'navLabel' : 'caption'}
                  numberOfLines={1}
                  style={{
                    color: isSelected ? COLORS.cream : COLORS.text,
                  }}
                >
                  {area.label}
                </Text>
              </View>
              <Text variant="dataLabel" style={{ color: isSelected ? color : COLORS.muted, marginTop: 1 }}>
                {raw.toLocaleString()}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
