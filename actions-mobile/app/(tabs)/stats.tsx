import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { RADII } from '../../src/theme/radii';
import { SPACE } from '../../src/theme/spacing';
import { ACTIVE_GROWTH_AREAS, GrowthAreaKey } from '../../src/data/growthAreas';
import { GrowthOverview, loadGrowthOverview } from '../../src/db/growthOverview';
import { countWorkoutEvidence, loadPlanReview, loadReviewDimensions } from '../../src/db/planReview';
import { localDateStr, parseLocalDate } from '../../src/core/dateHelpers';
import { evidenceMix, evidenceMovedThisWeek, momentumDescription, momentumLabel } from '../../src/core/progressPresentation';
import { subscribeToActivityChanges } from '../../src/core/dataEvents';
import { recordInvariantCheck } from '../../src/core/flightRecorder';
import { selectionHaptic } from '../../src/native/haptics';
import { AppText as Text } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { MotionItem } from '../../src/ui/MotionItem';
import { MotionProgress } from '../../src/ui/MotionProgress';
import { NumberRoll } from '../../src/ui/NumberRoll';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { planningStyles } from '../../src/ui/PlanningForm';

const kicker = { ...TYPOGRAPHY.label, color: COLORS.muted };
const DAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
// Monochrome tonal steps keep attributes on-system (one ember accent reserved for active energy).
const UNSELECTED_AREA_TONES = [COLORS.disabledText, COLORS.muted, COLORS.creamMuted] as const;
const CELL_HIT_SLOP = { top: 4, bottom: 4, left: 4, right: 4 };

