import { View } from 'react-native';
import { COLORS } from '../../theme/colors';
import { AppText as Text } from '../AppText';
import { formatBodyDate } from '../../db/bodyTracking';
import { Pressable } from '../Pressable';
import { PrototypeIcon } from '../PrototypeIcon';
import { cardStyle, display, formatExerciseSummary, labelStyle, recordRepSummary } from './shared';
import type { VitalityModel } from './useVitality';

export function RecordsView({
  autoRecords, bestLifts, manualRecords, sessions, setSelectedLiftHistory,
}: VitalityModel['records']) {
  return (
    <>
      {bestLifts.length === 0 && !autoRecords.bestCardioDistance && !autoRecords.bestCardioDuration && !autoRecords.bestBodyweightReps && !autoRecords.bestBodyweightHold && !autoRecords.bestProtein && !autoRecords.bestWater && !autoRecords.bestSleep && sessions.filter(session => session.isBenchmarkAttempt).length === 0 && manualRecords.length === 0 ? (
        <View style={cardStyle}>
          <Text variant="itemTitle" style={{ color: COLORS.text, marginBottom: 6 }}>No personal records yet.</Text>
          <Text variant="body" style={{ color: COLORS.muted }}>Log workouts in Train and nutrition in Fuel. Your personal bests calculate automatically.</Text>
        </View>
      ) : (
        <>
          <View style={cardStyle}>
            <Text style={{ ...labelStyle, marginBottom: 4 }}>Best recorded lifts</Text>
            <Text variant="caption" style={{ color: COLORS.muted, marginBottom: 10 }}>Auto-calculated from Train · weight entered per set</Text>
            {bestLifts.length === 0 ? <Text style={{ color: COLORS.muted }}>Record a strength workout with weights to build lift records.</Text> : bestLifts.map(record => (
              <Pressable
                key={record.name}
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
            ))}
          </View>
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
          {sessions.filter(session => session.isBenchmarkAttempt).length > 0 ? (
            <>
              <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>Personal record attempts</Text>
              {sessions.filter(session => session.isBenchmarkAttempt).map(session => (
                <View key={session.id} style={cardStyle}><Text variant="itemTitle" style={{ color: COLORS.text }}>{session.title || 'Workout'}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{formatBodyDate(session.date)} · {Array.isArray(session.exercises) ? session.exercises.map(formatExerciseSummary).join(' · ') : ''}</Text></View>
              ))}
            </>
          ) : null}
          {manualRecords.length > 0 ? (
            <>
              <Text style={{ ...labelStyle, marginTop: 8, marginBottom: 10 }}>Saved records</Text>
              {manualRecords.map(record => (
                <View key={record.id} style={cardStyle}><Text variant="itemTitle" style={{ color: COLORS.text }}>{display(record.title)}</Text><Text style={{ color: COLORS.muted, marginTop: 4 }}>{formatBodyDate(display(record.date))} · {display(record.detail)}</Text></View>
              ))}
            </>
          ) : null}
        </>
      )}
    </>
  );
}
