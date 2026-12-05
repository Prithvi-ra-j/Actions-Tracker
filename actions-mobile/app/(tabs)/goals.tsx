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
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Toast } from '../../src/ui/Toast';
import { successHaptic } from '../../src/native/haptics';

export default function GoalsScreen() {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState<GoalRecord | null>(null);
  const [undo, setUndo] = useState<GoalRecord | null>(null);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneUndo, setMilestoneUndo] = useState<{ goal: GoalRecord; targetId: string; previousCompleted: boolean } | null>(null);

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
      targets: [],
    });
    setTitle('');
    setCreating(false);
    await load();
  }

  async function toggleStatus(goal: GoalRecord) {
    const nextStatus = goal.status === 'paused' ? 'active' : goal.status === 'completed' ? 'active' : 'paused';
    await goalsRepository.update({ ...goal, status: nextStatus });
    await load();
  }

  async function saveEdit() {
    if (!editing || !title.trim()) return;
    await goalsRepository.update({ ...editing, title: title.trim() });
    setEditing(null);
    setTitle('');
    await load();
  }

  async function deleteGoal(goal: GoalRecord) {
    await goalsRepository.delete(goal.id);
    setUndo(goal);
    await load();
  }

  async function undoDelete() {
    if (!undo) return;
    await goalsRepository.create(undo);
    setUndo(null);
    await load();
  }

  async function addMilestone(goal: GoalRecord) {
    if (!milestoneTitle.trim()) return;
    await goalsRepository.update({
      ...goal,
      targets: [...(goal.targets ?? []), { id: `target_${goal.id}_${(goal.targets?.length ?? 0) + 1}`, text: milestoneTitle.trim(), completed: false }],
    });
    setMilestoneTitle('');
    await load();
  }

  async function toggleMilestone(goal: GoalRecord, targetId: string) {
    const previous = goal.targets?.find(target => target.id === targetId);
    await goalsRepository.update({
      ...goal,
      targets: (goal.targets ?? []).map(target =>
        target.id === targetId ? { ...target, completed: !target.completed } : target,
      ),
    });
    if (previous && !previous.completed) await successHaptic();
    if (previous) setMilestoneUndo({ goal, targetId, previousCompleted: previous.completed });
    await load();
  }

  async function undoMilestone() {
    if (!milestoneUndo) return;
    await goalsRepository.update({
      ...milestoneUndo.goal,
      targets: (milestoneUndo.goal.targets ?? []).map(item =>
        item.id === milestoneUndo.targetId ? { ...item, completed: milestoneUndo.previousCompleted } : item,
      ),
    });
    setMilestoneUndo(null);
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
      {editing ? (
        <View style={{ marginBottom: 16 }}>
          <TextInput
            value={title}
            onChangeText={setTitle}
            accessibilityLabel="Edit goal title"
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
      ) : goals.length === 0 ? (
        <EmptyState title="Choose one outcome to work toward." action="New goal" onAction={() => setCreating(true)} />
      ) : (
        <FlashList
          data={goals}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, padding: 16, marginBottom: 10 }}>
              <Text style={{ color: COLORS.text, fontSize: 17, fontWeight: '700' }}>{item.title}</Text>
              <Text style={{ color: COLORS.muted, marginTop: 4 }}>{item.status}</Text>
              {(item.targets ?? []).map(target => (
                <Pressable
                  key={target.id}
                  accessibilityLabel={target.text}
                  accessibilityState={{ checked: target.completed }}
                  onPress={() => void toggleMilestone(item, target.id)}
                  style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', marginTop: 8 }}
                >
                  <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: target.completed ? COLORS.accent : COLORS.muted, backgroundColor: target.completed ? COLORS.accent : 'transparent', marginRight: 10 }} />
                  <Text style={{ color: target.completed ? COLORS.muted : COLORS.text, flex: 1, textDecorationLine: target.completed ? 'line-through' : 'none' }}>{target.text}</Text>
                </Pressable>
              ))}
              <TextInput
                value={milestoneTitle}
                onChangeText={setMilestoneTitle}
                placeholder="Add milestone"
                placeholderTextColor={COLORS.muted}
                accessibilityLabel={`Milestone for ${item.title}`}
                style={{ minHeight: 48, borderRadius: 12, backgroundColor: COLORS.surface2, color: COLORS.text, paddingHorizontal: 12, marginTop: 8 }}
              />
              <View style={{ marginTop: 8 }}>
                <Button label="Add milestone" onPress={() => void addMilestone(item)} disabled={!milestoneTitle.trim()} secondary />
              </View>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <View style={{ flex: 1 }}>
                  <Button label="Edit" onPress={() => { setEditing(item); setTitle(item.title); setCreating(false); }} secondary />
                </View>
                <View style={{ flex: 1 }}>
                  <Button label={item.status === 'paused' ? 'Resume' : 'Pause'} onPress={() => void toggleStatus(item)} secondary />
                </View>
              </View>
              <View style={{ marginTop: 8 }}>
                <HoldToConfirm label="Hold to delete goal" onConfirm={() => void deleteGoal(item)} />
              </View>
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
      {undo ? <Toast message="Goal deleted." action="Undo" onAction={() => void undoDelete()} /> : null}
      {milestoneUndo ? <Toast message="Milestone updated." action="Undo" onAction={() => void undoMilestone()} /> : null}
    </Screen>
  );
}
