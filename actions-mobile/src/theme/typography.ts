import type { TextStyle } from 'react-native';

const displaySemiBold = 'Sora_600SemiBold';
const displayBold = 'Sora_700Bold';
const regular = 'DMSans_400Regular';
const medium = 'DMSans_500Medium';
const semibold = 'DMSans_600SemiBold';
const monoMedium = 'JetBrainsMono_500Medium';

export const TYPOGRAPHY = {
  display: {
    fontFamily: displayBold,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: -0.9,
  },
  numberXL: {
    fontFamily: displayBold,
    fontSize: 80,
    lineHeight: 92,
    letterSpacing: -2.0,
    fontVariant: ['tabular-nums'],
  },
  displayCompact: { fontFamily: displayBold, fontSize: 28, lineHeight: 35, letterSpacing: -0.7 },
  screenTitle: { fontFamily: displayBold, fontSize: 28, lineHeight: 35, letterSpacing: -0.8 },
  title: {
    fontFamily: displaySemiBold,
    fontSize: 22,
    lineHeight: 29,
    letterSpacing: -0.5,
  },
  sectionTitle: { fontFamily: semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  itemTitle: { fontFamily: semibold, fontSize: 16, lineHeight: 22 },
  // Compatibility styles for existing editorial headings and rows.
  recordHeading: {
    fontFamily: displaySemiBold,
    fontSize: 25,
    lineHeight: 32,
    letterSpacing: -0.6,
  },
  recordTitle: {
    fontFamily: semibold,
    fontSize: 17,
    lineHeight: 24,
  },
  body: {
    fontFamily: regular,
    fontSize: 15,
    lineHeight: 21,
  },
  bodyLarge: { fontFamily: regular, fontSize: 16, lineHeight: 24 },
  bodySmall: { fontFamily: regular, fontSize: 14, lineHeight: 20 },
  input: { fontFamily: regular, fontSize: 16, lineHeight: 22 },
  fieldLabel: { fontFamily: medium, fontSize: 14, lineHeight: 20 },
  navLabel: { fontFamily: medium, fontSize: 12, lineHeight: 16 },
  chip: { fontFamily: medium, fontSize: 12, lineHeight: 18 },
  dataLabel: { fontFamily: monoMedium, fontSize: 12, lineHeight: 18, letterSpacing: 0.3 },
  // Preserve the uppercase treatment for old callers until they choose a role.
  label: {
    fontFamily: monoMedium,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.7,
    textTransform: 'uppercase',
  },
  caption: {
    fontFamily: regular,
    fontSize: 12,
    lineHeight: 16,
  },
  mono: {
    fontFamily: monoMedium,
    fontSize: 18,
    lineHeight: 24,
  },
  button: {
    fontFamily: semibold,
    fontSize: 15,
    lineHeight: 20,
  },
  metric: { fontFamily: displayBold, fontSize: 32, lineHeight: 40, letterSpacing: -0.8, fontVariant: ['tabular-nums'] },
  metricSmall: { fontFamily: displaySemiBold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
  numberCompact: { fontFamily: displayBold, fontSize: 54, lineHeight: 64, letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof TYPOGRAPHY;
