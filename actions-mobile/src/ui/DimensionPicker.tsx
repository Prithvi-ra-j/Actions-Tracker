import { router } from 'expo-router';
import { View } from 'react-native';
import type { Dimension } from '../db/goalPlanning';
import { AppText as Text } from './AppText';
import { Button } from './Button';
import { planningStyles as styles } from './PlanningForm';
import { Pressable } from './Pressable';

export function DimensionPicker({ items, selectedIds, onToggle }: {
  items: readonly Dimension[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
}) {
  return (
    <View>
      <Text style={styles.muted}>Dimensions (optional)</Text>
      {items.map(item => {
        const selected = selectedIds.includes(item.id);
        if (item.archived && !selected) return null;
        const label = item.archived ? `${item.label} (archived)` : item.label;
        return (
          <Pressable key={item.id} accessibilityRole="checkbox" accessibilityLabel={label}
            accessibilityState={{ checked: selected }} haptic="selection" onPress={() => onToggle(item.id)} style={styles.row}
          >
            <Text style={styles.text}>{selected ? 'Selected · ' : ''}{label}</Text>
          </Pressable>
        );
      })}
      <Button label="Manage dimensions" secondary onPress={() => router.push('/dimensions')} />
    </View>
  );
}
