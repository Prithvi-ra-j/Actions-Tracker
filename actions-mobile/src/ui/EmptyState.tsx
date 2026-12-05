import { Text, View } from 'react-native';
import { COLORS } from '../theme/colors';
import { Button } from './Button';

export function EmptyState({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ minHeight: 220, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text style={{ color: COLORS.text, fontSize: 20, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      {action && onAction ? <View style={{ marginTop: 16 }}><Button label={action} onPress={onAction} /></View> : null}
    </View>
  );
}
