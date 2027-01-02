import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { localDateStr } from '../../src/core/dateHelpers';
import { notifyActivityChanged } from '../../src/core/dataEvents';
import { dimensionIdsFor } from '../../src/core/dimensions';
import { summarizeOutcome } from '../../src/core/planReview';
import { loadPlanReview } from '../../src/db/planReview';
import {
  activeObservations, createGoalAction, linkedActions, linkedTargets, loadDimensions,
  newPlanningId, observationSourceLabel, observationsRepository, recentGoalWorkouts, setGoalAction, setGoalWorkout,
} from '../../src/db/goalPlanning';
import type { Dimension, GoalObservation } from '../../src/db/goalPlanning';
import {
  goalsRepository, habitsRepository,
} from '../../src/db/launchRepositories';
import type { GoalRecord, HabitRecord } from '../../src/db/launchRepositories';
import { AppText as Text } from '../../src/ui/AppText';
import { Button } from '../../src/ui/Button';
import { DimensionPicker } from '../../src/ui/DimensionPicker';
import { CheckboxMark } from '../../src/ui/CheckboxMark';
import { GoalLinkRow } from '../../src/ui/GoalLinkRow';
import { ItemActionMenu } from '../../src/ui/ItemActionMenu';
import { Pressable } from '../../src/ui/Pressable';
import { PrototypeIcon } from '../../src/ui/PrototypeIcon';
import { COLORS } from '../../src/theme/colors';
import { SPACE } from '../../src/theme/spacing';
import { friendlyDate } from '../../src/core/habitPresentation';
import { Screen } from '../../src/ui/Screen';
import { Skeleton } from '../../src/ui/Skeleton';
import { PlanningField, PlanningItemOptions, planningStyles as styles } from '../../src/ui/PlanningForm';

