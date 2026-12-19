import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import { RADII } from '../../src/theme/radii';
import { learningsRepository, LearningRecord } from '../../src/db/launchRepositories';
import { recordLearningPractice } from '../../src/db/learningPractice';
import { Screen } from '../../src/ui/Screen';
import { ChapterFilter } from '../../src/ui/ChapterFilter';
import { EmptyState } from '../../src/ui/EmptyState';
import { Pressable } from '../../src/ui/Pressable';
import { Button } from '../../src/ui/Button';
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { MotionItem } from '../../src/ui/MotionItem';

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
    await recordLearningPractice(topic.id);
    await load();
  }

  async function deleteTopic(topic: LearningRecord) {
    await learningsRepository.delete(topic.id);
    await load();
  }

  return (
    <Screen scroll={false}>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 10 }}>Chapters · Learning</Text>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 14 }}>The book, <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>in pencil.</Text></Text>
      <ChapterFilter selected="learn" />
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
          renderItem={({ item, index }) => (
            <MotionItem index={index} style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 12 }}>
              <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>Learning · {item.status}</Text>
              <Text style={{ color: COLORS.text, fontSize: 26, lineHeight: 30, fontFamily: 'InstrumentSerif_400Regular', marginTop: 12 }}>{item.title}</Text>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 8 }}>{item.practiceCount ?? 0} practices</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <View style={{ flex: 1 }}><Button label="Log practice" onPress={() => void logPractice(item)} /></View>
                <View style={{ flex: 1 }}><Button label="Edit" onPress={() => { setEditing(item); setTitle(item.title); setCreating(false); }} secondary /></View>
              </View>
              <View style={{ marginTop: 8 }}>
                <HoldToConfirm label="Hold to delete topic" onConfirm={() => void deleteTopic(item)} />
              </View>
            </MotionItem>
          )}
        />
      )}
      {!creating ? (
        <Pressable
          accessibilityLabel="New learning topic"
          onPress={() => setCreating(true)}
          style={{ position: 'absolute', right: 16, bottom: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' }}
        >
          <PrototypeIcon name="add" size={26} color={COLORS.ink} />
        </Pressable>
      ) : null}
    </Screen>
  );
}
