import { StyleSheet, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { SPACE } from '../theme/spacing';
import { AppText as Text } from './AppText';
import { Pressable } from './Pressable';
import { PrototypeIcon } from './PrototypeIcon';

export function GoalLinkRow({ title, detail, status, onPress, last = false }: {
  title: string;
  detail?: string;
  status?: 'active' | 'paused' | 'archived' | 'completed';
  onPress: () => void;
  last?: boolean;
}) {
  const statusLabel = status === 'paused' ? 'Paused' : status === 'archived' ? 'Archived' : status === 'completed' ? 'Completed' : undefined;
  const meta = [statusLabel, detail].filter(Boolean).join(' · ');
  return (
    <Pressable
      accessibilityLabel={[title, meta].filter(Boolean).join(', ')}
      haptic="selection"
      pressSize="control"
      onPress={onPress}
      style={[styles.row, last && styles.lastRow]}
    >
      <View style={styles.content}>
        <Text numberOfLines={2} style={styles.title}>{title}</Text>
        {meta ? <Text numberOfLines={1} style={styles.meta}>{meta}</Text> : null}
      </View>
      <View style={styles.chevron}>
        <PrototypeIcon name="forward" size={16} color={COLORS.muted} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    paddingVertical: SPACE.sm,
    paddingHorizontal: SPACE.xxs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  lastRow: { borderBottomWidth: 0 },
  content: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: 'Geist_600SemiBold', fontSize: 15, lineHeight: 21, color: COLORS.text, flexShrink: 1 },
  meta: { fontFamily: 'Geist_400Regular', fontSize: 13, lineHeight: 18, color: COLORS.muted },
  chevron: { opacity: 0.55 },
});
