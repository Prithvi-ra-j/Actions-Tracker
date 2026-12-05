import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { GROWTH_AREAS } from '../../src/data/growthAreas';
import { occurrencesRepository } from '../../src/db/launchRepositories';
import { Screen } from '../../src/ui/Screen';

export default function StatsScreen() {
  const [completed, setCompleted] = useState(0);
  useEffect(() => {
    occurrencesRepository.getAll().then(records => {
      setCompleted(records.filter(record => record.status === 'completed').length);
    });
  }, []);

  return (
    <Screen>
      <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800', marginBottom: 18 }}>Stats</Text>
      <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 20, marginBottom: 20 }}>
        <Text style={{ color: COLORS.muted }}>Actions completed</Text>
        <Text style={{ color: COLORS.text, fontSize: 48, fontWeight: '800', marginTop: 4 }}>{completed}</Text>
      </View>
      <Text style={{ color: COLORS.muted, marginBottom: 10 }}>Growth areas</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {GROWTH_AREAS.map(area => (
          <View key={area.key} style={{ width: '47%', minHeight: 96, borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 14 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: area.dot, marginBottom: 16 }} />
            <Text style={{ color: COLORS.text, fontWeight: '700' }}>{area.label}</Text>
            <Text style={{ color: COLORS.muted, marginTop: 4 }}>Building</Text>
          </View>
        ))}
      </View>
    </Screen>
  );
}
