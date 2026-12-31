import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Share, View } from 'react-native';
import * as Sharing from 'expo-sharing';
import { useFocusEffect } from 'expo-router';
import { logFunnelEvent } from '../../src/db/funnelLog';
import { recordInvariantCheck } from '../../src/core/flightRecorder';
import { getDatabase } from '../../src/db/sqlite';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { localDateStr } from '../../src/core/dateHelpers';
import { monthRange, recapWeekLabel, summarizeRecap, weekRange } from '../../src/core/recapSummary';
import { logsRepository, occurrencesRepository, OccurrenceRecord } from '../../src/db/launchRepositories';
import { DocumentRecord } from '../../src/db/repositories';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { SPACE } from '../../src/theme/spacing';
import { RADII } from '../../src/theme/radii';
import { AppText as Text } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { RecapShareCard } from '../../src/ui/ShareCardPreview';

type Period = 'week' | 'month';
type CardVariant = 'poster' | 'edition';

function RecapChoice({ label, selected, disabled, onPress }: {
  label: string; selected: boolean; disabled: boolean; onPress: () => void;
}) {
  return (
    <Pressable accessibilityLabel={label} accessibilityState={{ selected }} disabled={disabled} onPress={onPress} haptic="selection"
      style={{ flex: 1, minHeight: 48, borderRadius: RADII.pill, borderWidth: 1, borderColor: COLORS.border, backgroundColor: selected ? COLORS.selectedSurface : COLORS.surface, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xxs, paddingHorizontal: SPACE.xs }}>
      {selected ? <PrototypeIcon name="check" size={14} color={COLORS.cream} /> : null}
      <Text style={{ ...TYPOGRAPHY.label, color: selected ? COLORS.cream : COLORS.text, flexShrink: 1, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

const periodButton = { width: 48, height: 48, borderRadius: RADII.pill, backgroundColor: COLORS.surface2, alignItems: 'center' as const, justifyContent: 'center' as const };

export default function RecapsScreen() {
  const [data, setData] = useState<{ occurrences: OccurrenceRecord[]; logs: DocumentRecord[] } | null>(null);
  const [period, setPeriod] = useState<Period>('week');
  const [offsets, setOffsets] = useState({ week: 0, month: 0 });
  const [error, setError] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [notice, setNotice] = useState('');
  const [cardVariant, setCardVariant] = useState<CardVariant>('poster');
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const sharePending = useRef(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const db = await getDatabase();
      const [occurrences, logs] = await Promise.all([occurrencesRepository.readAll(db), logsRepository.readAll(db)]);
      setData({ occurrences, logs });
    } catch {
      setError(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const today = localDateStr();
  const offset = offsets[period];
  const { startDate, endDate } = (period === 'week' ? weekRange : monthRange)(today, offset);
  const summary = data ? summarizeRecap(data.occurrences, data.logs, startDate, endDate) : null;
  const activeDays = summary?.activeDays;
  const quietRest = summary?.restDays;
  const restDays = summary?.totalRestDays;
  useEffect(() => {
    if (period !== 'week' || activeDays === undefined || quietRest === undefined || restDays === undefined) return;
    recordInvariantCheck('recap_week_bounds', activeDays + quietRest <= 7 && restDays >= quietRest,
      `active=${activeDays} quietRest=${quietRest} totalRest=${restDays}`);
  }, [period, activeDays, quietRest, restDays]);
  const periodLabel = period === 'week'
    ? recapWeekLabel(startDate, endDate)
    : new Date(Number(startDate.slice(0, 4)), Number(startDate.slice(5, 7)) - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  function changeOffset(delta: number) {
    setNotice('');
    setOffsets(current => ({ ...current, [period]: Math.max(0, current[period] + delta) }));
  }

  async function share() {
    if (!summary || sharePending.current) return;
    sharePending.current = true;
    setSharing(true);
    setNotice('');
    try {
      const title = period === 'week' ? 'Weekly recap' : 'Monthly recap';
      if (Platform.OS === 'web' || !await Sharing.isAvailableAsync()) {
        await Share.share({ message: [title, periodLabel, `Habit completions: ${summary.completed}. Active days: ${summary.activeDays}. Rest days: ${summary.totalRestDays}.`].join('\n') });
      } else {
        const { captureRef } = await import('react-native-view-shot');
        const uri = await captureRef(cardRef, { format: 'png' });
        await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title });
      }
      void logFunnelEvent('recap_shared', period);
    } catch {
      setNotice('Could not share your recap. Try again.');
    } finally {
      sharePending.current = false;
      setSharing(false);
    }
  }

  return (
    <Screen>
      <View style={{ gap: SPACE.md }}>
        <Text accessibilityRole="header" style={{ ...TYPOGRAPHY.display, color: COLORS.text }}>Recaps.</Text>
        {error ? <Button label="Could not load recaps. Retry" secondary onPress={() => void load()} /> : !summary ? (
          <Skeleton height={300} borderRadius={RADII.hero} />
        ) : (
          <>
            <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
              {(['week', 'month'] as const).map(option => <RecapChoice key={option} label={option === 'week' ? 'Week' : 'Month'} selected={period === option} disabled={sharing} onPress={() => { setPeriod(option); setNotice(''); }} />)}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs }}>
              <Pressable accessibilityLabel={`Previous ${period}`} disabled={sharing} onPress={() => changeOffset(1)} style={periodButton}>
                <PrototypeIcon name="back" color={COLORS.text} size={20} />
              </Pressable>
              <Text accessibilityLiveRegion="polite" style={{ ...TYPOGRAPHY.body, flex: 1, color: COLORS.text, textAlign: 'center' }}>{periodLabel}</Text>
              <Pressable accessibilityLabel={`Next ${period}`} disabled={sharing || offset === 0} onPress={() => changeOffset(-1)} style={[periodButton, { opacity: offset === 0 ? 0.45 : 1 }]}>
                <PrototypeIcon name="forward" color={COLORS.text} size={20} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
              {(['poster', 'edition'] as const).map(option => <RecapChoice key={option} label={option === 'poster' ? 'Dark poster' : 'Cream edition'} selected={cardVariant === option} disabled={sharing} onPress={() => setCardVariant(option)} />)}
            </View>
            <View ref={cardRef} collapsable={false}>
              <RecapShareCard variant={cardVariant} periodTitle={period === 'week' ? 'Weekly recap' : 'Monthly recap'}
                periodLabel={periodLabel}
                headline={summary.activeDays === 0 ? 'Room to begin.' : `Showed up on ${summary.activeDays} ${summary.activeDays === 1 ? 'day' : 'days'}.`}
                completed={summary.completed} activeDays={summary.activeDays} restDays={summary.totalRestDays} />
            </View>
            <Button label={sharing ? 'Preparing recap…' : 'Share recap'} busy={sharing} onPress={() => void share()} />
            {notice ? <Text accessibilityRole="alert" style={{ ...TYPOGRAPHY.body, color: COLORS.muted }}>{notice}</Text> : null}
          </>
        )}
      </View>
    </Screen>
  );
}
