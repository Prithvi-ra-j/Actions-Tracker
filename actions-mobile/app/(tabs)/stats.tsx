import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { AXIS_COLORS, COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { RADII } from '../../src/theme/radii';
import { ACTIVE_GROWTH_AREAS, GrowthAreaKey } from '../../src/data/growthAreas';
import { GrowthOverview, loadGrowthOverview } from '../../src/db/growthOverview';
import { localDateStr, parseLocalDate } from '../../src/core/dateHelpers';
import { evidenceMix, evidenceMovedThisWeek, momentumDescription, momentumLabel } from '../../src/core/progressPresentation';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { recordInvariantCheck } from '../../src/core/flightRecorder';
import { selectionHaptic } from '../../src/native/haptics';
import { AxisRadarChart } from '../../src/ui/AxisRadarChart';
import { MotionProgress } from '../../src/ui/MotionProgress';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { Button } from '../../src/ui/Button';

const kicker = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium' as const, fontSize: 12, textTransform: 'uppercase' as const };
const AREA_COLORS: Record<string, string> = AXIS_COLORS;
const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function activityOpacity(key: string) {
  if (key === 'notes') return 0.72;
  if (key === 'milestones') return 0.44;
  return 1;
}

function friendlyDate(date: string) {
  const parsed = parseLocalDate(date);
  if (!parsed) return date;
  return parsed.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function activityLabel(count: number) {
  return `${count} recorded ${count === 1 ? 'activity' : 'activities'}`;
}

function heatOpacity(count: number) {
  if (count >= 7) return 1;
  if (count >= 5) return 0.78;
  if (count >= 3) return 0.56;
  if (count >= 1) return 0.34;
  return 1;
}

export default function StatsScreen() {
  const [overview, setOverview] = useState<GrowthOverview | null>(null);
  const [error, setError] = useState(false);
  const [selectedArea, setSelectedArea] = useState<GrowthAreaKey>('body');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [gridSize, setGridSize] = useState({ width: 0, height: 0 });

  const load = useCallback(async () => {
    setError(false);
    try { setOverview(await loadGrowthOverview()); } catch { setError(true); }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    return subscribeToActivityChanges(() => { void load(); });
  }, [load]));

  const today = localDateStr();
  const calendar = useMemo(() => overview?.calendar ?? [], [overview]);
  const calendarRows = useMemo(
    () => Array.from({ length: Math.ceil(calendar.length / 7) }, (_, rowIndex) =>
      calendar.slice(rowIndex * 7, rowIndex * 7 + 7),
    ),
    [calendar],
  );
  const selectScrubbedCell = useCallback((x: number, y: number) => {
    if (gridSize.width <= 0 || gridSize.height <= 0 || calendarRows.length === 0) return;
    const col = Math.max(0, Math.min(6, Math.floor((x / gridSize.width) * 7)));
    const row = Math.max(0, Math.min(calendarRows.length - 1, Math.floor((y / gridSize.height) * calendarRows.length)));
    const cell = calendarRows[row]?.[col];
    if (cell && cell.date !== selectedDate) {
      setSelectedDate(cell.date);
      void selectionHaptic();
    }
  }, [calendarRows, gridSize.height, gridSize.width, selectedDate]);
  const scrubGesture = useMemo(
    () => Gesture.Pan()
      .activeOffsetX([-8, 8])
      .onUpdate(event => { runOnJS(selectScrubbedCell)(event.x, event.y); }),
    [selectScrubbedCell],
  );
  const selectedDay = selectedDate ? calendar.find(day => day.date === selectedDate) ?? null : null;
  const totalCalendarCount = calendar.reduce((sum, day) => sum + day.count, 0);
  const allAreasZero = overview ? ACTIVE_GROWTH_AREAS.every(area => (overview.attributes[area.key]?.recorded ?? 0) === 0) : false;
  const activeAreaMeta = ACTIVE_GROWTH_AREAS.find(area => area.key === selectedArea) ?? ACTIVE_GROWTH_AREAS[0]!;
  const activeAttribute = overview?.attributes[activeAreaMeta.key];
  const activeColor = AREA_COLORS[activeAreaMeta.key] ?? COLORS.accent;
  const activeCounts = Object.fromEntries(
    ACTIVE_GROWTH_AREAS.map(area => [area.key, overview?.attributes[area.key]?.recorded ?? 0]),
  ) as Partial<Record<GrowthAreaKey, number>>;

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 16 }}>Progress.</Text>

      {error ? <View style={{ marginBottom: 20 }}><Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>Could not load your progress.</Text><Button label="Retry" onPress={() => void load()} /></View> : null}
      {!overview && !error ? (
        <View style={{ gap: 12, marginBottom: 20 }}>
          <Skeleton height={190} />
          <Skeleton height={280} />
        </View>
      ) : null}
      {calendar.length === 28 ? (
        <View style={{ backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: RADII.card, padding: 14, marginBottom: 20 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Text style={kicker}>Last 28 days</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.border }} />
                <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_400Regular' }}>Quiet</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.accent, opacity: 0.34 }} />
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.accent, opacity: 0.62 }} />
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.accent, opacity: 1 }} />
                <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_400Regular' }}>More</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.creamMuted }} />
                <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_400Regular' }}>Rest</Text>
              </View>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: 6 }}>
            {calendarRows[0]?.map(day => {
              const weekday = parseLocalDate(day.date)?.getDay() ?? 0;
              return (
                <Text key={`hdr-${day.date}`} style={{ flex: 1, textAlign: 'center', color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
                  {DAY_INITIALS[weekday]}
                </Text>
              );
            })}
          </View>
          <GestureDetector gesture={scrubGesture}>
            <View
              onLayout={event => {
                const { width, height } = event.nativeEvent.layout;
                setGridSize({ width, height });
              }}
              style={{ gap: 6 }}
            >
              {calendarRows.map((row, rowIndex) => (
                <View key={`row-${rowIndex}`} style={{ flexDirection: 'row', gap: 6 }}>
                  {row.map(day => {
                    const isSelected = selectedDate === day.date;
                    const fill = day.count > 0 ? COLORS.accent : day.rest ? COLORS.surface2 : COLORS.border;
                    return (
                      <Pressable
                        key={day.date}
                        accessibilityLabel={`${friendlyDate(day.date)}: ${day.rest ? 'rest day, ' : ''}${activityLabel(day.count)}`}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedDate(current => current === day.date ? null : day.date)}
                        style={{
                          flex: 1,
                          aspectRatio: 1.4,
                          maxHeight: 32,
                          borderRadius: 6,
                          backgroundColor: fill,
                          borderWidth: isSelected ? 1.5 : day.date === today ? 1 : day.rest ? 1 : 0,
                          borderStyle: day.rest && !isSelected ? 'dashed' : 'solid',
                          borderColor: isSelected ? COLORS.cream : day.date === today ? COLORS.text : day.rest ? COLORS.creamMuted : 'transparent',
                          opacity: day.count > 0 ? heatOpacity(day.count) : 1,
                        }}
                      >
                        <View />
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </GestureDetector>
          <View style={{ height: 40, justifyContent: 'center', marginTop: 8 }}>
            <Text numberOfLines={2} style={{ color: selectedDay ? COLORS.text : COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, lineHeight: 17 }}>
              {selectedDay
                ? selectedDay.rest
                  ? selectedDay.count > 0
                    ? `${friendlyDate(selectedDay.date)} · Rest day · ${selectedDay.count} ${selectedDay.count === 1 ? 'entry' : 'entries'}`
                    : `${friendlyDate(selectedDay.date)} · Rest day`
                  : `${friendlyDate(selectedDay.date)} · ${activityLabel(selectedDay.count)}`
                : 'Tap or drag across days to inspect.'}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={{ backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: RADII.card, padding: 14, marginBottom: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={kicker}>Balance · {ACTIVE_GROWTH_AREAS.length === 3 ? 'Triad' : `${ACTIVE_GROWTH_AREAS.length} axes`}</Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>Tap a corner</Text>
        </View>
        <AxisRadarChart counts={activeCounts} selectedKey={selectedArea} onSelect={setSelectedArea} />
        <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 12, textAlign: 'center', marginTop: 4 }}>
          Center dot leans toward where your effort sits.
        </Text>
      </View>

      <View style={{ backgroundColor: COLORS.surface, borderColor: COLORS.border, borderWidth: 1, borderRadius: RADII.card, padding: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: activeColor, opacity: activeAreaMeta.comingSoon ? 0.5 : 1 }} />
            <Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 28, lineHeight: 34 }}>{activeAreaMeta.label}</Text>
          </View>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
            {activeAreaMeta.comingSoon
              ? 'Coming soon'
              : activeAttribute
                ? momentumLabel(activeAttribute.momentum, activeAttribute.status, activeAttribute.paused)
                : 'Calibrating'}
          </Text>
        </View>

        {activeAreaMeta.comingSoon ? (
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 14, lineHeight: 21, marginTop: 10 }}>
            {activeAreaMeta.label} is coming soon. We are focused on Vitality, Intellect, and Clarity first.
          </Text>
        ) : activeAttribute ? (() => {
          const otherNotesAndEntries = Math.max(0, activeAttribute.recorded - activeAttribute.completed - activeAttribute.milestones);
          const cleanMix = evidenceMix({
            completed: activeAttribute.completed,
            notes: otherNotesAndEntries,
            milestones: activeAttribute.milestones,
          });
          recordInvariantCheck(
            `triad_sum:${activeAreaMeta.key}`,
            cleanMix.total === activeAttribute.recorded,
            `expected=${activeAttribute.recorded} actual=${cleanMix.total}`,
          );
          const visibleSegments = cleanMix.segments.filter(segment => segment.value > 0);
          const recentWeek = evidenceMovedThisWeek(activeAttribute.recentItems, today);
          return (
            <View style={{ marginTop: 8 }}>
              <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginBottom: 6 }}>
                {activityLabel(activeAttribute.recorded)}
              </Text>
              <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20 }}>
                {momentumDescription(activeAttribute.momentum, activeAttribute.status, activeAttribute.activeDays, activeAttribute.activeWeeks)}
              </Text>
              {activeAttribute.status !== 'Calibrated' ? (
                <View style={{ marginTop: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
                    <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
                      Rhythm baseline
                    </Text>
                    <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                      Day {Math.min(5, activeAttribute.activeDays)} of 5
                    </Text>
                  </View>
                  <MotionProgress progress={Math.min(1, activeAttribute.activeDays / 5)} color={activeColor} />
                </View>
              ) : null}
              {cleanMix.total > 0 ? (
                <>
                  <Text style={{ ...kicker, marginTop: 16, marginBottom: 8 }}>Activity breakdown</Text>
                  <View accessibilityLabel={`Activity breakdown: ${visibleSegments.map(item => `${item.label} ${item.value}`).join(', ')}`} style={{ height: 8, flexDirection: 'row', overflow: 'hidden', borderRadius: 6, backgroundColor: COLORS.border }}>
                    {visibleSegments.map(segment => segment.share > 0 ? (
                      <View key={segment.key} style={{ width: `${segment.share * 100}%`, height: '100%', backgroundColor: activeColor, opacity: activityOpacity(segment.key) }} />
                    ) : null)}
                  </View>
                  {visibleSegments.map(segment => (
                    <View key={segment.key} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 7 }}>
                      <View style={{ width: 8, height: 8, borderRadius: 4, marginRight: 8, backgroundColor: activeColor, opacity: activityOpacity(segment.key) }} />
                      <Text style={{ flex: 1, color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{segment.label}</Text>
                      <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{segment.value}</Text>
                    </View>
                  ))}
                </>
              ) : null}
              <Text style={{ ...kicker, marginTop: 18, marginBottom: 8 }}>This week</Text>
              {recentWeek.length ? recentWeek.map((item, itemIndex) => (
                <View key={`${item.date}-${item.name}-${itemIndex}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 }}>
                  <Text numberOfLines={1} style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', flex: 1, marginRight: 12 }}>{item.name}</Text>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{friendlyDate(item.date)}</Text>
                </View>
              )) : (
                <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular' }}>
                  {activeAttribute.recorded === 0
                    ? 'No records yet.'
                    : 'Nothing recorded in the last seven days. Your earlier history is still here.'}
                </Text>
              )}
            </View>
          );
        })() : null}
      </View>
      {overview && allAreasZero ? (
        <View style={{ borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginTop: 16 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>
            {totalCalendarCount === 0
              ? 'Your first recorded action will appear here.'
              : `${activityLabel(totalCalendarCount)} outside these areas. Tag new entries with an active area to see them here.`}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}
