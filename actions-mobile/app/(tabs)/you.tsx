import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { GROWTH_AREAS } from '../../src/data/growthAreas';
import { GrowthOverview, loadGrowthOverview } from '../../src/db/growthOverview';
import { occurrencesRepository } from '../../src/db/launchRepositories';
import { COLORS } from '../../src/theme/colors';
import { Button } from '../../src/ui/Button';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { Screen } from '../../src/ui/Screen';

const label = { color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase' as const };

export default function YouScreen() {
  const [overview, setOverview] = useState<GrowthOverview | null>(null);
  const [actions, setActions] = useState(0);
  const [error, setError] = useState(false);

  const load = useCallback(async () => {
    setError(false);
    try {
      const [nextOverview, occurrences] = await Promise.all([loadGrowthOverview(), occurrencesRepository.getAll()]);
      setOverview(nextOverview);
      setActions(occurrences.filter(item => item.status === 'completed').length);
    } catch { setError(true); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const calibrated = overview ? GROWTH_AREAS.filter(area => typeof overview.scores[area.key] === 'number').length : 0;

  return (
    <Screen>
      <Text style={label}>More · You</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, marginVertical: 12, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20 }}>
        <View style={{ width: 64, height: 64, borderRadius: 18, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: COLORS.ink, fontSize: 26, fontFamily: 'InstrumentSerif_400Regular' }}>You</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontSize: 30, lineHeight: 34, fontFamily: 'InstrumentSerif_400Regular' }}>You</Text>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 13, marginTop: 4 }}><Text style={{ fontFamily: 'Geist_700Bold' }}>{actions.toLocaleString('en-US')}</Text> actions · lifetime</Text>
        </View>
      </View>
      <Text style={{ ...label, marginTop: 18, marginBottom: 10 }}>Calibration</Text>
      {error ? <Button label="Retry" onPress={() => void load()} /> : (
        <View style={{ padding: 16, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 20 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular' }}>{calibrated} of {GROWTH_AREAS.length} attributes calibrated</Text>
          <View style={{ height: 3, backgroundColor: COLORS.border, borderRadius: 2, overflow: 'hidden', marginTop: 12 }}>
            <View style={{ height: 3, width: `${calibrated / GROWTH_AREAS.length * 100}%`, backgroundColor: COLORS.text }} />
          </View>
          <Text style={{ ...label, marginTop: 10 }}>Five active days, then four active weeks</Text>
        </View>
      )}
      <Text style={{ ...label, marginTop: 18, marginBottom: 10 }}>Data</Text>
      <Pressable accessibilityLabel="Back up now" onPress={() => router.push('/settings')} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 18 }}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: COLORS.text, fontFamily: 'Geist_400Regular', fontSize: 16 }}>Back up now</Text>
          <Text style={{ ...label, marginTop: 3 }}>Export your data</Text>
        </View>
        <PrototypeIcon name="forward" size={18} color={COLORS.muted} />
      </Pressable>
    </Screen>
  );
}
