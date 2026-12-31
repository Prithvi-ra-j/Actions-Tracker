import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { dimensionsRepository, loadDimensions, newPlanningId } from '../src/db/goalPlanning';
import type { Dimension } from '../src/db/goalPlanning';
import { AppText as Text } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { ItemActionMenu } from '../src/ui/ItemActionMenu';
import { PlanningField, PlanningItemOptions, planningStyles as styles } from '../src/ui/PlanningForm';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';

export default function DimensionsScreen() {
  const [items, setItems] = useState<Dimension[] | null>(null);
  const [label, setLabel] = useState('');
  const [openOptions, setOpenOptions] = useState<string | null>(null);
  const [rename, setRename] = useState<{ id: string; label: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const load = useCallback(async () => {
    try {
      setItems(await loadDimensions());
      setError('');
    } catch {
      setError('Could not load dimensions.');
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function save(item: Dimension, operation: 'add' | 'rename' | 'archive') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await dimensionsRepository.update(item);
      if (operation === 'add') setLabel('');
      if (operation === 'rename') setRename(null);
      if (operation === 'archive') setOpenOptions(null);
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
        {items?.map(item => {
          const expanded = openOptions === item.id;
          const editing = rename?.id === item.id ? rename : null;
          return (
            <View key={item.id} style={styles.card}>
              <View style={styles.itemHeader}>
                <View style={styles.itemText}>
                  <Text style={styles.heading}>{item.label}</Text>
                  {item.archived ? <Text style={styles.label}>Archived</Text> : null}
                </View>
                {!editing ? <PlanningItemOptions name={item.label} expanded={expanded} disabled={busy || rename !== null} onPress={() => {
                  setOpenOptions(expanded ? null : item.id);
                }} /> : null}
              </View>
              <ItemActionMenu
                open={expanded}
                title={item.label}
                subtitle={item.archived ? 'Archived dimension' : 'Dimension'}
                onClose={() => setOpenOptions(null)}
                actions={[
                  {
                    label: 'Rename',
                    description: 'Change how this dimension is labeled',
                    icon: 'note',
                    onPress: () => setRename({ id: item.id, label: item.label }),
                  },
                  {
                    label: item.archived ? 'Restore' : 'Archive',
                    description: item.archived ? 'Show this dimension in pickers again' : 'Hide from pickers while keeping history',
                    icon: item.archived ? 'restore' : 'archive',
                    onPress: () => { void save({ ...item, archived: !item.archived }, 'archive'); },
                  },
                ]}
              />
              {editing ? <>
                <PlanningField label="New name" value={editing.label} onChangeText={name => setRename({ id: item.id, label: name })} maxLength={80} editable={!busy} />
                <Button label="Save name" disabled={!editing.label.trim() || busy} onPress={() => {
                  void save({ ...item, label: editing.label.trim() }, 'rename');
                }} />
                <Button label="Cancel rename" secondary disabled={busy} onPress={() => setRename(null)} />
              </> : null}
            </View>
          );
        })}
        {items ? <>
          <PlanningField label="Dimension name" value={label} onChangeText={setLabel} maxLength={80} editable={!busy} />
          <Button label="Add dimension" disabled={!label.trim() || busy} onPress={() => {
            void save({ id: newPlanningId('dimension'), label: label.trim() }, 'add');
          }} />
        </> : null}
      </View>
    </Screen>
  );
}
