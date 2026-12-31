import { TextStyle } from 'react-native';

export const TYPOGRAPHY = {
  display: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 38,
    lineHeight: 46,
    letterSpacing: -0.4,
  },
  numberXL: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 96,
    lineHeight: 110,
  },
  title: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 23,
  },
  recordHeading: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 27,
    lineHeight: 38,
  },
  recordTitle: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 17,
    lineHeight: 24,
  },
  body: {
    fontFamily: 'Geist_400Regular',
    fontSize: 15,
    lineHeight: 21,
  },
  label: {
    fontFamily: 'GeistMono_500Medium',
    fontSize: 12,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  caption: {
    fontFamily: 'Geist_400Regular',
    fontSize: 12,
    lineHeight: 16,
  },
  mono: {
    fontFamily: 'GeistMono_500Medium',
    fontSize: 18,
  },
  button: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 15,
  },
} as const satisfies Record<string, TextStyle>;
