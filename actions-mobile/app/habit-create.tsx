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
  const [cue, setCue] = useState('');
  const [tinyVersion, setTinyVersion] = useState('');
  const [domain, setDomain] = useState('body');

  async function save() {
    const clean = name.trim();
    if (!clean) return;
    await habitsRepository.create({
      id: `habit_${Date.now()}`,
      name: clean,
      createdAt: new Date().toISOString(),
      cue: cue.trim(),
      tinyVersion: tinyVersion.trim(),
      domain: domain as never,
      status: 'active',
      frequency: { type: 'daily' },
    });
    router.back();
  }

  return (
    <Screen>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 10, textTransform: 'uppercase', marginBottom: 10 }}>New habit</Text>
      <Text style={{ color: COLORS.text, fontSize: 38, lineHeight: 42, fontFamily: 'InstrumentSerif_400Regular', marginBottom: 20 }}>Start small.</Text>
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
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Cue</Text>
      <TextInput
        value={cue}
        onChangeText={setCue}
        placeholder="After I..."
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Habit cue"
        style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginBottom: 20 }}
      />
      <Text style={{ color: COLORS.muted, marginBottom: 8 }}>Tiny version</Text>
      <TextInput
        value={tinyVersion}
        onChangeText={setTinyVersion}
        placeholder="Something that takes two minutes"
        placeholderTextColor={COLORS.muted}
        accessibilityLabel="Tiny version"
        style={{ minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.bg, color: COLORS.text, paddingHorizontal: 14, marginBottom: 20 }}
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
