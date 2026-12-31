export const SPACE = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  screen: 18,
  contentBottom: 110,
} as const;

export function dockHeight(width: number, fontScale: number) {
  if (fontScale > 1.2) return Math.ceil(34 + (fontScale >= 1.65 ? 48 : 32) * fontScale);
  return width < 360 ? 58 : 62;
}

export function dockContentBottom(width: number, fontScale: number) {
  return Math.max(SPACE.contentBottom, dockHeight(width, fontScale) + SPACE.xl + SPACE.sm);
}
