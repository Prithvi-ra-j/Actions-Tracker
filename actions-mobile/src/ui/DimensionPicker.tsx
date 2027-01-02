import { router } from 'expo-router';
import { View } from 'react-native';
import type { Dimension } from '../db/goalPlanning';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { CheckboxMark } from './CheckboxMark';
import { planningStyles as styles } from './PlanningForm';
import { Pressable } from './Pressable';

export function DimensionPicker({ items, selectedIds, onToggle }: {
  items: readonly Dimension[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
}) {
  return (
    <View>
      <Text style={styles.muted}>Aspects (optional)</Text>
      {items.map(item => {
        const selected = selectedIds.includes(item.id);
        if (item.archived && !selected) return null;
        const label = item.archived ? `${item.label} (archived)` : item.label;
        return (
          <Pressable key={item.id} accessibilityRole="checkbox" accessibilityLabel={label}
            accessibilityState={{ checked: selected }} haptic="selection" onPress={() => onToggle(item.id)}
            style={[styles.row, { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 }]}
          >
            <CheckboxMark checked={selected} />
            <Text style={[styles.text, { flex: 1 }]}>{label}</Text>
          </Pressable>
        );
      })}
      <Button label="Manage aspects" secondary onPress={() => router.push('/dimensions')} />
    </View>
  );
}
