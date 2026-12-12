import { useSyncExternalStore } from 'react';

export type BodySection = 'Train' | 'Fuel' | 'Records';

let current: BodySection = 'Train';
const listeners = new Set<() => void>();

export function setBodySection(next: BodySection) {
  if (next === current) return;
  current = next;
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useBodySection(): BodySection {
  return useSyncExternalStore(subscribe, () => current);
}