function activityOpacity(key: string) {
  if (key === 'notes') return 0.68;
  if (key === 'milestones') return 0.4;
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
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof loadPlanReview>> | null>(null);
  const [workoutCount, setWorkoutCount] = useState(0);
  const [dimensions, setDimensions] = useState<Awaited<ReturnType<typeof loadReviewDimensions>>>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedArea, setSelectedArea] = useState<GrowthAreaKey>('body');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [gridSize, setGridSize] = useState({ width: 0, height: 0 });

  const load = useCallback(async () => {
    setError(false);
    try {
      const date = localDateStr();
      const [activity, consistency, labels, workouts] = await Promise.all([
        loadGrowthOverview(date), loadPlanReview(undefined, date), loadReviewDimensions(), countWorkoutEvidence(date),
      ]);
      setOverview(activity);
      setPlan(consistency);
      setDimensions(labels);
      setWorkoutCount(workouts);
    } catch { setError(true); }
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
  const activeDays28 = calendar.filter(day => day.count > 0).length;
  const restDays28 = calendar.filter(day => day.rest).length;

  const areaRows = useMemo(
    () => ACTIVE_GROWTH_AREAS.map((area, index) => ({
      area,
      count: overview?.attributes[area.key]?.recorded ?? 0,
      unselectedTone: UNSELECTED_AREA_TONES[index % UNSELECTED_AREA_TONES.length]!,
    })),
    [overview],
  );
  const totalAreaCount = areaRows.reduce((sum, item) => sum + item.count, 0);
  const allAreasZero = overview ? areaRows.every(item => item.count === 0) : false;
  const activeAreaMeta = ACTIVE_GROWTH_AREAS.find(area => area.key === selectedArea) ?? ACTIVE_GROWTH_AREAS[0]!;
  const activeAttribute = overview?.attributes[activeAreaMeta.key];
  const proportionSummary = areaRows
    .map(item => {
      const pct = totalAreaCount > 0 ? Math.round((item.count / totalAreaCount) * 100) : 0;
      return `${item.area.label} ${item.count} (${pct}%)`;
    })
    .join(', ');

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: SPACE.md }}>Progress.</Text>
      {plan ? <View style={[planningStyles.card, { marginBottom: SPACE.md }]}>
        <Text accessibilityRole="header" style={planningStyles.heading}>Plan follow-through</Text>
        <Text style={planningStyles.label}>Last 7 days</Text>
        <Text style={planningStyles.text}>{plan.planned ? `${plan.completed} of ${plan.planned} complete` : 'No planned actions in this window.'}</Text>
        {plan.unrecorded ? <Text style={planningStyles.muted}>{plan.unrecorded} unrecorded</Text> : null}
        {plan.missed ? <Text style={planningStyles.muted}>{plan.missed} skipped</Text> : null}
        {plan.partial ? <Text style={planningStyles.muted}>{plan.partial} partial</Text> : null}
        {plan.excused ? <Text style={planningStyles.muted}>{plan.excused} excused or moved</Text> : null}
        <Button label="Review goal outcomes" secondary onPress={() => router.push('/(tabs)/goals')} />
      </View> : null}
      {workoutCount > 0 ? <View style={[planningStyles.card, { marginBottom: SPACE.md }]}>
        <Text accessibilityRole="header" style={planningStyles.heading}>Vitality records</Text>
        <Text style={planningStyles.text}>{workoutCount} {workoutCount === 1 ? 'workout' : 'workouts'} recorded in the last 7 days</Text>
      </View> : null}

      {error ? (
        <View style={{ marginBottom: SPACE.lg }}>
          <Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: SPACE.xs }}>
            Could not load your progress.
          </Text>
          <Button label="Retry" onPress={() => void load()} />
        </View>
      ) : null}

      {!overview && !error ? (
        <View style={{ gap: SPACE.sm, marginBottom: SPACE.lg }}>
          <Skeleton height={312} borderRadius={RADII.hero} />
          <Skeleton height={300} borderRadius={RADII.card} />
        </View>
      ) : null}

      {calendar.length === 28 ? (
        <View
          style={{
            backgroundColor: COLORS.surface,
            borderColor: COLORS.border,
            borderWidth: 1,
            borderRadius: RADII.hero,
            padding: SPACE.md,
            marginBottom: SPACE.md,
          }}
        >
          {/* 28-day active days summary */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: SPACE.sm }}>
            <View style={{ flex: 1 }}>
              <Text style={kicker}>Last 28 days</Text>
              {activeDays28 === 0 && totalCalendarCount === 0 ? (
                <Text
                  style={{
                    color: COLORS.text,
                    fontFamily: 'InstrumentSerif_400Regular',
                    fontSize: 34,
                    lineHeight: 42,
                    marginTop: SPACE.xxs,
                  }}
                >
                  Room to begin.
                </Text>
              ) : (
                <View
                  accessible
                  accessibilityLabel={`${activeDays28} of 28 ${activeDays28 === 1 ? 'day' : 'days'} active`}
                  style={{ flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: SPACE.xs, marginTop: SPACE.xxs }}
                >
                  <NumberRoll value={activeDays28} style={{ fontSize: 48, color: COLORS.text }} />
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 13 }}>
                    / 28 {activeDays28 === 1 ? 'day' : 'days'} active
                  </Text>
                </View>
              )}
            </View>
            {totalCalendarCount > 0 || restDays28 > 0 ? (
              <View style={{ alignItems: 'flex-end', paddingTop: SPACE.xxs, gap: SPACE.xxs }}>
                <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 13 }}>
                  {totalCalendarCount} {totalCalendarCount === 1 ? 'entry' : 'entries'}
                </Text>
                {restDays28 > 0 ? (
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
                    {restDays28} rest {restDays28 === 1 ? 'day' : 'days'}
                  </Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {activeDays28 === 0 && totalCalendarCount === 0 ? (
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 14, lineHeight: 20, marginTop: SPACE.xxs }}>
              Your first recorded action will light up this calendar.
            </Text>
          ) : null}

          <View style={{ height: 1, backgroundColor: COLORS.border, marginVertical: SPACE.md }} />

          {/* Interactive 28-day heatmap */}
          <View style={{ flexDirection: 'row', gap: SPACE.xs, marginBottom: SPACE.xs }}>
            {calendarRows[0]?.map(day => {
              const weekday = parseLocalDate(day.date)?.getDay() ?? 0;
              return (
                <Text
                  key={`hdr-${day.date}`}
                  style={{ flex: 1, textAlign: 'center', color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}
                >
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
              style={{ gap: SPACE.xs }}
            >
              {calendarRows.map((row, rowIndex) => (
                <View key={`row-${rowIndex}`} style={{ flexDirection: 'row', gap: SPACE.xs }}>
                  {row.map(day => {
                    const isSelected = selectedDate === day.date;
                    const fill = day.count > 0 ? COLORS.accent : day.rest ? COLORS.surface2 : COLORS.border;
                    return (
                      <Pressable
                        key={day.date}
                        hitSlop={CELL_HIT_SLOP}
                        accessibilityLabel={`${friendlyDate(day.date)}: ${day.rest ? 'rest day, ' : ''}${activityLabel(day.count)}`}
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => setSelectedDate(current => current === day.date ? null : day.date)}
                        style={{
                          flex: 1,
                          minHeight: 40,
                          borderRadius: SPACE.xs,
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

          {/* Inspection line + legend */}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.sm }}>
            <Text
              numberOfLines={2}
              style={{
                flex: 1,
                minWidth: 160,
                color: selectedDay ? COLORS.text : COLORS.muted,
                fontFamily: 'GeistMono_400Regular',
                fontSize: 12,
                lineHeight: 17,
              }}
            >
              {selectedDay
                ? selectedDay.rest
                  ? selectedDay.count > 0
                    ? `${friendlyDate(selectedDay.date)} · Rest day · ${selectedDay.count} ${selectedDay.count === 1 ? 'entry' : 'entries'}`
                    : `${friendlyDate(selectedDay.date)} · Rest day`
                  : `${friendlyDate(selectedDay.date)} · ${activityLabel(selectedDay.count)}`
                : 'Tap or drag across days to inspect.'}
            </Text>
            <View
              accessible
              accessibilityLabel="Legend: quiet day, more activity, rest day"
              style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.sm }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xxs }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.border }} />
                <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_400Regular' }}>Quiet</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xxs }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.accent, opacity: 0.34 }} />
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.accent, opacity: 0.62 }} />
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.accent, opacity: 1 }} />
                <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_400Regular' }}>More</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xxs }}>
                <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: COLORS.surface2, borderWidth: 1, borderColor: COLORS.creamMuted }} />
                <Text style={{ color: COLORS.muted, fontSize: 12, fontFamily: 'GeistMono_400Regular' }}>Rest</Text>
              </View>
            </View>
          </View>
        </View>
      ) : null}

      {dimensions.some(dimension => dimension.goals.length || dimension.actions.length) ? (
        <View style={[planningStyles.card, { marginBottom: SPACE.md }]}>
          <Text accessibilityRole="header" style={planningStyles.heading}>Your dimensions</Text>
          {dimensions.filter(dimension => dimension.goals.length || dimension.actions.length).map(dimension => (
            <View key={dimension.id} style={planningStyles.stack}>
              <Text style={planningStyles.label}>{dimension.label}</Text>
              {dimension.goals.map(goal => (
                <Button key={`goal:${goal.id}`} label={goal.title} accessibilityLabel={`Goal: ${goal.title}`} secondary onPress={() => router.push({ pathname: '/goal/[id]', params: { id: goal.id } })} />
              ))}
              {dimension.actions.map(action => (
                <Button key={`action:${action.id}`} label={action.name} accessibilityLabel={`Action: ${action.name}`} secondary onPress={() => router.push({ pathname: '/habit/[id]', params: { id: action.id } })} />
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {overview ? <Button label={showHistory ? 'Hide legacy area history' : 'Show legacy area history'} secondary onPress={() => setShowHistory(value => !value)} /> : null}
      {overview && showHistory ? (
        <View
          style={{
            backgroundColor: COLORS.surface,
            borderColor: COLORS.border,
            borderWidth: 1,
            borderRadius: RADII.card,
            padding: SPACE.md,
          }}
        >
          {/* Monochrome growth area proportion bar */}
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: SPACE.sm }}>
            <Text style={kicker}>Growth areas</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
              {totalAreaCount > 0 ? `${totalAreaCount} total` : 'Effort share'}
            </Text>
          </View>

          <View
            accessibilityLabel={totalAreaCount > 0 ? `Growth area share: ${proportionSummary}` : 'No growth area activity recorded yet'}
            style={{
              height: 12,
              flexDirection: 'row',
              gap: 2,
              borderRadius: RADII.pill,
              backgroundColor: totalAreaCount > 0 ? 'transparent' : COLORS.surface2,
              borderWidth: totalAreaCount > 0 ? 0 : 1,
              borderColor: COLORS.border,
              overflow: 'hidden',
              marginBottom: SPACE.sm,
            }}
          >
            {totalAreaCount > 0
              ? areaRows.filter(item => item.count > 0).map(item => {
                  const isSelected = item.area.key === selectedArea;
                  return (
                    <View
                      key={`bar-${item.area.key}`}
                      style={{
                        flex: item.count,
                        height: '100%',
                        borderRadius: 3,
                        backgroundColor: isSelected ? COLORS.cream : item.unselectedTone,
                        opacity: isSelected ? 1 : 0.72,
                      }}
                    />
                  );
                })
              : null}
          </View>

          {/* Accessible monochrome pill tabs that scale naturally with Dynamic Type */}
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: SPACE.xs }}>
            {areaRows.map(({ area, count, unselectedTone }) => {
              const isSelected = area.key === selectedArea;
              const pct = totalAreaCount > 0 ? Math.round((count / totalAreaCount) * 100) : 0;
              return (
                <Pressable
                  key={`tab-${area.key}`}
                  accessibilityRole="tab"
                  accessibilityLabel={`${area.label}, ${count} recorded${totalAreaCount > 0 ? `, ${pct} percent` : ''}`}
                  accessibilityState={{ selected: isSelected }}
                  haptic="selection"
                  pressSize="control"
                  onPress={() => setSelectedArea(area.key)}
                  style={{
                    flex: 1,
                    flexShrink: 1,
                    minHeight: 54,
                    paddingVertical: SPACE.xs,
                    paddingHorizontal: SPACE.xs,
                    borderRadius: RADII.chip,
                    backgroundColor: isSelected ? COLORS.selectedSurface : COLORS.surface2,
                    borderWidth: isSelected ? 1.5 : 1,
                    borderColor: isSelected ? COLORS.cream : COLORS.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: SPACE.xxs,
                  }}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xxs }}>
                    <View
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: 3.5,
                        backgroundColor: isSelected ? COLORS.cream : unselectedTone,
                        opacity: isSelected ? 1 : 0.85,
                      }}
                    />
                    <Text
                      numberOfLines={2}
                      style={{
                        color: isSelected ? COLORS.cream : COLORS.text,
                        fontFamily: isSelected ? 'Geist_600SemiBold' : 'Geist_400Regular',
                        fontSize: 13,
                        textAlign: 'center',
                        flexShrink: 1,
                      }}
                    >
                      {area.label}
                    </Text>
                  </View>
                  <Text
                    style={{
                      color: isSelected ? COLORS.cream : COLORS.muted,
                      fontFamily: 'GeistMono_500Medium',
                      fontSize: 12,
                      textAlign: 'center',
                      fontVariant: ['tabular-nums'],
                    }}
                  >
                    {totalAreaCount > 0 ? `${count} · ${pct}%` : `${count}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={{ height: 1, backgroundColor: COLORS.border, marginVertical: SPACE.md }} />

          {/* Selected area detail panel */}
          <MotionItem key={activeAreaMeta.key} variant="rise">
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: SPACE.xs }}>
              <Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 28, lineHeight: 34, flexShrink: 1 }}>
                {activeAreaMeta.label}
              </Text>
              <View
                style={{
                  paddingHorizontal: SPACE.sm,
                  paddingVertical: SPACE.xxs,
                  borderRadius: RADII.pill,
                  backgroundColor: COLORS.surface2,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
              >
                <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                  {activeAttribute
                    ? momentumLabel(activeAttribute.momentum, activeAttribute.status, activeAttribute.paused)
                    : 'Calibrating'}
                </Text>
              </View>
            </View>

            {activeAttribute ? (() => {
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
                <View style={{ marginTop: SPACE.xs }}>
                  <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginBottom: SPACE.xxs }}>
                    {activityLabel(activeAttribute.recorded)}
                  </Text>
                  <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 20 }}>
                    {momentumDescription(activeAttribute.momentum, activeAttribute.status, activeAttribute.activeDays, activeAttribute.activeWeeks)}
                  </Text>
                  {activeAttribute.status !== 'Calibrated' ? (
                    <View style={{ marginTop: SPACE.sm }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACE.xs }}>
                        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>
                          Rhythm baseline
                        </Text>
                        <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                          Day {Math.min(5, activeAttribute.activeDays)} of 5
                        </Text>
                      </View>
                      <MotionProgress progress={Math.min(1, activeAttribute.activeDays / 5)} color={COLORS.text} />
                    </View>
                  ) : null}
                  {cleanMix.total > 0 ? (
                    <>
                      <Text style={{ ...kicker, marginTop: SPACE.md, marginBottom: SPACE.xs }}>Activity breakdown</Text>
                      <View
                        accessibilityLabel={`Activity breakdown: ${visibleSegments.map(item => `${item.label} ${item.value}`).join(', ')}`}
                        style={{ height: 8, flexDirection: 'row', overflow: 'hidden', borderRadius: RADII.pill, backgroundColor: COLORS.border }}
                      >
                        {visibleSegments.map(segment => segment.share > 0 ? (
                          <View
                            key={segment.key}
                            style={{ width: `${segment.share * 100}%`, height: '100%', backgroundColor: COLORS.text, opacity: activityOpacity(segment.key) }}
                          />
                        ) : null)}
                      </View>
                      {visibleSegments.map(segment => (
                        <View key={segment.key} style={{ flexDirection: 'row', alignItems: 'center', marginTop: SPACE.xs }}>
                          <View style={{ width: 8, height: 8, borderRadius: 4, marginRight: SPACE.xs, backgroundColor: COLORS.text, opacity: activityOpacity(segment.key) }} />
                          <Text style={{ flex: 1, color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 13 }}>{segment.label}</Text>
                          <Text style={{ color: COLORS.text, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{segment.value}</Text>
                        </View>
                      ))}
                    </>
                  ) : null}
                  <Text style={{ ...kicker, marginTop: SPACE.lg, marginBottom: SPACE.xs }}>This week</Text>
                  {recentWeek.length ? recentWeek.map((item, itemIndex) => (
                    <View key={`${item.date}-${item.name}-${itemIndex}`} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: SPACE.xxs }}>
                      <Text numberOfLines={1} style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', flex: 1, marginRight: SPACE.sm }}>{item.name}</Text>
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
          </MotionItem>
        </View>
      ) : null}

      {overview && showHistory && allAreasZero && totalCalendarCount > 0 ? (
        <View style={{ borderRadius: RADII.card, borderWidth: 1, borderColor: COLORS.border, padding: SPACE.md, marginTop: SPACE.md }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>
            {`${activityLabel(totalCalendarCount)} outside these areas. Tag new entries with an active area to see them here.`}
          </Text>
        </View>
      ) : null}
    </Screen>
  );
}
