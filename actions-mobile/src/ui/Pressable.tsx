import { ReactNode, useState } from 'react';
import { Pressable as RNPressable, StyleProp, ViewStyle } from 'react-native';
import { lightHaptic } from '../native/haptics';

export function Pressable({
  children,
  onPress,
  style,
  accessibilityLabel,
  accessibilityRole = 'button',
  disabled = false,
  haptic = true,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  accessibilityRole?: 'button' | 'tab';
  disabled?: boolean;
  haptic?: boolean;
}) {
  const [pressed, setPressed] = useState(false);

  return (
    <RNPressable
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPressIn={() => {
        setPressed(true);
      }}
      onPressOut={() => {
        setPressed(false);
      }}
      onPress={async () => {
        if (haptic) await lightHaptic();
        onPress?.();
      }}
      style={[style, pressed ? { opacity: 0.82 } : null]}
    >
      {children}
    </RNPressable>
  );
}
