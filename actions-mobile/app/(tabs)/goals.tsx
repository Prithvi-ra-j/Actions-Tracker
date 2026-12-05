import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Plus } from 'phosphor-react-native';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { goalsRepository, GoalRecord } from '../../src/db/launchRepositories';
import { Screen } from '../../src/ui/Screen';
import { EmptyState } from '../../src/ui/EmptyState';
import { Pressable } from '../../src/ui/Pressable';
import { Button } from '../../src/ui/Button';

export default function GoalsScreen() {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setGoals(await goalsRepository.getAll());
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function createGoal() {
    if (!title.trim()) return;
    await goalsRepository.create({
      id: `goal_${Date.now()}`,
      title: title.trim(),
      domain: 'discipline',
      status: 'active',
    });
    setTitle('');
    setCreating(false);
    await load();
  }

  return (
    <Screen scroll={false}>
      <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800', marginBottom: 18 }}>Goals</Text>
      {creating ? (
        <View style={{ marginBottom: 16 }}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Goal"
            placeholderTextColor={COLORS.muted}
            accessibilityLabel="Goal title"
            style={{
              minHeight: 48,
              borderRadius: 12,
              backgroundColor: COLORS.surface,
              color: COLORS.text,
              paddingHorizontal: 14,
              marginBottom: 10,
            }}
          />
          <Button label="Save goal" onPress={createGoal} disabled={!title.trim()} />
        </View>
      ) : null}
      {loading ? (
        <View style={{ height: 72, borderRadius: RADII.card, backgroundColor: COLORS.surface }} />
      ) : goals.length === 0 ? (
        <EmptyState title="Choose one outcome to work toward." action="New goal" onAction={() => setCreating(true)} />
      ) : (
        <FlashList
          data={goals}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <View style={{ minHeight: 72, borderRadius: RADII.card, backgroundColor: COLORS.surface, justifyContent: 'center', paddingHorizontal: 16, marginBottom: 10 }}>
              <Text style={{ color: COLORS.text, fontSize: 17, fontWeight: '700' }}>{item.title}</Text>
              <Text style={{ color: COLORS.muted, marginTop: 4 }}>{item.status}</Text>
            </View>
          )}
        />
      )}
      {!creating ? (
        <Pressable
          accessibilityLabel="New goal"
          onPress={() => setCreating(true)}
          style={{ position: 'absolute', right: 16, bottom: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Plus size={26} color={COLORS.onAccent} weight="bold" />
        </Pressable>
      ) : null}
    </Screen>
  );
}
