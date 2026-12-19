import { TextStyle } from 'react-native';

export const TYPOGRAPHY = {
  display: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 38,
    lineHeight: 39,
    letterSpacing: -0.4,
  },
  numberXL: {
    fontFamily: 'InstrumentSerif_400Regular',
    fontSize: 96,
    lineHeight: 96,
  },
  title: {
    fontFamily: 'Geist_600SemiBold',
    fontSize: 23,
  },
  body: {
    fontFamily: 'Geist_400Regular',
    fontSize: 15,
    lineHeight: 21,
  },
  label: {
    fontFamily: 'GeistMono_500Medium',
    fontSize: 10,
    letterSpacing: 1,
    textTransform: 'uppercase',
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
