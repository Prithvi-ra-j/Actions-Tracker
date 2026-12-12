import { Easing } from 'react-native-reanimated';

export const DURATION = { fast: 150, base: 220, slow: 350 } as const;
export const SPRING = { damping: 20, stiffness: 220, mass: 1 } as const;
export const PRESS_SCALE = 0.97;
export const MOTION_EASING = Easing.bezier(0.2, 0.8, 0.2, 1);
export const SCREEN_TRANSITION_DURATION = 450;
export const CONTENT_STAGGER = 45;
