import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Circle, Line, Polygon } from 'react-native-svg';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { GROWTH_AREAS } from '../../src/data/growthAreas';
import { occurrencesRepository, statSnapshotsRepository } from '../../src/db/launchRepositories';
import { localDateStr, subtractDays } from '../../src/core/dateHelpers';
import { useFocusEffect } from 'expo-router';
import { Pressable } from '../../src/ui/Pressable';
import { isDateEligible } from '../../src/core/calibration';
import { Screen } from '../../src/ui/Screen';

export default function StatsScreen() {
  const [completed, setCompleted] = useState(0);
  const [activityDates, setActivityDates] = useState<Set<string>>(new Set());
  const [selectedArea, setSelectedArea] = useState<string | null>(null);

  const load = useCallback(async () => {
    const records = await occurrencesRepository.getAll();
    const completedRecords = records.filter(record => record.status === 'completed');
    setCompleted(completedRecords.length);
    setActivityDates(new Set(completedRecords.map(record => record.scheduledFor.split('T')[0]!)));
    const today = localDateStr();
    await statSnapshotsRepository.create({
      id: `snapshot_${today}`,
      axis: 'all',
      date: today,
      completedCount: completedRecords.length,
    });
  }, []);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const activityGrid = Array.from({ length: 28 }, (_, index) => {
    const date = subtractDays(localDateStr(), 27 - index);
    const eligible = isDateEligible({}, date, new Set<string>());
    return { date, active: eligible && activityDates.has(date) };
  });

  return (
    <Screen>
      <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800', marginBottom: 18 }}>Stats</Text>
      <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 20, marginBottom: 20 }}>
        <Text style={{ color: COLORS.muted }}>Actions completed</Text>
        <Text style={{ color: COLORS.text, fontSize: 48, fontWeight: '800', marginTop: 4 }}>{completed}</Text>
      </View>
      {completed === 0 ? (
        <View style={{ borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.surface2, height: 140, marginBottom: 20, justifyContent: 'center', alignItems: 'center' }}>
          <Text style={{ color: COLORS.muted }}>Your activity preview</Text>
          <View style={{ flexDirection: 'row', gap: 5, marginTop: 12 }}>
            {Array.from({ length: 12 }).map((_, index) => (
              <View key={index} style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.surface2, opacity: 0.6 }} />
            ))}
          </View>
        </View>
      ) : (
        <View style={{ marginBottom: 20 }}>
          <Text style={{ color: COLORS.muted, marginBottom: 10 }}>Last 28 days</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {activityGrid.map(day => (
              <View
                key={day.date}
                accessibilityLabel={day.active ? `${day.date}: activity completed` : `${day.date}: no activity`}
                style={{ width: 18, height: 18, borderRadius: 4, backgroundColor: day.active ? COLORS.accent : COLORS.surface2 }}
              />
            ))}
          </View>
        </View>
      )}
      <Text style={{ color: COLORS.muted, marginBottom: 10 }}>Growth areas</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {GROWTH_AREAS.map(area => (
          <Pressable
            key={area.key}
            accessibilityLabel={`${area.label} details`}
            onPress={() => setSelectedArea(current => current === area.key ? null : area.key)}
            style={{ width: '47%', minHeight: 96, borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 14 }}
          >
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: area.dot, marginBottom: 16 }} />
            <Text style={{ color: COLORS.text, fontWeight: '700' }}>{area.label}</Text>
            <Text style={{ color: COLORS.muted, marginTop: 4 }}>{selectedArea === area.key ? 'Detail view open' : 'Building'}</Text>
          </Pressable>
        ))}
      </View>
      {completed > 0 ? (
        <View style={{ alignItems: 'center', marginTop: 20 }}>
          <Svg width={220} height={220} viewBox="0 0 220 220">
            {GROWTH_AREAS.map((_, index) => {
              const angle = -Math.PI / 2 + index * Math.PI / 3;
              const x = 110 + 78 * Math.cos(angle);
              const y = 110 + 78 * Math.sin(angle);
              return <Line key={index} x1="110" y1="110" x2={x} y2={y} stroke={COLORS.surface2} strokeWidth="1" />;
            })}
            {[0.34, 0.67, 1].map(scale => (
              <Polygon
                key={scale}
                points={GROWTH_AREAS.map((_, index) => {
                  const angle = -Math.PI / 2 + index * Math.PI / 3;
                  return `${110 + 78 * scale * Math.cos(angle)},${110 + 78 * scale * Math.sin(angle)}`;
                }).join(' ')}
                fill="none"
                stroke={COLORS.surface2}
                strokeWidth="1"
              />
            ))}
            <Circle cx="110" cy="110" r="78" fill="none" stroke={COLORS.surface2} />
          </Svg>
        </View>
      ) : null}
    </Screen>
  );
}
