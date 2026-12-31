import { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { COLORS } from '../src/theme/colors';
import { SPACE } from '../src/theme/spacing';
import { dimensionsRepository, loadDimensions, newPlanningId } from '../src/db/goalPlanning';
import type { Dimension } from '../src/db/goalPlanning';
import { AppText as Text } from '../src/ui/AppText';
import { Button } from '../src/ui/Button';
import { PlanningField, planningStyles as styles } from '../src/ui/PlanningForm';
import { Pressable } from '../src/ui/Pressable';
import { PrototypeIcon } from '../src/ui/PrototypeIcon';
import { Screen } from '../src/ui/Screen';
import { Skeleton } from '../src/ui/Skeleton';
import { Toast } from '../src/ui/Toast';

export default function DimensionsScreen() {
  const [items, setItems] = useState<Dimension[] | null>(null);
  const [label, setLabel] = useState('');
  const [rename, setRename] = useState<{ id: string; label: string } | null>(null);
  const [archiveChange, setArchiveChange] = useState<Dimension | null>(null);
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

  async function save(item: Dimension, operation: 'add' | 'rename' | 'archive' | 'undo') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await dimensionsRepository.update(item);
      setItems(current => [...(current ?? []).filter(dimension => dimension.id !== item.id), item]
        .sort((a, b) => a.label.localeCompare(b.label)));
      setError('');
      if (operation === 'add') setLabel('');
      if (operation === 'rename') setRename(null);
      if (operation === 'archive') setArchiveChange(item);
      if (operation === 'undo') setArchiveChange(null);
    } catch {
      setError('Could not save this dimension. Try again.');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function undoArchiveChange() {
    const item = items?.find(dimension => dimension.id === archiveChange?.id);
    if (item && item.archived === archiveChange?.archived) {
      void save({ ...item, archived: !item.archived }, 'undo');
    }
  }

  const controlsDisabled = busy || rename !== null;

  return (
    <View style={{ flex: 1 }}>
      <Screen>
        <View style={styles.stack}>
          <Button label="Back" secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/goals')} />
          <Text accessibilityRole="header" style={styles.display}>Dimensions</Text>
          {error ? <Text accessibilityRole="alert" style={styles.muted}>{error}</Text> : null}
          {!items && !error ? <Skeleton height={80} /> : null}
          {!items && error ? <Button label="Retry" onPress={() => void load()} /> : null}
          {items?.map(item => {
            const editing = rename?.id === item.id ? rename : null;
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.itemHeader}>
                  <View style={styles.itemText}>
                    <Text style={styles.heading}>{item.label}</Text>
                    {item.archived ? <Text style={styles.label}>Archived</Text> : null}
                  </View>
                  {!editing ? (
                    <View style={{ flexDirection: 'row', gap: SPACE.xs }}>
                      <Pressable
                        accessibilityLabel={`Rename ${item.label}`}
                        disabled={controlsDisabled}
                        pressSize="icon"
                        onPress={() => setRename({ id: item.id, label: item.label })}
                        style={styles.itemOptions}
                      >
                        <PrototypeIcon name="note" size={20} color={controlsDisabled ? COLORS.disabledText : COLORS.text} />
                      </Pressable>
                      <Pressable
                        accessibilityLabel={`${item.archived ? 'Restore' : 'Archive'} ${item.label}`}
                        disabled={controlsDisabled}
                        pressSize="icon"
                        onPress={() => void save({ ...item, archived: !item.archived }, 'archive')}
                        style={styles.itemOptions}
                      >
                        <PrototypeIcon name={item.archived ? 'restore' : 'archive'} size={20} color={controlsDisabled ? COLORS.disabledText : COLORS.text} />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
                {editing ? <>
                  <PlanningField label="New name" value={editing.label} onChangeText={name => setRename({ id: item.id, label: name })} maxLength={80} editable={!busy} autoFocus selectTextOnFocus />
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
      {archiveChange ? (
        <Toast
          toastKey={archiveChange.id}
          message={archiveChange.archived ? 'Dimension archived' : 'Dimension restored'}
          action="Undo"
          onAction={undoArchiveChange}
          onDismiss={() => setArchiveChange(null)}
        />
      ) : null}
    </View>
  );
}
