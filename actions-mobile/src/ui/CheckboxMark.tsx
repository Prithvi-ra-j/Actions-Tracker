import { View } from 'react-native';
import { COLORS } from '../theme/colors';
import { PrototypeIcon } from './PrototypeIcon';

export function CheckboxMark({ checked }: { checked: boolean }) {
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{
      width: 22, height: 22, borderRadius: 5, borderWidth: 1,
      borderColor: checked ? COLORS.cream : COLORS.muted,
      backgroundColor: checked ? COLORS.cream : 'transparent',
      alignItems: 'center', justifyContent: 'center', flexShrink: 0,
    }}>
      {checked ? <PrototypeIcon name="check" size={15} color={COLORS.ink} /> : null}
    </View>
  );
}
