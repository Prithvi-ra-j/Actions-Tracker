import { FlashList } from '@shopify/flash-list';
import { useWindowDimensions, View } from 'react-native';
import { dockContentBottom, SPACE } from '../../theme/spacing';
import { COLORS } from '../../theme/colors';
import { AppText as Text } from '../AppText';
import { formatBodyDate } from '../../db/bodyTracking';
import { Pressable } from '../Pressable';
import { PrototypeIcon } from '../PrototypeIcon';
import { cardStyle, display, formatExerciseSummary, labelStyle, recordRepSummary } from './shared';
import type { VitalityModel } from './useVitality';


type Records = VitalityModel['records'];
type RecordRow =
  | { key: string; kind: 'heading'; title: string; detail?: string }
  | { key: string; kind: 'summary' }
  | { key: string; kind: 'lift'; record: Records['bestLifts'][number] }
  | { key: string; kind: 'attempt'; record: Records['sessions'][number] }
  | { key: string; kind: 'manual'; record: Records['manualRecords'][number] };

export function RecordsView({ autoRecords, bestLifts, manualRecords, sessions, setSelectedLiftHistory, header, additionalBottomPadding }: Records & {
  header: React.ReactElement; additionalBottomPadding: number;
}) {
  const { width, fontScale } = useWindowDimensions();
  const attempts = sessions.filter(session => session.isBenchmarkAttempt);
  const hasSummary = Object.values(autoRecords).some(Boolean);
  const rows: RecordRow[] = [];
  if (bestLifts.length) {
    rows.push({ key: 'lifts', kind: 'heading', title: 'Best recorded lifts', detail: 'Weight entered per set' });
    for (const record of bestLifts) rows.push({ key: 'lift:' + record.name, kind: 'lift', record });
  }
  if (hasSummary) rows.push({ key: 'summary', kind: 'summary' });
  if (attempts.length) {
    rows.push({ key: 'attempts', kind: 'heading', title: 'Personal record attempts' });
    for (const record of attempts) rows.push({ key: 'attempt:' + record.id, kind: 'attempt', record });
  }
  if (manualRecords.length) {
    rows.push({ key: 'records', kind: 'heading', title: 'Saved records' });
    for (const record of manualRecords) rows.push({ key: 'manual:' + record.id, kind: 'manual', record });
  }
  return <FlashList
    data={rows}
    keyExtractor={item => item.key}
    getItemType={item => item.kind}
    ListHeaderComponent={header}
    ListEmptyComponent={<View style={cardStyle}><Text variant="itemTitle">No personal records yet.</Text><Text variant="body" style={{ color: COLORS.muted }}>Log workouts in Train and nutrition in Fuel to see your personal records.</Text></View>}
    showsVerticalScrollIndicator={false}
    contentContainerStyle={{ paddingBottom: dockContentBottom(width, fontScale) + additionalBottomPadding }}
    ItemSeparatorComponent={() => <View style={{ height: SPACE.xs }} />}
    renderItem={({ item }) => {
      if (item.kind === 'heading') return <View style={{ paddingVertical: SPACE.xs }}>
        <Text accessibilityRole="header" style={labelStyle}>{item.title}</Text>
        {item.detail ? <Text variant="caption" style={{ color: COLORS.muted }}>{item.detail}</Text> : null}
      </View>;
      if (item.kind === 'summary') return <>
          {autoRecords.bestCardioDistance || autoRecords.bestCardioDuration || autoRecords.bestBodyweightReps || autoRecords.bestBodyweightHold ? (
            <View style={cardStyle}>
              <Text style={{ ...labelStyle, marginBottom: 10 }}>Cardio and bodyweight records</Text>
              {autoRecords.bestCardioDistance ? (
                <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text variant="itemTitle" style={{ color: COLORS.text }}>{autoRecords.bestCardioDistance.name}</Text><Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{formatBodyDate(autoRecords.bestCardioDistance.date)} · Longest distance</Text></View>
                  <Text variant="caption" style={{ color: COLORS.text }}>{autoRecords.bestCardioDistance.value} km</Text>
                </View>
              ) : null}
              {autoRecords.bestCardioDuration ? (
                <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text variant="itemTitle" style={{ color: COLORS.text }}>{autoRecords.bestCardioDuration.name}</Text><Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{formatBodyDate(autoRecords.bestCardioDuration.date)} · Longest session</Text></View>
                  <Text variant="caption" style={{ color: COLORS.text }}>{autoRecords.bestCardioDuration.value} min</Text>
                </View>
              ) : null}
              {autoRecords.bestBodyweightReps ? (
                <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text variant="itemTitle" style={{ color: COLORS.text }}>{autoRecords.bestBodyweightReps.name}</Text><Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{formatBodyDate(autoRecords.bestBodyweightReps.date)} · Max reps</Text></View>
                  <Text variant="caption" style={{ color: COLORS.text }}>{autoRecords.bestBodyweightReps.value} reps</Text>
                </View>
              ) : null}
              {autoRecords.bestBodyweightHold ? (
                <View style={{ minHeight: 48, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text variant="itemTitle" style={{ color: COLORS.text }}>{autoRecords.bestBodyweightHold.name}</Text><Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{formatBodyDate(autoRecords.bestBodyweightHold.date)} · Longest hold</Text></View>
                  <Text variant="caption" style={{ color: COLORS.text }}>{autoRecords.bestBodyweightHold.value} sec</Text>
                </View>
              ) : null}
            </View>
          ) : null}
          {autoRecords.bestProtein || autoRecords.bestWater || autoRecords.bestSleep ? (
            <View style={cardStyle}>
              <Text style={{ ...labelStyle, marginBottom: 10 }}>Highest recorded totals</Text>
              {autoRecords.bestProtein ? (
                <View style={{ minHeight: 46, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text variant="itemTitle" style={{ color: COLORS.text }}>Highest protein day</Text><Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{formatBodyDate(autoRecords.bestProtein.date)}</Text></View>
                  <Text variant="caption" style={{ color: COLORS.text }}>{autoRecords.bestProtein.value} g</Text>
                </View>
              ) : null}
              {autoRecords.bestWater ? (
                <View style={{ minHeight: 46, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text variant="itemTitle" style={{ color: COLORS.text }}>Highest water day</Text><Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{formatBodyDate(autoRecords.bestWater.date)}</Text></View>
                  <Text variant="dataLabel" style={{ color: COLORS.text, fontVariant: ['tabular-nums'] }}>{autoRecords.bestWater.value.toLocaleString('en-US')} ml</Text>
                </View>
              ) : null}
              {autoRecords.bestSleep ? (
                <View style={{ minHeight: 46, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View><Text variant="itemTitle" style={{ color: COLORS.text }}>Longest sleep</Text><Text variant="caption" style={{ color: COLORS.muted, marginTop: 2 }}>{formatBodyDate(autoRecords.bestSleep.date)}</Text></View>
                  <Text variant="caption" style={{ color: COLORS.text }}>{autoRecords.bestSleep.value} h</Text>
                </View>
              ) : null}
            </View>
          ) : null}

      </>;
      if (item.kind === 'lift') {
        const { record } = item;
        return (
              <Pressable
                accessibilityLabel={`View history for ${record.name}, best ${record.weight} kg`}
                onPress={() => setSelectedLiftHistory(record.name)}
                style={{ minHeight: 52, borderTopWidth: 1, borderTopColor: COLORS.border, paddingVertical: 8, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
              >
                <View style={{ flex: 1 }}>
                  <Text variant="itemTitle" style={{ color: COLORS.text }}>{record.name}</Text>
                  <Text variant="caption" style={{ color: COLORS.muted, marginTop: 3 }}>{formatBodyDate(record.date)} · {recordRepSummary(record.exercise, record.weight)}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text variant="dataLabel" style={{ color: COLORS.text, fontVariant: ['tabular-nums'] }}>{record.weight} kg</Text>
                  <PrototypeIcon name="forward" size={14} color={COLORS.muted} />
                </View>
              </Pressable>

        );
      }
      const { record } = item;
      return <View style={cardStyle}>
        <Text variant="itemTitle">{display(record.title) || 'Workout'}</Text>
        <Text variant="bodySmall" style={{ color: COLORS.muted }}>
          {formatBodyDate(display(record.date))}
          {item.kind === 'attempt' ? ' · ' + item.record.exercises.map(formatExerciseSummary).join(' · ') : ' · ' + display(record.detail)}
        </Text>
      </View>;
    }}
  />;
}
