import { useCallback, useState } from 'react';
import { Share, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { logFunnelEvent } from '../../src/db/funnelLog';
import { recordInvariantCheck } from '../../src/core/flightRecorder';
import { localDateStr } from '../../src/core/dateHelpers';
import { monthRange, recapWeekLabel, summarizeRecap, weekRange } from '../../src/core/recapSummary';
import { logsRepository, occurrencesRepository, OccurrenceRecord } from '../../src/db/launchRepositories';
import { DocumentRecord } from '../../src/db/repositories';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { MotionItem } from '../../src/ui/MotionItem';
import { RecapShareCard } from '../../src/ui/ShareCardPreview';

const kicker = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium' as const, fontSize: 12, textTransform: 'uppercase' as const };

function monthTitle(date: string) {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
}

export default function RecapsScreen() {
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [logs, setLogs] = useState<DocumentRecord[]>([]);
  const [week, setWeek] = useState(0);
  const [month, setMonth] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [notice, setNotice] = useState('');
  const [cardVariant, setCardVariant] = useState<'poster' | 'edition'>('poster');
  const today = localDateStr();

  const load = useCallback(async () => {
    setError(false);
    try {
      const [nextOccurrences, nextLogs] = await Promise.all([occurrencesRepository.getAll(), logsRepository.getAll()]);
      setOccurrences(nextOccurrences);
      setLogs(nextLogs);
    } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const weekPeriod = weekRange(today, week);
  const weekSummary = summarizeRecap(occurrences, logs, weekPeriod.startDate, weekPeriod.endDate);
  recordInvariantCheck(
    'recap_week_bounds',
    weekSummary.activeDays + weekSummary.restDays <= 7 && weekSummary.totalRestDays >= weekSummary.restDays,
    `active=${weekSummary.activeDays} quietRest=${weekSummary.restDays} totalRest=${weekSummary.totalRestDays}`,
  );
  const monthPeriod = monthRange(today, month);
  const monthSummary = summarizeRecap(occurrences, logs, monthPeriod.startDate, monthPeriod.endDate);

  async function share(kind: 'week' | 'month') {
    const summary = kind === 'week' ? weekSummary : monthSummary;
    const period = kind === 'week' ? recapWeekLabel(summary.startDate, summary.endDate) : monthTitle(summary.startDate);
    const message = `${kind === 'week' ? 'My weekly recap' : 'My monthly recap'} · ${period}\nActive days: ${summary.activeDays}. Habit completions: ${summary.completed}. Rest ${summary.totalRestDays === 1 ? 'day' : 'days'}: ${summary.totalRestDays}.`;
    try {
      await Share.share({ message });
      void logFunnelEvent('recap_shared', kind);
      setNotice('Your recap is ready to share.');
    } catch {
      setNotice('Sharing is not available right now.');
    }
  }

  return (
    <Screen>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 16 }}>Recaps.</Text>
      {loading ? <Skeleton height={300} borderRadius={24} /> : error ? (
        <View style={{ marginBottom: 20 }}><Text accessibilityRole="alert" style={{ color: COLORS.text, marginBottom: 8 }}>Could not load your recaps.</Text><Button label="Retry" onPress={() => void load()} /></View>
      ) : (
        <>
          <Text style={{ ...kicker, marginBottom: 10 }}>{week === 0 ? 'This week' : week === 1 ? 'Last week' : 'Past week'}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <Pressable accessibilityLabel="Previous week" onPress={() => setWeek(value => value + 1)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center' }}><PrototypeIcon name="back" color={COLORS.text} size={20} /></Pressable>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>{recapWeekLabel(weekSummary.startDate, weekSummary.endDate)}</Text>
            <Pressable accessibilityLabel="Next week" disabled={week === 0} onPress={() => setWeek(value => Math.max(0, value - 1))} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface2, opacity: week === 0 ? 0.3 : 1, alignItems: 'center', justifyContent: 'center' }}><PrototypeIcon name="forward" color={COLORS.text} size={20} /></Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {(['poster', 'edition'] as const).map(option => {
              const selected = cardVariant === option;
              return (
                <Pressable
                  key={option}
                  accessibilityLabel={`${option === 'poster' ? 'Dark poster' : 'Cream edition'} card style`}
                  accessibilityState={{ selected }}
                  haptic="selection"
                  onPress={() => setCardVariant(option)}
                  style={{
                    flex: 1,
                    minHeight: 40,
                    borderRadius: 20,
                    borderWidth: 1,
                    borderColor: selected ? COLORS.cream : COLORS.border,
                    backgroundColor: selected ? COLORS.selectedSurface : COLORS.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Text style={{ color: selected ? COLORS.cream : COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12 }}>
                    {option === 'poster' ? 'Dark poster' : 'Cream edition'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <MotionItem key={`week-${week}-${cardVariant}`} variant="pop">
            <RecapShareCard
              variant={cardVariant}
              periodLabel={recapWeekLabel(weekSummary.startDate, weekSummary.endDate)}
              headline={weekSummary.activeDays === 0 ? 'Room to begin.' : `Showed up on\n${weekSummary.activeDays} ${weekSummary.activeDays === 1 ? 'day' : 'days'}.`}
              completed={weekSummary.completed}
              activeDays={weekSummary.activeDays}
              restDays={weekSummary.totalRestDays}
            />
          </MotionItem>
          <Button label="Share weekly recap" onPress={() => void share('week')} style={{ marginTop: 12 }} />

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 28, marginBottom: 10 }}>
            <Text style={{ ...kicker }}>Monthly recap</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable accessibilityLabel="Previous month" onPress={() => setMonth(value => value + 1)} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface2, alignItems: 'center', justifyContent: 'center' }}><PrototypeIcon name="back" color={COLORS.text} size={18} /></Pressable>
              <Pressable accessibilityLabel="Next month" disabled={month === 0} onPress={() => setMonth(value => Math.max(0, value - 1))} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: COLORS.surface2, opacity: month === 0 ? 0.3 : 1, alignItems: 'center', justifyContent: 'center' }}><PrototypeIcon name="forward" color={COLORS.text} size={18} /></Pressable>
            </View>
          </View>
          <View style={{ padding: 18, borderRadius: 20, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surface }}>
            <Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 27 }}>{monthTitle(monthSummary.startDate)}</Text>
            <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', lineHeight: 21, marginTop: 8 }}>
              You recorded actions on {monthSummary.activeDays} {monthSummary.activeDays === 1 ? 'day' : 'days'}, with {monthSummary.completed} habit {monthSummary.completed === 1 ? 'completion' : 'completions'} and {monthSummary.totalRestDays} {monthSummary.totalRestDays === 1 ? 'rest day' : 'rest days'}.
            </Text>
            <Button label="Share monthly recap" onPress={() => void share('month')} secondary style={{ marginTop: 14 }} />
          </View>

          <Text style={{ ...kicker, marginTop: 28, marginBottom: 10 }}>Past recaps</Text>
          <View style={{ borderRadius: 18, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 10 }}>
            {Array.from({ length: 5 }, (_, index) => index + 1).map(offset => {
              const range = monthRange(today, offset);
              const title = monthTitle(range.startDate);
              return (
                <Pressable key={range.startDate} accessibilityLabel={`View ${title} recap`} onPress={() => setMonth(offset)} style={{ minHeight: 52, borderBottomWidth: offset === 5 ? 0 : 1, borderBottomColor: COLORS.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 8 }}>
                  <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>{title}</Text>
                  {month === offset ? <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12 }}>Viewing</Text> : <PrototypeIcon name="forward" color={COLORS.muted} size={17} />}
                </Pressable>
              );
            })}
          </View>
          {notice ? <Text accessibilityLiveRegion="polite" style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', marginTop: 12 }}>{notice}</Text> : null}
        </>
      )}
    </Screen>
  );
}
