import { View } from 'react-native';
import { COLORS } from '../theme/colors';
import { AppText as Text } from './AppText';
import { Button } from './Button';

export function EmptyState({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ minHeight: 220, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text style={{ color: COLORS.text, fontSize: 26, lineHeight: 30, fontFamily: 'InstrumentSerif_400Regular', textAlign: 'center' }}>{title}</Text>
      {action && onAction ? <View style={{ marginTop: 16 }}><Button label={action} onPress={onAction} /></View> : null}
    </View>
  );
}
