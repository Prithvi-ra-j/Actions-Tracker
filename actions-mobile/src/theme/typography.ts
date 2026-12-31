import type { TextStyle } from 'react-native';

const serif = 'InstrumentSerif_400Regular';
const regular = 'Geist_400Regular';
const medium = 'Geist_500Medium';
const semibold = 'Geist_600SemiBold';
const monoMedium = 'GeistMono_500Medium';

export const TYPOGRAPHY = {
  display: {
    fontFamily: serif,
    fontSize: 38,
    lineHeight: 46,
    letterSpacing: -0.4,
  },
  numberXL: {
    fontFamily: serif,
    fontSize: 96,
    lineHeight: 116,
    letterSpacing: -0.6,
  },
  displayCompact: { fontFamily: serif, fontSize: 32, lineHeight: 40, letterSpacing: -0.3 },
  screenTitle: { fontFamily: semibold, fontSize: 28, lineHeight: 36, letterSpacing: -0.6 },
  title: {
    fontFamily: semibold,
    fontSize: 23,
    lineHeight: 30,
    letterSpacing: -0.3,
  },
  sectionTitle: { fontFamily: semibold, fontSize: 18, lineHeight: 24, letterSpacing: -0.2 },
  itemTitle: { fontFamily: semibold, fontSize: 16, lineHeight: 22 },
  // Compatibility styles for existing editorial headings and rows.
  recordHeading: {
    fontFamily: serif,
    fontSize: 27,
    lineHeight: 38,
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
  dataLabel: { fontFamily: monoMedium, fontSize: 12, lineHeight: 18, letterSpacing: 0.4 },
  // Preserve the uppercase treatment for old callers until they choose a role.
  label: {
    fontFamily: monoMedium,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.8,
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
  metric: { fontFamily: semibold, fontSize: 34, lineHeight: 42, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  metricSmall: { fontFamily: semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.2, fontVariant: ['tabular-nums'] },
  numberCompact: { fontFamily: serif, fontSize: 60, lineHeight: 74, letterSpacing: -0.4 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof TYPOGRAPHY;
