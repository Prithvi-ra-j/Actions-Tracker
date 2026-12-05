import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { GROWTH_AREAS } from '../src/data/growthAreas';
import { STARTER_HABITS } from '../src/data/habitTemplates';
import {
  appMetaRepository,
  habitsRepository,
  settingsRepository,
  occurrencesRepository,
} from '../src/db/launchRepositories';
import { createOccurrenceRecord } from '../src/core/occurrenceEngine';
import { localDateStr } from '../src/core/dateHelpers';
import { Screen } from '../src/ui/Screen';
import { Chip } from '../src/ui/Chip';
import { Button } from '../src/ui/Button';
import { COLORS } from '../src/theme/colors';

export default function OnboardingScreen() {
  const [selected, setSelected] = useState<string[]>(['body', 'discipline', 'knowledge']);
  const [starter, setStarter] = useState(0);

  async function finish() {
    if (selected.length === 0) return;
    const chosen = STARTER_HABITS[starter] ?? STARTER_HABITS[0]!;
    const habit = {
      id: `habit_${Date.now()}`,
      name: chosen.name,
      domain: chosen.domain,
      status: 'active' as const,
      frequency: { type: 'daily' as const },
      tinyVersion: chosen.tinyVersion,
      timeSlot: chosen.timeSlot,
    };
    await habitsRepository.create(habit);
    await occurrencesRepository.create(createOccurrenceRecord({
      habitId: habit.id,
      scheduledFor: localDateStr(),
      status: 'expected',
    }) as never);
    await appMetaRepository.create({ id: 'onboarded', key: 'onboarded', value: true });
    await settingsRepository.create({ id: 'defaultReminders', key: 'defaultReminders', value: true });
    router.replace('/(tabs)/today');
  }

  return (
    <Screen>
      <Text style={{ color: COLORS.text, fontSize: 32, fontWeight: '800', marginBottom: 8 }}>Build your rhythm</Text>
      <Text style={{ color: COLORS.muted, fontSize: 16, lineHeight: 24, marginBottom: 24 }}>
        Choose areas to begin. You can change these later.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {GROWTH_AREAS.map(area => (
          <Chip
            key={area.key}
            label={area.label}
            dot={area.dot}
            selected={selected.includes(area.key)}
            onPress={() => setSelected(current =>
              current.includes(area.key) ? current.filter(item => item !== area.key) : [...current, area.key],
            )}
          />
        ))}
      </View>
      <Text style={{ color: COLORS.text, fontSize: 20, fontWeight: '700', marginTop: 32, marginBottom: 12 }}>
        Start with one habit
      </Text>
      {STARTER_HABITS.map((item, index) => (
        <View key={item.name} style={{ marginBottom: 8 }}>
          <Chip label={item.name} selected={starter === index} onPress={() => setStarter(index)} />
        </View>
      ))}
      <View style={{ marginTop: 24 }}>
        <Button label="Start today" onPress={finish} disabled={selected.length === 0} />
      </View>
    </Screen>
  );
}
