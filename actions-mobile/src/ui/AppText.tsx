import { Text as NativeText, type TextProps } from 'react-native';
import { COLORS } from '../theme/colors';
import { TYPOGRAPHY, type TypographyVariant } from '../theme/typography';

export function AppText({ variant = 'body', style, ...props }: TextProps & { variant?: TypographyVariant }) {
  return <NativeText {...props} style={[{ color: COLORS.text }, TYPOGRAPHY[variant], style]} />;
}
