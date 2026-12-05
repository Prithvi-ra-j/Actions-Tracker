import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { GROWTH_AREAS } from '../src/data/growthAreas';
import { habitsRepository } from '../src/db/launchRepositories';
import { Screen } from '../src/ui/Screen';
import { Chip } from '../src/ui/Chip';
import { Button } from '../src/ui/Button';
import { COLORS } from '../src/theme/colors';

export default function HabitCreateScreen() {
  const [name, setName] = useState('');
  const [domain, setDomain] = useState('body');

  async function save() {
    const clean = name.trim();
    if (!clean) return;
    await habitsRepository.create({
      id: `habit_${Date.now()}`,
      name: clean,
      domain: domain as never,
      status: 'active',
      frequency: { type: 'daily' },
    });
    router.back();
  }

  return (
    <Screen>
      <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800', marginBottom: 20 }}>Add a habit</Text>
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Habit name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="What will you do?"
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Habit name"
        style={{
          minHeight: 48,
          borderRadius: 12,
          borderWidth: 1,
          borderColor: COLORS.surface2,
          backgroundColor: COLORS.surface,
          color: COLORS.text,
          paddingHorizontal: 14,
          marginBottom: 20,
        }}
      />
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Primary area</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {GROWTH_AREAS.map(area => (
          <Chip
            key={area.key}
            label={area.label}
            dot={area.dot}
            selected={domain === area.key}
            onPress={() => setDomain(area.key)}
          />
        ))}
      </View>
      <View style={{ marginTop: 28 }}>
        <Button label="Add habit" onPress={save} disabled={!name.trim()} />
      </View>
    </Screen>
  );
}
