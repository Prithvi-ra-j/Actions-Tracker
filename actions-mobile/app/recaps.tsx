import { useCallback, useState } from 'react';
import { Share, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { PrototypeIcon } from '../src/ui/PrototypeIcon';
import { localDateStr, subtractDays } from '../src/core/dateHelpers';
import { weeklySummary } from '../src/core/weeklySummary';
import { occurrencesRepository, OccurrenceRecord } from '../src/db/launchRepositories';
import { COLORS } from '../src/theme/colors';
import { Button } from '../src/ui/Button';
import { Pressable } from '../src/ui/Pressable';
import { Screen } from '../src/ui/Screen';

export default function RecapsScreen() {
  const [occurrences, setOccurrences] = useState<OccurrenceRecord[]>([]);
  const [week, setWeek] = useState(0);
  const [card, setCard] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try { setOccurrences(await occurrencesRepository.getAll()); } catch { setError(true); } finally { setLoading(false); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const summary = weeklySummary(occurrences, subtractDays(localDateStr(), week * 7));
  const cards = [
    { label: 'Habits', value: String(summary.completed), detail: summary.completed === 1 ? 'habit completed' : 'habits completed' },
    { label: 'Active days', value: String(summary.activeDays), detail: 'days with an action' },
    { label: 'Rest', value: String(summary.restDays), detail: 'days marked for rest' },
  ];
  const current = cards[card]!;

  return (
    <Screen>
      <Pressable accessibilityLabel="Back" onPress={() => router.back()} style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', marginBottom: 12 }}><PrototypeIcon name="back" size={20} color={COLORS.text} /></Pressable>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase' }}>More · Recaps</Text>
      <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 42, fontFamily: 'InstrumentSerif_400Regular', marginTop: 10, marginBottom: 16 }}>Your week, <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>in order.</Text></Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <Pressable accessibilityLabel="Previous week" onPress={() => { setWeek(value => value + 1); setCard(0); }} style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}><PrototypeIcon name="back" color={COLORS.text} size={20} /></Pressable>
        <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10 }}>{summary.startDate} · {summary.endDate}</Text>
        <Pressable accessibilityLabel="Next week" disabled={week === 0} onPress={() => { setWeek(value => Math.max(0, value - 1)); setCard(0); }} style={{ width: 48, height: 48, opacity: week === 0 ? 0.3 : 1, alignItems: 'center', justifyContent: 'center' }}><PrototypeIcon name="forward" color={COLORS.text} size={20} /></Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 4, marginBottom: 16 }}>{cards.map((item, index) => <View key={item.label} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: index <= card ? COLORS.text : COLORS.border }} />)}</View>
      {loading ? <View style={{ height: 300, backgroundColor: COLORS.surface, borderRadius: 20 }} /> : error ? <Button label="Retry" onPress={() => void load()} /> : (
        <View style={{ minHeight: 300, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20, padding: 20, justifyContent: 'space-between' }}>
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase' }}>{current.label}</Text>
          <View><Text style={{ color: COLORS.text, fontFamily: 'InstrumentSerif_400Regular', fontSize: 96, lineHeight: 100 }}>{current.value}</Text><Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 16 }}>{current.detail}</Text></View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable accessibilityLabel="Previous recap card" disabled={card === 0} onPress={() => setCard(value => Math.max(0, value - 1))} style={{ width: 48, height: 48, opacity: card === 0 ? 0.3 : 1, justifyContent: 'center' }}><PrototypeIcon name="back" color={COLORS.text} size={20} /></Pressable>
            <Pressable accessibilityLabel="Next recap card" disabled={card === cards.length - 1} onPress={() => setCard(value => Math.min(cards.length - 1, value + 1))} style={{ width: 48, height: 48, opacity: card === cards.length - 1 ? 0.3 : 1, alignItems: 'flex-end', justifyContent: 'center' }}><PrototypeIcon name="forward" color={COLORS.text} size={20} /></Pressable>
          </View>
        </View>
      )}
      {!loading && !error ? <View style={{ marginTop: 16 }}><Button label="Share recap" onPress={() => { void Share.share({ message: `My Actions recap (${summary.startDate} to ${summary.endDate}): ${summary.completed} habit completions, ${summary.activeDays} active days, ${summary.restDays} rest days.` }).catch(() => setError(true)); }} /></View> : null}
    </Screen>
  );
}