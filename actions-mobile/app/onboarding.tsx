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
  const [welcome, setWelcome] = useState(true);
  const [selected, setSelected] = useState<string[]>(['body', 'discipline', 'knowledge']);
  const [starter, setStarter] = useState(0);

  async function finish() {
    if (selected.length === 0) return;
    const chosen = STARTER_HABITS[starter] ?? STARTER_HABITS[0]!;
    const habit = {
      id: `habit_${Date.now()}`,
      name: chosen.name,
      createdAt: new Date().toISOString(),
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

  if (welcome) {
    const logo = ['01000', '01110', '10001', '10001', '11111', '10001', '10001', '10001'];
    return (
      <Screen>
        <View style={{ flex: 1, justifyContent: 'flex-end', paddingBottom: 8 }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: 5, marginBottom: 36 }}>
            {logo.map((row, rowIndex) => (
              <View key={rowIndex} style={{ flexDirection: 'row', gap: 5 }}>
                {row.split('').map((dot, dotIndex) => <View key={dotIndex} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: dot === '1' ? rowIndex === 0 ? COLORS.accent : COLORS.text : 'transparent' }} />)}
              </View>
            ))}
          </View>
          <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginBottom: 14 }}>A personal operating system</Text>
          <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 40, fontFamily: 'InstrumentSerif_400Regular' }}>Without action, nothing <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>changes.</Text></Text>
          <Text style={{ color: COLORS.muted, fontFamily: 'Geist_400Regular', fontSize: 15, lineHeight: 21, marginTop: 14, marginBottom: 18 }}>Small things, done daily. Growth comes from real actions.</Text>
          <Button label="Begin" onPress={() => setWelcome(false)} />
          <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 10, textAlign: 'center', marginTop: 14 }}>No account. Your data stays on this phone.</Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen>
      <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 42, fontFamily: 'InstrumentSerif_400Regular', marginBottom: 8 }}>Build your rhythm</Text>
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
