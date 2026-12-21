import { Easing } from 'react-native-reanimated';

export const DURATION = {
  press: 100,
  navSwap: 180,
  state: 220,
  enter: 280,
  page: 300,
  count: 650,
  fill: 550,
  hold: 600,
} as const;

export const CEREMONY_DURATION = {
  proof: 900,
  dayComplete: 1200,
  milestone: 1100,
  bootDotStagger: 28,
} as const;

export const SPRING = {
  snap: { damping: 24, stiffness: 460, mass: 0.65 },
  gentle: { damping: 22, stiffness: 200, mass: 0.9 },
  sheet: { damping: 28, stiffness: 320, mass: 0.85 },
  pop: { damping: 14, stiffness: 280, mass: 0.9 },
} as const;

export const PRESS_SCALES = {
  icon: 0.92,
  control: 0.96,
  card: 0.985,
} as const;

export const PRESS_SCALE = PRESS_SCALES.control;
export const MOTION_EASING = Easing.bezier(0.2, 0.8, 0.2, 1);
export const EXIT_EASING = Easing.bezier(0.4, 0, 1, 1);
export const SPRING_EASING = Easing.bezier(0.34, 1.56, 0.64, 1);
export const SCREEN_TRANSITION_DURATION = DURATION.page;
export const CONTENT_STAGGER = 30;
export const CONTENT_STAGGER_CAP = 6;
