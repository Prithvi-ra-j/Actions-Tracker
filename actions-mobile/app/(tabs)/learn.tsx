import { useCallback, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { COLORS } from '../../src/theme/colors';
import { TYPOGRAPHY } from '../../src/theme/typography';
import { AppText as Text } from '../../src/ui/AppText';
import { AppTextInput as TextInput } from '../../src/ui/AppTextInput';
import { RADII } from '../../src/theme/radii';
import { learningsRepository, LearningRecord } from '../../src/db/launchRepositories';
import { recordLearningPractice, undoLearningPractice } from '../../src/db/learningPractice';
import { successHaptic } from '../../src/native/haptics';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { ChapterFilter } from '../../src/ui/ChapterFilter';
import { EmptyState } from '../../src/ui/EmptyState';
import { Pressable } from '../../src/ui/Pressable';
import { Button } from '../../src/ui/Button';
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Toast } from '../../src/ui/Toast';

let nextLearnToastId = 1;

export default function LearnScreen() {
  const [topics, setTopics] = useState<LearningRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState<LearningRecord | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string; topicId: string; logId: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setTopics(await learningsRepository.getAll());
    setLoading(false);
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  useFocusEffect(useCallback(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (creating || editing) {
        setCreating(false);
        setEditing(null);
        setTitle('');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [creating, editing]));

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
    await successHaptic();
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
    const result = await recordLearningPractice(topic.id);
    await successHaptic();
    setToast({ id: nextLearnToastId++, message: 'Practice logged.', topicId: topic.id, logId: result.logId });
    await load();
  }

  async function undoPractice() {
    if (!toast) return;
    const pending = toast;
    setToast(null);
    await undoLearningPractice(pending.topicId, pending.logId);
    await load();
  }

  async function deleteTopic(topic: LearningRecord) {
    await learningsRepository.delete(topic.id);
    await load();
  }

  return (
    <Screen scroll={false}>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 14 }}>Chapters.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <ChapterFilter selected="learn" />
        {!creating && !editing && topics.length > 0 ? (
          <Pressable
            accessibilityLabel="New learning topic"
            onPress={() => { setEditing(null); setTitle(''); setCreating(true); }}
            style={{
              minHeight: 44,
              paddingHorizontal: 14,
              borderRadius: 22,
              backgroundColor: COLORS.cream,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              marginBottom: 14,
            }}
          >
            <PrototypeIcon name="add" size={16} color={COLORS.ink} />
            <Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold', fontSize: 13 }}>New topic</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {creating ? (
          <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>New topic</Text>
              <Pressable accessibilityLabel="Close new topic form" onPress={() => { setCreating(false); setTitle(''); }} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface2 }}>
                <PrototypeIcon name="close" size={14} color={COLORS.muted} />
              </Pressable>
            </View>
            <TextInput
              autoFocus
              value={title}
              onChangeText={setTitle}
              placeholder="Anything new you learned today?"
              placeholderTextColor={COLORS.muted}
              accessibilityLabel="What did you learn?"
              style={{ minHeight: 48, borderRadius: 12, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border, color: COLORS.text, paddingHorizontal: 14, marginBottom: 12 }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button label="Cancel" onPress={() => { setCreating(false); setTitle(''); }} secondary /></View>
              <View style={{ flex: 1 }}><Button label="Save topic" onPress={createTopic} disabled={!title.trim()} /></View>
            </View>
          </View>
        ) : null}
        {editing ? (
          <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 14 }}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 10 }}>Edit topic</Text>
            <TextInput
              autoFocus
              value={title}
              onChangeText={setTitle}
              accessibilityLabel="Edit learning topic"
              style={{ minHeight: 48, borderRadius: 12, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border, color: COLORS.text, paddingHorizontal: 14, marginBottom: 12 }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button label="Cancel" onPress={() => { setEditing(null); setTitle(''); }} secondary /></View>
              <View style={{ flex: 1 }}><Button label="Save" onPress={saveEdit} disabled={!title.trim()} /></View>
            </View>
            <View style={{ marginTop: 10 }}>
              <HoldToConfirm label="Hold to delete topic" destructive onConfirm={() => { const target = editing; setEditing(null); setTitle(''); void deleteTopic(target); }} />
            </View>
          </View>
        ) : null}
        {loading ? (
          <View style={{ gap: 12 }}>
            <Skeleton height={120} />
            <Skeleton height={120} />
          </View>
        ) : topics.length === 0 ? (
          <EmptyState title="Anything new you learned today? It can be about anything." action="Add note" onAction={() => setCreating(true)} />
        ) : (
          <View style={{ gap: 12 }}>
            {topics.filter(item => item.id !== editing?.id).map(item => {
              const count = item.practiceCount ?? 0;
              return (
                <View key={item.id} style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16 }}>
                  <Text style={{ color: COLORS.accent, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>Learning · {item.status}</Text>
                  <Text style={{ color: COLORS.text, fontSize: 26, lineHeight: 30, fontFamily: 'InstrumentSerif_400Regular', marginTop: 12 }}>{item.title}</Text>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, marginTop: 8 }}>{count} {count === 1 ? 'practice' : 'practices'}</Text>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <View style={{ flex: 1.5 }}><Button label="Log practice" accessibilityLabel={`Log practice for ${item.title}`} onPress={() => void logPractice(item)} textStyle={{ textAlign: 'center' }} /></View>
                    <View style={{ flex: 1 }}><Button label="Edit" accessibilityLabel={`Edit ${item.title}`} onPress={() => { setEditing(item); setTitle(item.title); setCreating(false); }} secondary /></View>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>
      {toast ? (
        <Toast
          toastKey={toast.id}
          message={toast.message}
          action="Undo"
          onAction={() => void undoPractice()}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </Screen>
  );
}
