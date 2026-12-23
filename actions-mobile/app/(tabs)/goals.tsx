import { useCallback, useState } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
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
import { GrowthAreaPicker } from '../../src/ui/GrowthAreaPicker';
import { Pressable } from '../../src/ui/Pressable';
import { Button } from '../../src/ui/Button';
import { HoldToConfirm } from '../../src/ui/HoldToConfirm';
import { Toast } from '../../src/ui/Toast';
import { successHaptic } from '../../src/native/haptics';
import { MotionProgress } from '../../src/ui/MotionProgress';
import { Skeleton } from '../../src/ui/Skeleton';

type GoalToast =
  | { id: number; kind: 'goal'; message: string; goal: GoalRecord }
  | { id: number; kind: 'milestone'; message: string; goalId: string; previous: GoalTarget };

let nextToastId = 1;
let nextTargetSeq = 1;

function completeMilestone(goal: GoalRecord, target: GoalTarget): GoalTarget {
  return { ...target, completed: true, completionId: `milestone_${goal.id}_${target.id}_${Date.now()}_${Math.random().toString(36).slice(2)}`, completedOn: localDateStr(), completedAxis: goal.domain };
}

function stepCountLabel(completed: number, total: number) {
  if (total === 0) return 'No steps yet';
  return `${completed} of ${total} ${total === 1 ? 'step' : 'steps'}`;
}

