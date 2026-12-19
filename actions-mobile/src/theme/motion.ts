import { Easing } from 'react-native-reanimated';

export const DURATION = {
  press: 120,
  navSwap: 150,
  state: 250,
  enter: 400,
  page: 600,
  count: 900,
  fill: 1100,
  hold: 600,
} as const;
export const SPRING = {
  snap: { damping: 18, stiffness: 420, mass: 0.6 },
  gentle: { damping: 20, stiffness: 180, mass: 1 },
  pop: { damping: 12, stiffness: 260, mass: 1 },
} as const;
export const PRESS_SCALE = 0.95;
export const MOTION_EASING = Easing.bezier(0.2, 0.8, 0.2, 1);
export const SPRING_EASING = Easing.bezier(0.34, 1.56, 0.64, 1);
export const SCREEN_TRANSITION_DURATION = DURATION.page;
export const CONTENT_STAGGER = 45;
export const CONTENT_STAGGER_CAP = 16;
