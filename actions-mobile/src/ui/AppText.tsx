import { Text as NativeText, TextProps } from 'react-native';
import { COLORS } from '../theme/colors';
import { TYPOGRAPHY } from '../theme/typography';

export function AppText({ style, ...props }: TextProps) {
  return <NativeText {...props} style={[{ ...TYPOGRAPHY.body, color: COLORS.text }, style]} />;
}