export default function GoalsScreen() {
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [domain, setDomain] = useState<string>('strategy');
  const [editing, setEditing] = useState<GoalRecord | null>(null);
  const [toast, setToast] = useState<GoalToast | null>(null);
  const [milestoneDrafts, setMilestoneDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    const loaded = await goalsRepository.getAll();
    const rank = { active: 0, paused: 1, completed: 2 } as const;
    setGoals([...loaded].sort((a, b) => (rank[a.status] ?? 9) - (rank[b.status] ?? 9)));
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

  async function createGoal() {
    if (!title.trim()) return;
    await goalsRepository.create({
      id: `goal_${Date.now()}`,
      title: title.trim(),
      domain,
      status: 'active',
      targets: [],
    });
    setTitle('');
    setDomain('strategy');
    setCreating(false);
    await successHaptic();
    await load();
  }

  async function toggleStatus(goal: GoalRecord) {
    const nextStatus = goal.status === 'paused' ? 'active' : goal.status === 'completed' ? 'active' : 'paused';
    await goalsRepository.update({ ...goal, status: nextStatus });
    await load();
  }

  async function saveEdit() {
    if (!editing || !title.trim()) return;
    await goalsRepository.update({ ...editing, title: title.trim(), domain });
    setEditing(null);
    setTitle('');
    setDomain('strategy');
    await load();
  }

  async function deleteGoal(goal: GoalRecord) {
    await goalsRepository.delete(goal.id);
    setToast({ id: Date.now(), kind: 'goal', message: 'Goal deleted.', goal });
    await load();
  }

  async function handleToastUndo() {
    if (!toast) return;
    if (toast.kind === 'goal') {
      await goalsRepository.create(toast.goal);
    } else {
      const goal = await goalsRepository.getById(toast.goalId);
      if (goal) {
        await goalsRepository.update({
          ...goal,
          targets: (goal.targets ?? []).map(item =>
            item.id === toast.previous.id ? toast.previous : item,
          ),
        });
      }
    }
    setToast(null);
    await load();
  }

  async function addMilestone(goal: GoalRecord) {
    const draft = (milestoneDrafts[goal.id] ?? '').trim();
    if (!draft) return;
    await goalsRepository.update({
      ...goal,
      targets: [...(goal.targets ?? []), { id: `target_${goal.id}_${(goal.targets?.length ?? 0) + 1}_${nextTargetSeq++}`, text: draft, completed: false }],
    });
    setMilestoneDrafts(current => ({ ...current, [goal.id]: '' }));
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
    setToast({
      id: nextToastId++,
      kind: 'milestone',
      message: previous.completed ? 'Milestone reopened.' : 'Milestone completed.',
      goalId: goal.id,
      previous,
    });
    await load();
  }

  return (
    <Screen scroll={false}>
      <Text style={{ ...TYPOGRAPHY.display, color: COLORS.text, marginBottom: 14 }}>Chapters.</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <ChapterFilter selected="goals" />
        {!creating && !editing && goals.length > 0 ? (
          <Pressable
            accessibilityLabel="New goal"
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
            <Text style={{ color: COLORS.ink, fontFamily: 'Geist_600SemiBold', fontSize: 13 }}>New goal</Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 100 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {creating ? (
          <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>New goal</Text>
              <Pressable accessibilityLabel="Close new goal form" onPress={() => { setCreating(false); setTitle(''); }} style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.surface2 }}>
                <PrototypeIcon name="close" size={14} color={COLORS.muted} />
              </Pressable>
            </View>
            <TextInput
              autoFocus
              value={title}
              onChangeText={setTitle}
              placeholder="What outcome are you working toward?"
              placeholderTextColor={COLORS.muted}
              accessibilityLabel="Goal title"
              style={{
                minHeight: 48,
                borderRadius: 12,
                backgroundColor: COLORS.bg,
                borderWidth: 1,
                borderColor: COLORS.border,
                color: COLORS.text,
                paddingHorizontal: 14,
                marginBottom: 12,
              }}
            />
            <GrowthAreaPicker label="Growth area" selected={domain} onSelect={setDomain} style={{ marginBottom: 12 }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button label="Cancel" onPress={() => { setCreating(false); setTitle(''); }} secondary /></View>
              <View style={{ flex: 1 }}><Button label="Save goal" onPress={createGoal} disabled={!title.trim()} /></View>
            </View>
          </View>
        ) : null}
        {editing ? (
          <View style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16, marginBottom: 14 }}>
            <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase', marginBottom: 10 }}>Edit goal</Text>
            <TextInput
              autoFocus
              value={title}
              onChangeText={setTitle}
              accessibilityLabel="Edit goal title"
              style={{ minHeight: 48, borderRadius: 12, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border, color: COLORS.text, paddingHorizontal: 14, marginBottom: 12 }}
            />
            <GrowthAreaPicker label="Growth area" selected={domain} onSelect={setDomain} style={{ marginBottom: 12 }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button label="Cancel" onPress={() => { setEditing(null); setTitle(''); }} secondary /></View>
              <View style={{ flex: 1 }}><Button label="Save" onPress={saveEdit} disabled={!title.trim()} /></View>
            </View>
            <View style={{ marginTop: 10 }}>
              <HoldToConfirm label="Hold to delete goal" destructive onConfirm={() => { const target = editing; setEditing(null); setTitle(''); void deleteGoal(target); }} />
            </View>
          </View>
        ) : null}
        {loading ? (
          <View style={{ gap: 12 }}>
            <Skeleton height={132} />
            <Skeleton height={132} />
          </View>
        ) : goals.length === 0 ? (
          <EmptyState title="Choose one outcome to work toward." action="New goal" onAction={() => setCreating(true)} />
        ) : (
          <View style={{ gap: 12 }}>
            {goals.map(item => {
              const targets = item.targets ?? [];
              const completedSteps = targets.filter(target => target.completed).length;
              const draft = milestoneDrafts[item.id] ?? '';
              return (
                <View key={item.id} style={{ borderRadius: RADII.card, backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, padding: 16 }}>
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_500Medium', fontSize: 12, textTransform: 'uppercase' }}>
                    <Text style={{ color: COLORS.accent }}>Goal</Text> · {item.status}
                  </Text>
                  <Text style={{ color: COLORS.text, fontSize: 26, lineHeight: 30, fontFamily: 'InstrumentSerif_400Regular', marginTop: 12 }}>{item.title}</Text>
                  <MotionProgress progress={targets.length ? completedSteps / targets.length : 0} color={COLORS.text} style={{ backgroundColor: COLORS.surface2, marginTop: 14, marginBottom: 8 }} />
                  <Text style={{ color: COLORS.muted, fontFamily: 'GeistMono_400Regular', fontSize: 12, textTransform: 'uppercase' }}>
                    {stepCountLabel(completedSteps, targets.length)}
                  </Text>
                  {targets.map(target => (
                    <Pressable
                      key={target.id}
                      accessibilityLabel={target.completed ? `Mark ${target.text} incomplete` : `Complete ${target.text}`}
                      accessibilityState={{ checked: target.completed }}
                      onPress={() => void toggleMilestone(item, target.id)}
                      style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', marginTop: 6 }}
                    >
                      <View
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 6,
                          borderWidth: 2,
                          borderColor: target.completed ? COLORS.accent : COLORS.muted,
                          backgroundColor: target.completed ? COLORS.accent : 'transparent',
                          marginRight: 10,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {target.completed ? <PrototypeIcon name="check" size={14} color={COLORS.onAccent} /> : null}
                      </View>
                      <Text style={{ color: target.completed ? COLORS.muted : COLORS.text, flex: 1, textDecorationLine: target.completed ? 'line-through' : 'none' }}>{target.text}</Text>
                    </Pressable>
                  ))}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                    <TextInput
                      value={draft}
                      onChangeText={text => setMilestoneDrafts(current => ({ ...current, [item.id]: text }))}
                      placeholder="Step title…"
                      placeholderTextColor={COLORS.muted}
                      accessibilityLabel={`Step for ${item.title}`}
                      style={{ flex: 1, minHeight: 46, borderRadius: 12, backgroundColor: COLORS.surface2, color: COLORS.text, paddingHorizontal: 12 }}
                    />
                    <Button label="Add step" onPress={() => void addMilestone(item)} disabled={!draft.trim()} secondary style={{ minHeight: 46, paddingHorizontal: 14 }} />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Button label="Edit" onPress={() => { setEditing(item); setTitle(item.title); setDomain(item.domain === 'discipline' ? 'strategy' : item.domain); setCreating(false); }} secondary style={{ minHeight: 44 }} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button label={item.status === 'paused' ? 'Resume' : 'Pause'} onPress={() => void toggleStatus(item)} secondary style={{ minHeight: 44 }} />
                    </View>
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
          onAction={() => void handleToastUndo()}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </Screen>
  );
}
