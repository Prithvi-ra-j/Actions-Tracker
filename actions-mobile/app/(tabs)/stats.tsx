import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Text as SvgText } from 'react-native-svg';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { GROWTH_AREAS } from '../../src/data/growthAreas';
import { GrowthOverview, loadGrowthOverview } from '../../src/db/growthOverview';
import { daysBetween, localDateStr } from '../../src/core/dateHelpers';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { useFocusEffect } from 'expo-router';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Button } from '../../src/ui/Button';
import { MotionItem } from '../../src/ui/MotionItem';

export default function StatsScreen() {
  const [overview, setOverview] = useState<GrowthOverview | null>(null);
  const [error, setError] = useState(false);
  const [selectedArea, setSelectedArea] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(false);
    try { setOverview(await loadGrowthOverview()); } catch { setError(true); }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return subscribeToActivityChanges(() => { void load(); });
  }, [load]));

  const total = overview ? GROWTH_AREAS.reduce((sum, area) => sum + (overview.attributes[area.key]?.lifetime ?? 0), 0) : 0;
  const selected = selectedArea ? overview?.attributes[selectedArea] : null;
  const scoredAreas = overview && overview.firstActivityDate && daysBetween(overview.firstActivityDate, localDateStr()) >= 6
    ? GROWTH_AREAS.flatMap(area => typeof overview.scores[area.key] === 'number' ? [{ ...area, value: overview.scores[area.key] as number }] : [])
    : [];
  const radarPoints = scoredAreas.map((area, index) => {
    const angle = -Math.PI / 2 + index * 2 * Math.PI / scoredAreas.length;
    return { ...area, x: 140 + Math.cos(angle) * 78 * area.value / 100, y: 120 + Math.sin(angle) * 78 * area.value / 100, tipX: 140 + Math.cos(angle) * 78, tipY: 120 + Math.sin(angle) * 78, labelX: 140 + Math.cos(angle) * 105, labelY: 120 + Math.sin(angle) * 105 };
  });

  return (
    <Screen>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginBottom: 12 }}>Progress</Text>
      <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 20, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: COLORS.ink, fontSize: 30, fontFamily: 'InstrumentSerif_400Regular' }}>A</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontSize: 30, lineHeight: 34, fontFamily: 'InstrumentSerif_400Regular' }}>Your progress</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10, marginTop: 4 }}>{Number(total.toFixed(2))} credits · lifetime</Text>
        </View>
      </View>
      {error ? <View style={{ marginBottom: 20 }}><Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>Could not load your progress.</Text><Button label="Retry" onPress={() => void load()} /></View> : null}
      {!overview && !error ? <View style={{ height: 140, borderRadius: 20, backgroundColor: COLORS.surface, marginBottom: 20 }} /> : overview && total === 0 ? (
        <View style={{ borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.surface2, height: 140, marginBottom: 20, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: COLORS.muted }}>Your activity preview</Text>
          <View style={{ flexDirection: 'row', gap: 5, marginTop: 12 }}>
            {Array.from({ length: 12 }).map((_, index) => (
              <View key={index} style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.surface2, opacity: 0.6 }} />
            ))}
          </View>
        </View>
      ) : overview ? (
        <View style={{ marginBottom: 20 }}>
          <Text style={{ color: COLORS.muted, marginBottom: 10 }}>Last 28 days</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {overview.calendar.map(day => (
              <View
                key={day.date}
                accessibilityLabel={`${day.date}: ${day.rest ? 'rest day, ' : ''}${day.count} recorded activities`}
                style={{ width: 18, height: 18, borderRadius: 4, backgroundColor: day.rest ? COLORS.surface2 : day.count ? COLORS.accent : COLORS.border }}
              />
            ))}
          </View>
        </View>
      ) : null}
      {overview ? <>
      {radarPoints.length >= 2 ? <MotionItem variant="pop" style={{ width: '100%', maxWidth: 280, alignSelf: 'center', marginBottom: 16 }}>
        <Svg width="100%" height={240} viewBox="0 0 280 240" accessibilityLabel={`Evidence-backed scores: ${radarPoints.map(point => `${point.label} ${point.value}`).join(', ')}`}>
          <Circle cx={140} cy={120} r={78} fill="none" stroke={COLORS.border} />
          {radarPoints.map(point => <Line key={point.key} x1={140} y1={120} x2={point.tipX} y2={point.tipY} stroke={COLORS.border} />)}
          {radarPoints.length > 2 ? <Polygon points={radarPoints.map(point => `${point.x},${point.y}`).join(' ')} fill={COLORS.accent} fillOpacity={0.15} stroke={COLORS.accent} /> : null}
          {radarPoints.map(point => <Circle key={`${point.key}-dot`} cx={point.x} cy={point.y} r={4} fill={COLORS.accent} />)}
          {radarPoints.map(point => <SvgText key={`${point.key}-label`} x={point.labelX} y={point.labelY} fill={COLORS.text} fontSize={10} textAnchor="middle">{point.label} {point.value}</SvgText>)}
        </Svg>
      </MotionItem> : null}
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginBottom: 10 }}>Growth areas</Text>
      <View style={{ backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 20, padding: 6 }}>
        {GROWTH_AREAS.map((area, index) => {
          const attribute = overview.attributes[area.key];
          if (!attribute) return null;
          const state = attribute.paused ? 'Paused' : attribute.status === 'Calibrating' ? 'Calibrating' : attribute.momentum ?? 'Learning';
          return (
          <MotionItem key={area.key} index={index}>
          <Pressable
            accessibilityLabel={`${area.label} details`}
            onPress={() => setSelectedArea(current => current === area.key ? null : area.key)}
            accessibilityState={{ selected: selectedArea === area.key }}
            style={{ minHeight: 48, borderRadius: 14, backgroundColor: selectedArea === area.key ? COLORS.surface2 : 'transparent', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: area.dot }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>{area.label}</Text>
              <View style={{ height: 3, backgroundColor: COLORS.border, borderRadius: 2, marginTop: 6 }}><View style={{ height: 3, backgroundColor: COLORS.text, borderRadius: 2, width: `${100 * attribute.lifetime / (attribute.lifetime + 10)}%` }} /></View>
            </View>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10 }}>{state}</Text>
            <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 14 }}>{Number(attribute.lifetime.toFixed(2))}</Text>
            </Pressable>
            </MotionItem>
          );
        })}
      </View>
      {selected ? <View style={{ backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: 20, padding: 16, marginTop: 14 }}>
        <Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 26 }}>{GROWTH_AREAS.find(area => area.key === selectedArea)?.label}</Text>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', marginTop: 8 }}>{Number(selected.lifetime.toFixed(2))} lifetime credits</Text>
        <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', marginTop: 6 }}>{selectedArea && overview.scores[selectedArea] != null ? `Evidence score: ${overview.scores[selectedArea]}` : 'Evidence score unavailable'}</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 6 }}>{selected.activeDays} active days · {selected.activeWeeks} active weeks</Text>
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 6 }}>{selected.paused ? 'Learning paused' : selected.status === 'Calibrating' ? 'Learning your normal' : `${selected.momentum ?? 'Not enough baseline yet'}${selected.status === 'Provisional' ? ' · Early estimate' : ''}${selected.updatingHabits.length ? ' · Updating' : ''}`}</Text>
      </View> : null}
      </> : null}
    </Screen>
  );
}
