export const COLORS = {
  bg: '#0d0d0c',
  surface: '#151514',
  surface2: '#1d1d1b',
  border: '#2b2b28',
  text: '#efe9dd',
  muted: '#8c877d',
  disabledText: '#a6a095',
  accent: '#ff5b36',
  accentSoft: 'rgba(255, 91, 54, 0.08)',
  accentBorder: 'rgba(255, 91, 54, 0.35)',
  cream: '#efe6d9',
  creamMuted: '#6b5e52',
  ink: '#171310',
  onAccent: '#171310',
  darkButton: '#111111',
  white: '#ffffff',
  selectedSurface: '#33332f',
  selectedCream: '#e2d8c8',
  shadow: '#000000',
  overlay: 'rgba(13, 13, 12, 0.64)',
  danger: '#ff5b36',
} as const;

export const AXIS_COLORS = {
  body: COLORS.accent,
  knowledge: '#6ba4d9',
  strategy: '#7db58d',
  // FUTURE USE (hidden — undecided whether to add Creation / Connection yet; not dead code):
  // creativity: '#e0a458',
  // social: '#a992d8',
} as const;
