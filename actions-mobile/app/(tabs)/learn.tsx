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
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';

export default function LearnScreen() {
  const [topics, setTopics] = useState<LearningRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState<LearningRecord | null>(null);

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
      practiceCount: 0,
    });
    setTitle('');
    setCreating(false);
    await load();
  }

  async function saveEdit() {
    if (!editing || !title.trim()) return;
    await learningsRepository.update({ ...editing, title: title.trim(), topic: title.trim() });
    setEditing(null);
    setTitle('');
    await load();
  }

  async function logPractice(topic: LearningRecord) {
    await learningsRepository.update({
      ...topic,
      practiceCount: (topic.practiceCount ?? 0) + 1,
      lastPracticedAt: new Date().toISOString(),
    });
    await load();
  }

  async function deleteTopic(topic: LearningRecord) {
    await learningsRepository.delete(topic.id);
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
      {editing ? (
        <View style={{ marginBottom: 16 }}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            accessibilityLabel="Edit learning topic"
            style={{ minHeight: 48, borderRadius: 12, backgroundColor: COLORS.surface, color: COLORS.text, paddingHorizontal: 14, marginBottom: 10 }}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button label="Save" onPress={saveEdit} disabled={!title.trim()} /></View>
            <View style={{ flex: 1 }}><Button label="Cancel" onPress={() => { setEditing(null); setTitle(''); }} secondary /></View>
          </View>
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
            <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 16, marginBottom: 10 }}>
              <Text style={{ color: COLORS.text, fontSize: 17, fontWeight: '700' }}>{item.title}</Text>
              <Text style={{ color: COLORS.muted, marginTop: 4 }}>{item.practiceCount ?? 0} practices</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <View style={{ flex: 1 }}><Button label="Log practice" onPress={() => void logPractice(item)} /></View>
                <View style={{ flex: 1 }}><Button label="Edit" onPress={() => { setEditing(item); setTitle(item.title); setCreating(false); }} secondary /></View>
              </View>
              <View style={{ marginTop: 8 }}>
                <HoldToConfirm label="Hold to delete topic" onConfirm={() => void deleteTopic(item)} />
              </View>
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
