import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { notifyActivityChanged } from '../src/core/dataEvents';
import { newPlanningId } from '../src/db/goalPlanning';
import { habitsRepository } from '../src/db/launchRepositories';
import type { HabitRecord } from '../src/db/launchRepositories';
import { routinesRepository } from '../src/db/routinePlanning';
import type { Routine } from '../src/db/routinePlanning';
import { AppText as Text } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { PlanningField, planningStyles as styles } from '../src/ui/PlanningForm';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function RoutinesScreen() {
  const [items, setItems] = useState<Routine[] | null>(null);
  const [actions, setActions] = useState<HabitRecord[]>([]);
  const [draft, setDraft] = useState<Routine | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const load = useCallback(async () => {
    try {
      const [routines, habits] = await Promise.all([routinesRepository.getAll(), habitsRepository.getAll()]);
      setItems(routines);
      setActions(habits);
      setError('');
    } catch {
      setError('Could not load routines.');
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save(routine: Routine, closeEditor = false) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    try {
      await routinesRepository.update({ ...routine, title: routine.title.trim() });
      if (closeEditor) setDraft(null);
      notifyActivityChanged();
      await load();
    } catch {
      setError('Could not save the routine. Try again.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.stack}>
        <Button label="Back" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/today')} />
        <Text accessibilityRole="header" style={styles.display}>Routines.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
        {!items && !error ? <Skeleton height={80} /> : null}
        {!items && error ? <Button label="Retry" onPress={() => void load()} /> : null}
        {draft ? (
          <View style={styles.card}>
            <PlanningField label="Routine name" value={draft.title} onChangeText={title => setDraft({ ...draft, title })} maxLength={120} />
            <Button label={draft.frequency?.type === 'custom' ? 'Routine days · Selected' : 'Routine days · Every day'} secondary onPress={() => {
              setDraft({ ...draft, frequency: draft.frequency?.type === 'custom' ? { type: 'daily' } : { type: 'custom', days: [1, 2, 3, 4, 5] } });
            }} />
            {draft.frequency?.type === 'custom' ? weekdays.map((day, index) => {
              const days = draft.frequency?.type === 'custom' ? draft.frequency.days : [];
              const selected = days.includes(index);
              return <Button key={day} label={`${day} · ${selected ? 'On' : 'Off'}`} secondary onPress={() => {
                setDraft({ ...draft, frequency: { type: 'custom', days: selected ? days.filter(value => value !== index) : [...days, index] } });
              }} />;
            }) : null}
            {draft.actionIds.map((id, index) => {
              const action = actions.find(item => item.id === id);
              if (!action) return null;
              return <View key={id} style={styles.stack}>
                <Text style={styles.text}>{action.name}</Text>
                <Button label={`${action.name} · ${draft.optionalActionIds?.includes(id) ? 'Optional' : 'Required'}`} secondary onPress={() => {
                  const optional = draft.optionalActionIds ?? [];
                  setDraft({ ...draft, optionalActionIds: optional.includes(id) ? optional.filter(item => item !== id) : [...optional, id] });
                }} />
                {index > 0 ? <Button label={'Move ' + action.name + ' earlier'} secondary onPress={() => {
                  const order = [...draft.actionIds];
                  [order[index - 1], order[index]] = [order[index]!, order[index - 1]!];
                  setDraft({ ...draft, actionIds: order });
                }} /> : null}
                <Button label={'Remove ' + action.name} secondary onPress={() => setDraft({
                  ...draft, actionIds: draft.actionIds.filter(item => item !== id),
                  optionalActionIds: draft.optionalActionIds?.filter(item => item !== id),
                })} />
              </View>;
            })}
            {actions.filter(item => item.status !== 'archived' && !draft.actionIds.includes(item.id)).map(item => (
              <Button key={item.id} label={'Add ' + item.name} secondary onPress={() => setDraft({ ...draft, actionIds: [...draft.actionIds, item.id] })} />
            ))}
            <Button label="Create an action" secondary onPress={() => router.push('/habit-create')} />
            <Button label="Save routine" disabled={!draft.title.trim() || busy || (draft.frequency?.type === 'custom' && !draft.frequency.days.length)} onPress={() => void save(draft, true)} />
            <Button label="Cancel edits" secondary onPress={() => setDraft(null)} />
          </View>
        ) : items ? (
          <>
            {!items.length ? <Text style={styles.muted}>Group actions you like to do together.</Text> : null}
            {items.map(item => (
              <View key={item.id} style={styles.card}>
                <Text style={styles.heading}>{item.title}</Text>
                <Text style={styles.label}>{item.status} · {item.actionIds.filter(id => actions.some(action => action.id === id)).length} actions</Text>
                <Button label={'Edit ' + item.title} secondary onPress={() => setDraft(item)} />
                <Button label={'Copy ' + item.title} secondary disabled={busy} onPress={() => setDraft({
                  ...item, id: newPlanningId('routine'), title: `${item.title.slice(0, 115)} copy`, status: 'paused',
                })} />
                {item.status !== 'archived' ? <Button
                  label={item.status === 'paused' ? 'Resume grouping' : 'Pause grouping'} secondary disabled={busy}
                  onPress={() => void save({ ...item, status: item.status === 'paused' ? 'active' : 'paused' })}
                /> : null}
                <Button label={item.status === 'archived' ? 'Restore routine' : 'Archive routine'} secondary disabled={busy} onPress={() => {
                  void save({ ...item, status: item.status === 'archived' ? 'active' : 'archived' });
                }} />
              </View>
            ))}
            <Button label="New routine" onPress={() => setDraft({ id: newPlanningId('routine'), title: '', actionIds: [], status: 'active' })} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}
