import { useEffect } from 'react';
import { View } from 'react-native';
import { COLORS } from '../theme/colors';
import { RADII } from '../theme/radii';
import { SPACE } from '../theme/spacing';
import { TYPOGRAPHY } from '../theme/typography';
import { AppText as Text } from './AppText';
import { Button } from './Button';

export function Toast({ message, action, onAction }: { message: string; action?: string; onAction?: () => void }) {
  useEffect(() => () => undefined, []);
  return (
    <View
      accessibilityRole="alert"
      style={{
        position: 'absolute',
        left: SPACE.md,
        right: SPACE.md,
        bottom: SPACE.contentBottom,
        minHeight: 56,
        borderRadius: RADII.control,
        backgroundColor: COLORS.cream,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        borderWidth: 1,
        borderColor: COLORS.border,
      }}
    >
      <Text style={{ ...TYPOGRAPHY.button, color: COLORS.ink, flex: 1 }}>{message}</Text>
      {action && onAction ? (
        <View style={{ width: 92, marginLeft: 12 }}>
          <Button label={action} onPress={onAction} secondary />
        </View>
      ) : null}
    </View>
  );
}
