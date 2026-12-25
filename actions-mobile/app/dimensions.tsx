import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { dimensionsRepository, loadDimensions, newPlanningId } from '../src/db/goalPlanning';
import type { Dimension } from '../src/db/goalPlanning';
import { goalsRepository } from '../src/db/launchRepositories';
import { AppText as Text } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { PlanningField, planningStyles as styles } from '../src/ui/PlanningForm';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';

export default function DimensionsScreen() {
  const [items, setItems] = useState<Dimension[] | null>(null);
  const [label, setLabel] = useState('');
  const [editing, setEditing] = useState<Dimension | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const load = useCallback(async () => {
    try {
      setItems(await loadDimensions(await goalsRepository.getAll()));
      setError('');
    } catch {
      setError('Could not load dimensions.');
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save(item: Dimension, resetForm = false) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await dimensionsRepository.update(item);
      if (resetForm) {
        setLabel('');
        setEditing(null);
      }
      await load();
    } catch {
      setError('Could not save this dimension. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.stack}>
        <Button label="Back" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/goals')} />
        <Text accessibilityRole="header" style={styles.display}>Dimensions.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
        {!items && !error ? <Skeleton height={80} /> : null}
        {!items && error ? <Button label="Retry" onPress={() => void load()} /> : null}
        {items?.map(item => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.heading}>{item.label}</Text>
            {item.archived ? <Text style={styles.label}>Archived</Text> : null}
            <Button label={'Rename ' + item.label} secondary onPress={() => { setEditing(item); setLabel(item.label); }} />
            <Button label={(item.archived ? 'Restore ' : 'Archive ') + item.label} secondary disabled={busy} onPress={() => void save({ ...item, archived: !item.archived })} />
          </View>
        ))}
        {items ? <>
          <PlanningField label={editing ? 'New name' : 'Dimension name'} value={label} onChangeText={setLabel} maxLength={80} />
          <Button label={editing ? 'Save name' : 'Add dimension'} disabled={!label.trim() || busy} onPress={() => {
            const id = editing?.id ?? newPlanningId('dimension');
            void save({ ...editing, id, label: label.trim() }, true);
          }} />
          {editing ? <Button label="Cancel rename" secondary onPress={() => { setEditing(null); setLabel(''); }} /> : null}
        </> : null}
      </View>
    </Screen>
  );
}
