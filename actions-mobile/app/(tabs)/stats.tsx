import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { RADII } from '../../src/theme/radii';
import { GROWTH_AREAS } from '../../src/data/growthAreas';
import { GrowthOverview, loadGrowthOverview } from '../../src/db/growthOverview';
import { localDateStr } from '../../src/core/dateHelpers';
import { evidenceMix, evidenceMovedThisWeek, calibrationCopy } from '../../src/core/progressPresentation';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Button } from '../../src/ui/Button';
import { MotionItem } from '../../src/ui/MotionItem';
import { MotionProgress } from '../../src/ui/MotionProgress';

const kicker = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium' as const, fontSize: 12, textTransform: 'uppercase' as const };
function activityOpacity(key: string) {
  if (key === 'notes') return 0.72;
  if (key === 'milestones') return 0.44;
  return 1;
}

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

  const today = localDateStr();

  return (
    <Screen>
      <Text style={{ ...kicker, marginBottom: 10 }}>Progress</Text>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>Small actions add up.</Text>
      <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 22, marginTop: 8, marginBottom: 20 }}>
        Your recorded actions, gathered over time. No grades or rankings.
      </Text>

      {error ? <View style={{ marginBottom: 20 }}><Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>Could not load your progress.</Text><Button label="Retry" onPress={() => void load()} /></View> : null}
      {!overview && !error ? <View style={{ height: 140, borderRadius: 20, backgroundColor: COLORS.surface, marginBottom: 20 }} /> : null}
      {overview && overview.calendar.length ? (
        <View style={{ marginBottom: 24 }}>
          <Text style={{ ...kicker, marginBottom: 10 }}>Last 28 days</Text>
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

      <Text style={{ ...kicker, marginBottom: 10 }}>Your growth areas</Text>
      <View style={{ backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: RADII.card, padding: 6 }}>
        {GROWTH_AREAS.map((area, index) => {
          const attribute = overview?.attributes[area.key];
          const expanded = selectedArea === area.key;
          if (!attribute) return null;
          const state = attribute.paused ? 'Paused' : attribute.momentum ?? (attribute.status === 'Calibrated' ? 'Steady' : 'Learning');
          const mix = evidenceMix(attribute);
          return (
            <MotionItem key={area.key} index={index}>
              <Pressable
                accessibilityLabel={`${area.label} details`}
                onPress={() => setSelectedArea(current => current === area.key ? null : area.key)}
                accessibilityState={{ expanded }}
                style={{ minHeight: 62, borderRadius: 14, backgroundColor: expanded ? COLORS.surface2 : 'transparent', paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}
              >
                <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: COLORS.accent }} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 16 }}>{area.label}</Text>
                  <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, marginTop: 3 }}>Activities recorded · {attribute.recorded}</Text>
                </View>
                <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{state}</Text>
              </Pressable>
              {expanded ? (
                <View style={{ paddingHorizontal: 14, paddingBottom: 16 }}>
                  <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20 }}>
                    {calibrationCopy(attribute.status, attribute.activeDays, attribute.activeWeeks)}
                  </Text>
                  <Text style={{ ...kicker, marginTop: 18, marginBottom: 8 }}>Activity breakdown</Text>
                  <View accessibilityLabel={`Activity breakdown: ${mix.segments.map(item => `${item.label} ${item.value}`).join(', ')}`} style={{ height: 8, flexDirection: 'row', overflow: 'hidden', borderRadius: 6, backgroundColor: COLORS.border }}>
                    {mix.segments.map(segment => segment.share > 0 ? (
                      <View key={segment.key} style={{ width: `${segment.share * 100}%`, height: '100%', backgroundColor: COLORS.accent, opacity: activityOpacity(segment.key) }} />
                    ) : null)}
                  </View>
                  {mix.segments.map(segment => (
                    <View key={segment.key} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 7 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, marginRight: 8, backgroundColor: COLORS.accent, opacity: activityOpacity(segment.key) }} />
                      <Text style={{ flex: 1, color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{segment.label}</Text>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{segment.value}</Text>
                    </View>
                  ))}
                  <Text style={{ ...kicker, marginTop: 20, marginBottom: 8 }}>This week</Text>
                  {evidenceMovedThisWeek(attribute.recentItems, today).length ? evidenceMovedThisWeek(attribute.recentItems, today).map((item, itemIndex) => (
                    <View key={`${item.date}-${item.name}-${itemIndex}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
                      <Text numberOfLines={1} style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', flex: 1, marginRight: 12 }}>{item.name}</Text>
                      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{item.date}</Text>
                    </View>
                  )) : <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular' }}>No activity logged in the last seven days. Your earlier history is still here.</Text>}
                  <Text style={{ ...kicker, marginTop: 20, marginBottom: 6 }}>How it works</Text>
                  <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20 }}>
                    This view reflects the actions you choose to record. A baseline takes time; unrecorded days are not treated as failures. Your history stays visible while we learn your usual rhythm.
                  </Text>
                </View>
              ) : null}
            </MotionItem>
          );
        })}
      </View>
      {overview && GROWTH_AREAS.every(area => (overview.attributes[area.key]?.recorded ?? 0) === 0) ? (
        <View style={{ borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginTop: 16 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>Your first recorded action will appear here. There’s no need to fill every category.</Text>
          <MotionProgress progress={0} style={{ height: 3, marginTop: 12 }} />
        </View>
      ) : null}
    </Screen>
  );
}
