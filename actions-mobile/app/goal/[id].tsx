import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { localDateStr } from '../../src/core/dateHelpers';
import { notifyActivityChanged } from '../../src/core/dataEvents';
import { dimensionIdsFor } from '../../src/core/dimensions';
import { summarizeOutcome } from '../../src/core/planReview';
import { loadPlanReview } from '../../src/db/planReview';
import {
  createGoalAction, linkedActions, linkedTargets, loadDimensions,
  newPlanningId, observationsRepository, recentGoalWorkouts, setGoalAction, setGoalWorkout,
} from '../../src/db/goalPlanning';
import type { Dimension, GoalObservation } from '../../src/db/goalPlanning';
import {
  goalsRepository, habitsRepository,
} from '../../src/db/launchRepositories';
import type { GoalRecord, HabitRecord } from '../../src/db/launchRepositories';
import { AppText as Text } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { DimensionPicker } from '../../src/ui/DimensionPicker';
import { Pressable } from '../../src/ui/Pressable';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { PlanningField, planningStyles as styles } from '../../src/ui/PlanningForm';

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const draftId = useRef<string | null>(null);
  const actionId = useRef<string | null>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [goal, setGoal] = useState<GoalRecord | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [editing, setEditing] = useState(isNew);
  const [details, setDetails] = useState(false);
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [outcome, setOutcome] = useState('');
  const [unit, setUnit] = useState('');
  const [baseline, setBaseline] = useState('');
  const [targetValue, setTargetValue] = useState('');
  const [dimensions, setDimensions] = useState<Dimension[]>([]);
  const [labels, setLabels] = useState<string[]>([]);
  const [actions, setActions] = useState<HabitRecord[]>([]);
  const [links, setLinks] = useState(new Set<string>());
  const [workouts, setWorkouts] = useState<Awaited<ReturnType<typeof recentGoalWorkouts>>>([]);
  const [workoutLinks, setWorkoutLinks] = useState(new Set<string>());
  const [showWorkouts, setShowWorkouts] = useState(false);
  const [observations, setObservations] = useState<GoalObservation[]>([]);
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof loadPlanReview>> | null>(null);
  const [linking, setLinking] = useState(false);
  const [actionSearch, setActionSearch] = useState('');
  const [actionName, setActionName] = useState('');
  const [repeat, setRepeat] = useState(false);
  const [observation, setObservation] = useState('');
  const [observedValue, setObservedValue] = useState('');
  const [milestone, setMilestone] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [allGoals, availableActions] = await Promise.all([goalsRepository.getAll(), habitsRepository.getAll()]);
      setDimensions(await loadDimensions([...allGoals, ...availableActions]));
      setActions(availableActions);
      if (isNew) {
        setLoaded(true);
        return;
      }
      const current = allGoals.find(item => item.id === id) ?? null;
      setGoal(current);
      if (current) {
        const [linked, review, allObservations, availableWorkouts, linkedWorkouts] = await Promise.all([
          linkedActions(id), loadPlanReview(current), observationsRepository.getAll(),
          recentGoalWorkouts(id), linkedTargets(id, 'goal_workout'),
        ]);
        setSnapshot(review);
        setLinks(linked);
        setWorkouts(availableWorkouts);
        setWorkoutLinks(linkedWorkouts);
        setObservations(allObservations.filter(item => item.goalId === id)
          .sort((a, b) => b.localDate.localeCompare(a.localDate) || b.recordedAt.localeCompare(a.recordedAt)));
      }
      setLoaded(true);
    } catch {
      setError('Could not load this goal. Try again.');
    }
  }, [id, isNew]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function perform(write: () => Promise<void>) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      await write();
      notifyActivityChanged();
    } catch {
      setError('Could not save your change. Try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  function startEditing(current: GoalRecord) {
    setTitle(current.title);
    setWhy(current.why ?? '');
    setOutcome(current.desiredOutcome ?? '');
    setUnit(current.outcomeMetric?.unit ?? '');
    setBaseline(current.outcomeMetric?.baseline?.toString() ?? '');
    setTargetValue(current.outcomeMetric?.target?.toString() ?? '');
    setLabels(dimensionIdsFor(current));
    setDetails(true);
    setEditing(true);
  }

  function save() {
    if (!title.trim()) return;
    const baselineNumber = baseline.trim() ? Number(baseline) : undefined;
    const targetNumber = targetValue.trim() ? Number(targetValue) : undefined;
    if ([baselineNumber, targetNumber].some(value => value !== undefined && !Number.isFinite(value))) {
      setError('Enter a valid number for the baseline and target.');
      return;
    }
    void perform(async () => {
      const goalId = goal?.id ?? (draftId.current ??= newPlanningId('goal'));
      const updated: GoalRecord = {
        id: goalId, domain: '', status: 'active', ...goal,
        title: title.trim(), why: why.trim(), desiredOutcome: outcome.trim(), dimensionIds: labels,
        outcomeMetric: unit.trim() ? { unit: unit.trim(), baseline: baselineNumber, target: targetNumber } : undefined,
      };
      await goalsRepository.update(updated);
      setEditing(false);
      if (isNew) {
        router.replace({ pathname: '/goal/[id]', params: { id: goalId } });
      } else {
        setGoal(updated);
      }
    });
  }

  if (!loaded && !error) return <Screen><Skeleton height={160} /></Screen>;
  const metric = goal?.outcomeMetric;
  const { value: latestValue, change: outcomeChange } = summarizeOutcome(metric, observations);
  const actionQuery = actionSearch.trim().toLocaleLowerCase();
  const matchingActions = actions.filter(action => (action.status !== 'archived' || links.has(action.id)) &&
    action.name.toLocaleLowerCase().includes(actionQuery));

  return (
    <Screen>
      <View style={styles.stack}>
        <Button label="Back" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/goals')} />
        {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
        {!loaded ? <Button label="Retry" onPress={() => { setError(null); void load(); }} /> :
          editing ? (
            <View style={styles.stack}>
              <Text accessibilityRole="header" style={styles.display}>{isNew ? 'New goal.' : 'Edit goal.'}</Text>
              <PlanningField label="Goal title" value={title} onChangeText={setTitle} maxLength={120} />
              {!details ? <Button label="Add optional details" secondary onPress={() => setDetails(true)} /> : (
                <View style={styles.stack}>
                  <PlanningField label="Why it matters (optional)" value={why} onChangeText={setWhy} maxLength={500} multiline />
                  <PlanningField label="Desired outcome (optional)" value={outcome} onChangeText={setOutcome} maxLength={500} multiline />
                  <PlanningField label="Measurement unit (optional)" value={unit} onChangeText={setUnit} maxLength={32} />
                  {unit.trim() ? <>
                    <PlanningField label="Baseline (optional)" value={baseline} onChangeText={setBaseline} keyboardType="numbers-and-punctuation" maxLength={20} />
                    <PlanningField label="Target value (optional)" value={targetValue} onChangeText={setTargetValue} keyboardType="numbers-and-punctuation" maxLength={20} />
                  </> : null}
                  <DimensionPicker items={dimensions} selectedIds={labels} onToggle={value => {
                    setLabels(current => current.includes(value) ? current.filter(id => id !== value) : [...current, value]);
                  }} />
                </View>
              )}
              <Button label={busy ? 'Saving…' : 'Save goal'} disabled={!title.trim() || busy} onPress={save} />
              {!isNew ? <Button label="Cancel edits" secondary onPress={() => setEditing(false)} /> : null}
            </View>
          ) : goal ? (
            <View style={styles.stack}>
              <Text accessibilityRole="header" style={styles.display}>{goal.title}</Text>
              <Text style={styles.label}>{goal.status}</Text>
              {goal.why ? <Text style={styles.text}>{goal.why}</Text> : null}
              <Button label="Edit goal" secondary onPress={() => startEditing(goal)} />
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>Desired outcome</Text>
                <Text style={styles.muted}>{goal.desiredOutcome || 'Add an outcome if you want to track a change.'}</Text>
                {metric ? <View style={styles.stack}>
                    {metric.baseline !== undefined ? <Text style={styles.muted}>Baseline · {metric.baseline} {metric.unit}</Text> : null}
                    {metric.target !== undefined ? <Text style={styles.muted}>Target · {metric.target} {metric.unit}</Text> : null}
                    {latestValue !== undefined ? <Text style={styles.text}>Latest · {latestValue} {metric.unit}</Text> : null}
                    {outcomeChange !== null ? <Text style={styles.muted}>Change from baseline · {outcomeChange.toLocaleString()} {metric.unit}</Text> : null}
                  </View> : null}
                <Text accessibilityRole="header" style={styles.heading}>Observations</Text>
                {observations.length ? observations.map(item => (
                  <View key={item.id}>
                    <Text style={styles.label}>{item.localDate} · Self-reported</Text>
                    {item.value !== undefined ? <Text style={styles.text}>{item.value} {item.unit}</Text> : null}
                    {item.text ? <Text style={styles.text}>{item.text}</Text> : null}
                  </View>
                )) : <Text style={styles.muted}>No outcome observations yet.</Text>}
                <PlanningField label="What changed?" value={observation} onChangeText={setObservation} maxLength={500} multiline />
                {goal.outcomeMetric ? <PlanningField label={'Observed value in ' + goal.outcomeMetric.unit} value={observedValue} onChangeText={setObservedValue} maxLength={20} keyboardType="numbers-and-punctuation" /> : null}
                <Button label="Record observation" secondary disabled={busy || (!observation.trim() && !(goal.outcomeMetric && observedValue.trim()))} onPress={() => {
                  const value = goal.outcomeMetric && observedValue.trim() ? Number(observedValue) : undefined;
                  if (value !== undefined && !Number.isFinite(value)) {
                    setError('Enter a valid number for the observation.');
                    return;
                  }
                  void perform(async () => {
                    const record = {
                      id: newPlanningId('observation'), goalId: goal.id,
                      localDate: localDateStr(), recordedAt: new Date().toISOString(), text: observation.trim(),
                      ...(value !== undefined ? { unit: goal.outcomeMetric?.unit, value } : {}),
                    };
                    await observationsRepository.create(record);
                    setObservation('');
                    setObservedValue('');
                    setObservations(current => [record, ...current]);
                  });
                }} />
              </View>
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>Linked actions</Text>
                <Text style={styles.muted}>{snapshot?.planned
                  ? snapshot.completed + ' of ' + snapshot.planned + ' recorded complete · ' + snapshot.unrecorded + ' unrecorded · Last 7 days'
                  : 'No planned opportunities recorded in the last 7 days.'}</Text>
                {actions.filter(action => links.has(action.id)).map(action => (
                  <Button key={action.id} label={action.name} secondary onPress={() => router.push({ pathname: '/habit/[id]', params: { id: action.id } })} />
                ))}
                <Button label={linking ? 'Done choosing actions' : 'Add or link actions'} secondary onPress={() => {
                  if (linking) setActionSearch('');
                  setLinking(current => !current);
                }} />
                {linking ? (
                  <View style={styles.stack}>
                    <PlanningField label="Search existing actions" value={actionSearch} onChangeText={setActionSearch} returnKeyType="search" />
                    {!matchingActions.length ? (
                      <>
                        <Text accessibilityLiveRegion="polite" style={styles.muted}>
                          {actionQuery ? 'No actions match your search.' : 'No existing actions to link.'}
                        </Text>
                        {actionQuery ? <Button label="Clear search" secondary onPress={() => setActionSearch('')} /> : null}
                      </>
                    ) : null}
                    {matchingActions.map(action => (
                      <Button
                        key={action.id}
                        label={(links.has(action.id) ? 'Unlink ' : 'Link ') + action.name}
                        secondary disabled={busy}
                        onPress={() => void perform(async () => {
                          await setGoalAction(goal.id, action.id, !links.has(action.id));
                          await load();
                        })}
                      />
                    ))}
                    <PlanningField label="New action name" value={actionName} onChangeText={setActionName} maxLength={120} />
                    <Button label={repeat ? 'Schedule · Daily' : 'Schedule · Today only'} secondary onPress={() => setRepeat(current => !current)} />
                    <Button label="Create linked action" disabled={!actionName.trim() || busy} onPress={() => void perform(async () => {
                      await createGoalAction(goal.id, actionId.current ??= newPlanningId('action'), actionName, !repeat);
                      actionId.current = null;
                      setActionName('');
                      await load();
                    })} />
                  </View>
                ) : null}
              </View>
              {workouts.length ? <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>Vitality records</Text>
                {workouts.filter(({ record }) => workoutLinks.has(record.id)).map(({ record, source }) => (
                  <View key={record.id}>
                    <Text style={styles.text}>{String(record.title ?? 'Workout')}</Text>
                    <Text style={styles.muted}>{String(record.date ?? '')} · {source}</Text>
                  </View>
                ))}
                <Button label={showWorkouts ? 'Done choosing records' : 'Link a recorded workout'} secondary onPress={() => setShowWorkouts(current => !current)} />
                {showWorkouts ? workouts.map(({ record: item }) => {
                  const linked = workoutLinks.has(item.id);
                  return <Button key={item.id} label={(linked ? 'Unlink ' : 'Link ') + String(item.title ?? 'Workout') + ' · ' + String(item.date ?? '')}
                    secondary disabled={busy} onPress={() => void perform(async () => {
                      await setGoalWorkout(goal.id, item.id, !linked);
                      setWorkoutLinks(await linkedTargets(goal.id, 'goal_workout'));
                    })} />;
                }) : null}
              </View> : null}
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>Milestones</Text>
                {(goal.targets ?? []).map(target => (
                  <Pressable
                    key={target.id} accessibilityRole="checkbox" accessibilityLabel={target.text}
                    accessibilityState={{ checked: target.completed, disabled: busy }} disabled={busy}
                    style={styles.row} onPress={() => void perform(async () => {
                      const nextTarget = {
                        ...target, completed: !target.completed,
                        completionId: target.completed ? null : newPlanningId('milestone'),
                        completedOn: target.completed ? null : localDateStr(),
                        completedAxis: target.completed ? null : goal.domain,
                      };
                      const updated = { ...goal, targets: goal.targets?.map(item => item.id === target.id ? nextTarget : item) };
                      await goalsRepository.update(updated);
                      setGoal(updated);
                    })}
                  ><Text style={styles.text}>{target.completed ? 'Complete · ' : ''}{target.text}</Text></Pressable>
                ))}
                <PlanningField label="New milestone" value={milestone} onChangeText={setMilestone} maxLength={120} />
                <Button label="Add milestone" secondary disabled={busy || !milestone.trim()} onPress={() => void perform(async () => {
                  const updated = {
                    ...goal,
                    targets: [...(goal.targets ?? []), { id: newPlanningId('target'), text: milestone.trim(), completed: false }],
                  };
                  await goalsRepository.update(updated);
                  setGoal(updated);
                  setMilestone('');
                })} />
              </View>
              {goal.status !== 'archived' ? <Button label={goal.status === 'active' ? 'Pause goal' : 'Resume goal'} secondary disabled={busy} onPress={() => void perform(async () => {
                const updated: GoalRecord = { ...goal, status: goal.status === 'active' ? 'paused' : 'active' };
                await goalsRepository.update(updated);
                setGoal(updated);
              })} /> : null}
              <Button label={goal.status === 'archived' ? 'Restore goal' : 'Archive goal'} secondary disabled={busy} onPress={() => void perform(async () => {
                const updated: GoalRecord = goal.status === 'archived'
                  ? { ...goal, status: goal.statusBeforeArchive ?? 'active', statusBeforeArchive: undefined }
                  : { ...goal, status: 'archived', statusBeforeArchive: goal.status };
                await goalsRepository.update(updated);
                setGoal(updated);
              })} />
            </View>
          ) : <Text style={styles.muted}>This goal is no longer available.</Text>}
      </View>
    </Screen>
  );
}
