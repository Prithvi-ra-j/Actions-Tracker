import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Text, TextInput, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { Plus } from 'phosphor-react-native';
import { COLORS } from '../../src/theme/colors';
import { RADII } from '../../src/theme/radii';
import { learningsRepository, LearningRecord } from '../../src/db/launchRepositories';
import { Screen } from '../../src/ui/Screen';
import { EmptyState } from '../../src/ui/EmptyState';
import { Pressable } from '../../src/ui/Pressable';
import { Button } from '../../src/ui/Button';

export default function LearnScreen() {
  const [topics, setTopics] = useState<LearningRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setTopics(await learningsRepository.getAll());
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function createTopic() {
    if (!title.trim()) return;
    await learningsRepository.create({
      id: `learning_${Date.now()}`,
      title: title.trim(),
      topic: title.trim(),
      status: 'active',
    });
    setTitle('');
    setCreating(false);
    await load();
  }

  return (
    <Screen scroll={false}>
      <Text style={{ color: COLORS.text, fontSize: 28, fontWeight: '800', marginBottom: 18 }}>Learn</Text>
      {creating ? (
        <View style={{ marginBottom: 16 }}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder="Topic"
            placeholderTextColor={COLORS.muted}
            accessibilityLabel="Learning topic"
            style={{ minHeight: 48, borderRadius: 12, backgroundColor: COLORS.surface, color: COLORS.text, paddingHorizontal: 14, marginBottom: 10 }}
          />
          <Button label="Save topic" onPress={createTopic} disabled={!title.trim()} />
        </View>
      ) : null}
      {loading ? (
        <View style={{ height: 72, borderRadius: RADII.card, backgroundColor: COLORS.surface }} />
      ) : topics.length === 0 ? (
        <EmptyState title="Add one topic worth understanding." action="New topic" onAction={() => setCreating(true)} />
      ) : (
        <FlashList
          data={topics}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <View style={{ minHeight: 72, borderRadius: RADII.card, backgroundColor: COLORS.surface, justifyContent: 'center', paddingHorizontal: 16, marginBottom: 10 }}>
              <Text style={{ color: COLORS.text, fontSize: 17, fontWeight: '700' }}>{item.title}</Text>
              <Text style={{ color: COLORS.muted, marginTop: 4 }}>Practice logging available soon</Text>
            </View>
          )}
        />
      )}
      {!creating ? (
        <Pressable
          accessibilityLabel="New learning topic"
          onPress={() => setCreating(true)}
          style={{ position: 'absolute', right: 16, bottom: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Plus size={26} color={COLORS.onAccent} weight="bold" />
        </Pressable>
      ) : null}
    </Screen>
  );
}