export default function GoalDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const draftId = useRef<string | null>(null);
  const actionId = useRef<string | null>(null);
  const saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const [goal, setGoal] = useState<GoalRecord | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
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
  const [expandedWorkout, setExpandedWorkout] = useState<string | null>(null);
  const [observations, setObservations] = useState<GoalObservation[]>([]);
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof loadPlanReview>> | null>(null);
  const [linking, setLinking] = useState(false);
  const [actionSearch, setActionSearch] = useState('');
  const [actionName, setActionName] = useState('');
  const [repeat, setRepeat] = useState(false);
  const [observation, setObservation] = useState('');
  const [observedValue, setObservedValue] = useState('');
  const [editingObservation, setEditingObservation] = useState<GoalObservation | null>(null);
  const [observationMenu, setObservationMenu] = useState<GoalObservation | null>(null);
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
  const visibleObservations = activeObservations(observations);
  const { value: latestValue, change: outcomeChange } = summarizeOutcome(metric, visibleObservations);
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
              <Text accessibilityRole="header" style={styles.display}>{isNew ? 'New goal' : 'Edit goal'}</Text>
              <PlanningField label="Goal title" value={title} onChangeText={setTitle} maxLength={120} />
              {!details ? <Button label="Add optional details" secondary onPress={() => setDetails(true)} /> : (
                <View style={styles.stack}>
                  <PlanningField label="Why it matters (optional)" value={why} onChangeText={setWhy} maxLength={500} multiline />
                  <PlanningField label="Desired outcome (optional)" value={outcome} onChangeText={setOutcome} maxLength={500} multiline />
                  <PlanningField label="Measurement unit (optional)" value={unit} onChangeText={value => {
                    const savedUnit = goal?.outcomeMetric?.unit.trim().toLocaleLowerCase();
                    if (savedUnit && unit.trim().toLocaleLowerCase() === savedUnit && value.trim().toLocaleLowerCase() !== savedUnit) {
                      setBaseline('');
                      setTargetValue('');
                    }
                    setUnit(value);
                  }} maxLength={32} />
                  {unit.trim() ? <>
                    <PlanningField label={`Baseline in ${unit.trim()} (optional)`} value={baseline} onChangeText={setBaseline} keyboardType="numbers-and-punctuation" maxLength={20} />
                    <PlanningField label={`Target in ${unit.trim()} (optional)`} value={targetValue} onChangeText={setTargetValue} keyboardType="numbers-and-punctuation" maxLength={20} />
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
              <View style={styles.itemHeader}>
                <Text variant="title" accessibilityRole="header" style={styles.itemText}>{goal.title}</Text>
                <PlanningItemOptions name={goal.title} expanded={optionsOpen} disabled={busy} onPress={() => setOptionsOpen(open => !open)} />
              </View>
              {goal.status !== 'active' ? <Text style={styles.label}>{goal.status}</Text> : null}
              {goal.why ? <Text style={styles.text}>{goal.why}</Text> : null}
              <ItemActionMenu
                open={optionsOpen}
                title={goal.title}
                subtitle={`${goal.status.charAt(0).toUpperCase()}${goal.status.slice(1)} goal`}
                onClose={() => setOptionsOpen(false)}
                actions={[
                  {
                    label: 'Edit',
                    description: 'Update title, why, or target',
                    icon: 'note',
                    onPress: () => startEditing(goal),
                  },
                  ...(goal.status !== 'archived' ? [{
                    label: goal.status === 'active' ? 'Pause' : 'Resume',
                    description: goal.status === 'active' ? 'Set aside without losing progress' : 'Bring this goal back into focus',
                    icon: goal.status === 'active' ? 'pause' as const : 'play' as const,
                    onPress: () => {
                      void perform(async () => {
                        const updated: GoalRecord = { ...goal, status: goal.status === 'active' ? 'paused' : 'active' };
                        await goalsRepository.update(updated);
                        setGoal(updated);
                      });
                    },
                  }] : []),
                  {
                    label: goal.status === 'archived' ? 'Restore' : 'Archive',
                    description: goal.status === 'archived' ? 'Return to your active goals list' : 'Hide from active list and keep history',
                    icon: goal.status === 'archived' ? 'restore' : 'archive',
                    onPress: () => {
                      void perform(async () => {
                        const updated: GoalRecord = goal.status === 'archived'
                          ? { ...goal, status: goal.statusBeforeArchive ?? 'active', statusBeforeArchive: undefined }
                          : { ...goal, status: 'archived', statusBeforeArchive: goal.status };
                        await goalsRepository.update(updated);
                        setGoal(updated);
                      });
                    },
                  },
                ]}
              />
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>Desired outcome</Text>
                <Text style={styles.muted}>{goal.desiredOutcome || 'Add a target outcome to track progress over time.'}</Text>
                {metric ? <View style={styles.stack}>
                    {metric.baseline !== undefined ? <Text style={styles.muted}>Baseline · {metric.baseline} {metric.unit}</Text> : null}
                    {metric.target !== undefined ? <Text style={styles.muted}>Target · {metric.target} {metric.unit}</Text> : null}
                    {latestValue !== undefined ? <Text style={styles.text}>Latest · {latestValue} {metric.unit}</Text> : null}
                    {outcomeChange !== null ? <Text style={styles.muted}>Change from baseline · {outcomeChange.toLocaleString()} {metric.unit}</Text> : null}
                  </View> : null}
                <Text accessibilityRole="header" style={styles.heading}>Observations</Text>
                {visibleObservations.length ? visibleObservations.map(item => (
                  <View key={item.id} style={styles.itemHeader}>
                    <View style={styles.itemText}>
                      <Text style={styles.label}>{item.localDate} · {observationSourceLabel(item)}</Text>
                      {item.value !== undefined ? <Text style={styles.text}>{item.value} {item.unit}</Text> : null}
                      {item.text ? <Text style={styles.text}>{item.text}</Text> : null}
                    </View>
                    <PlanningItemOptions
                      name={`observation from ${item.localDate}`}
                      expanded={observationMenu?.id === item.id}
                      disabled={busy}
                      onPress={() => setObservationMenu(item)}
                    />
                  </View>
                )) : <Text style={styles.muted}>No observations logged yet.</Text>}
                <ItemActionMenu
                  open={observationMenu !== null}
                  title={observationMenu ? `${observationMenu.localDate} observation` : 'Observation'}
                  subtitle={observationMenu ? observationSourceLabel(observationMenu) : undefined}
                  onClose={() => setObservationMenu(null)}
                  actions={observationMenu ? [
                    {
                      label: 'Edit observation',
                      description: 'Save a corrected entry and keep history',
                      icon: 'note',
                      onPress: () => {
                        setEditingObservation(observationMenu);
                        setObservation(observationMenu.text);
                        setObservedValue(observationMenu.value !== undefined ? String(observationMenu.value) : '');
                      },
                    },
                    {
                      label: 'Remove observation',
                      description: 'Hide from history and progress summary',
                      icon: 'trash',
                      onPress: () => {
                        const target = observationMenu;
                        void perform(async () => {
                          const updated: GoalObservation = { ...target, retracted: true, editedAt: new Date().toISOString() };
                          await observationsRepository.update(updated);
                          setObservations(current => current.map(entry => (entry.id === target.id ? updated : entry)));
                          if (editingObservation?.id === target.id) {
                            setEditingObservation(null);
                            setObservation('');
                            setObservedValue('');
                          }
                        });
                      },
                    },
                  ] : []}
                />
                <PlanningField label={editingObservation ? 'Edit observation note' : 'What changed?'} value={observation} onChangeText={setObservation} maxLength={500} multiline />
                {goal.outcomeMetric ? <PlanningField label={'Observed value in ' + goal.outcomeMetric.unit} value={observedValue} onChangeText={setObservedValue} maxLength={20} keyboardType="numbers-and-punctuation" /> : null}
                <Button
                  label={editingObservation ? 'Save correction' : 'Record observation'}
                  secondary
                  disabled={busy || (!observation.trim() && !(goal.outcomeMetric && observedValue.trim()))}
                  onPress={() => {
                    const value = goal.outcomeMetric && observedValue.trim() ? Number(observedValue) : undefined;
                    if (value !== undefined && !Number.isFinite(value)) {
                      setError('Enter a valid number for the observation.');
                      return;
                    }
                    void perform(async () => {
                      const now = new Date().toISOString();
                      const record: GoalObservation = {
                        id: newPlanningId('observation'),
                        goalId: goal.id,
                        localDate: editingObservation?.localDate ?? localDateStr(),
                        recordedAt: now,
                        text: observation.trim(),
                        source: editingObservation?.source ?? 'self_reported',
                        ...(editingObservation ? { correctionOf: editingObservation.id, editedAt: now } : {}),
                        ...(value !== undefined ? { unit: goal.outcomeMetric?.unit, value } : {}),
                      };
                      await observationsRepository.create(record);
                      setEditingObservation(null);
                      setObservation('');
                      setObservedValue('');
                      setObservations(current => [record, ...current]);
                    });
                  }}
                />
                {editingObservation ? (
                  <Button
                    label="Cancel edit"
                    secondary
                    disabled={busy}
                    onPress={() => {
                      setEditingObservation(null);
                      setObservation('');
                      setObservedValue('');
                    }}
                  />
                ) : null}
              </View>
              <View style={styles.card}>
                <Text accessibilityRole="header" style={styles.heading}>Linked actions</Text>
                <Text style={styles.muted}>{snapshot?.planned
                  ? `${snapshot.completed} of ${snapshot.planned} complete · ${snapshot.unrecorded} unrecorded · Last 7 days for currently linked actions`
                  : 'No linked check-ins in the last 7 days.'}</Text>
                <View>
                  {actions.filter(action => links.has(action.id)).map((action, idx, list) => (
                    <GoalLinkRow
                      key={action.id}
                      title={action.name}
                      status={action.status}
                      last={idx === list.length - 1}
                      onPress={() => router.push({ pathname: '/habit/[id]', params: { id: action.id } })}
                    />
                  ))}
                </View>
                <Button label={linking ? 'Done linking' : 'Link actions'} secondary onPress={() => {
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
                {workouts.filter(({ record }) => workoutLinks.has(record.id)).map(({ record, source }) => {
                  const open = expandedWorkout === record.id;
                  const name = String(record.title ?? 'Workout');
                  const date = typeof record.date === 'string' ? friendlyDate(record.date) : '';
                  const duration = record.durationMinutes ?? record.minutes;
                  const exercises = Array.isArray(record.exercises) ? record.exercises.flatMap(item =>
                    item && typeof item.name === 'string' ? [item.name] : [],
                  ) : [];
                  const details = [typeof duration === 'number' && duration > 0 ? `${duration} min` : '', ...exercises].filter(Boolean);
                  return (
                    <View key={record.id}>
                      <Pressable accessibilityLabel={`${name}, ${date ? `${date}, ` : ''}${source}`} accessibilityState={{ expanded: open }}
                        onPress={() => setExpandedWorkout(open ? null : record.id)} style={styles.itemHeader}>
                        <View style={[styles.itemText, styles.row]}>
                          <Text style={styles.text}>{name}</Text>
                          <Text style={styles.muted}>{date ? `${date} · ` : ''}{source}</Text>
                        </View>
                        <PrototypeIcon name={open ? 'up' : 'down'} size={18} color={COLORS.muted} />
                      </Pressable>
                      {open ? <View style={{ gap: SPACE.xxs, paddingVertical: SPACE.xs }}>
                        {details.length ? <Text style={styles.text}>{details.join(' · ')}</Text> : null}
                        {typeof record.notes === 'string' && record.notes.trim() ? <Text style={styles.muted}>{record.notes}</Text> : null}
                        {!details.length && !(typeof record.notes === 'string' && record.notes.trim()) ? <Text style={styles.muted}>No additional workout details.</Text> : null}
                      </View> : null}
                    </View>
                  );
                })}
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
                  >
                    <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <CheckboxMark checked={target.completed} />
                      <Text style={[styles.text, { flex: 1 }]}>{target.text}</Text>
                    </View>
                  </Pressable>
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

            </View>
          ) : <Text style={styles.muted}>This goal couldn’t be found.</Text>}
      </View>
    </Screen>
  );
}
