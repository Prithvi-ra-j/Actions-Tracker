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
import { goalsRepository, GoalRecord, GoalTarget } from '../../src/db/launchRepositories';
import { localDateStr } from '../../src/core/dateHelpers';
import { Screen } from '../../src/ui/Screen';
import { ChapterFilter } from '../../src/ui/ChapterFilter';
import { EmptyState } from '../../src/ui/EmptyState';
import { Pressable } from '../../src/ui/Pressable';
import { Button } from '../../src/ui/Button';
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Toast } from '../../src/ui/Toast';
import { successHaptic } from '../../src/native/haptics';
import { MotionItem } from '../../src/ui/MotionItem';
import { MotionProgress } from '../../src/ui/MotionProgress';

function completeMilestone(goal: GoalRecord, target: GoalTarget): GoalTarget {
  return { ...target, completed: true, completionId: `milestone_${goal.id}_${target.id}_${Date.now()}_${Math.random().toString(36).slice(2)}`, completedOn: localDateStr(), completedAxis: goal.domain };
}

export default function GoalsScreen() {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [editing, setEditing] = useState<GoalRecord | null>(null);
  const [undo, setUndo] = useState<GoalRecord | null>(null);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneUndo, setMilestoneUndo] = useState<{ goalId: string; previous: GoalTarget } | null>(null);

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
    if (!previous) return;
    const updated = previous.completed
      ? { ...previous, completed: false, completionId: null, completedOn: null, completedAxis: null }
      : completeMilestone(goal, previous);
    await goalsRepository.update({
      ...goal,
      targets: (goal.targets ?? []).map(target =>
        target.id === targetId ? updated : target,
      ),
    });
    if (!previous.completed) await successHaptic();
    setMilestoneUndo({ goalId: goal.id, previous });
    await load();
  }

  async function undoMilestone() {
    if (!milestoneUndo) return;
    const goal = await goalsRepository.getById(milestoneUndo.goalId);
    if (!goal) return;
    await goalsRepository.update({
      ...goal,
      targets: (goal.targets ?? []).map(item =>
        item.id === milestoneUndo.previous.id ? milestoneUndo.previous : item,
      ),
    });
    setMilestoneUndo(null);
    await load();
  }

  return (
    <Screen scroll={false}>
      <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 10 }}>Chapters · Goals</Text>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 14 }}>The book, <Text style={{ fontFamily: 'InstrumentSerif_400Regular_Italic' }}>in pencil.</Text></Text>
      <ChapterFilter selected="goals" />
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
          renderItem={({ item, index }) => (
            <MotionItem index={index} style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 12 }}>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}><Text style={{ color: COLORS.accent }}>Goal</Text> · {item.status}</Text>
              <Text style={{ color: COLORS.text, fontSize: 26, lineHeight: 30, fontFamily: 'InstrumentSerif_400Regular', marginTop: 12 }}>{item.title}</Text>
              <MotionProgress progress={item.targets?.length ? item.targets.filter(target => target.completed).length / item.targets.length : 0} color={COLORS.text} style={{ backgroundColor: COLORS.surface2, marginTop: 14, marginBottom: 8 }} />
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, textTransform: 'uppercase' }}>{(item.targets ?? []).filter(target => target.completed).length} of {(item.targets ?? []).length} steps</Text>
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
            </MotionItem>
          )}
        />
      )}
      {!creating ? (
        <Pressable
          accessibilityLabel="New goal"
          onPress={() => setCreating(true)}
          style={{ position: 'absolute', right: 16, bottom: 20, width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.cream, alignItems: 'center', justifyContent: 'center' }}
        >
          <PrototypeIcon name="add" size={26} color={COLORS.ink} />
        </Pressable>
      ) : null}
      {undo ? <Toast message="Goal deleted." action="Undo" onAction={() => void undoDelete()} /> : null}
      {milestoneUndo ? <Toast message="Milestone updated." action="Undo" onAction={() => void undoMilestone()} /> : null}
    </Screen>
  );
}
