import { useSyncExternalStore } from 'react';
import { recordFlightEvent } from '../core/flightRecorder';
import { settingsRepository } from '../db/launchRepositories';

export type PersistedSetDraft = { reps: string; weight: string; completed?: boolean };

export type PersistedExerciseDraft = {
  name: string;
  kind: 'strength' | 'cardio' | 'bodyweight';
  kindExplicit: boolean;
  sets: string;
  reps: string;
  weight: string;
  durationMinutes: string;
  distanceKm: string;
  holdSeconds: string;
  setRows: PersistedSetDraft[];
};

export type PersistedWorkoutDraft = {
  title: string;
  durationMinutes: string;
  notes: string;
  isBenchmarkAttempt: boolean;
  exercises: PersistedExerciseDraft[];
};

export type ActiveWorkoutSnapshot = {
  workoutDraft: PersistedWorkoutDraft | null;
  activeSince: number | null;
  restUntil: number | null;
  restPausedSeconds: number | null;
  date: string | null;
};

const STORAGE_KEY = 'activeWorkoutDraft';
const EMPTY_SNAPSHOT: ActiveWorkoutSnapshot = {
  workoutDraft: null,
  activeSince: null,
  restUntil: null,
  restPausedSeconds: null,
  date: null,
};

let current: ActiveWorkoutSnapshot = EMPTY_SNAPSHOT;
let hydrated = false;
const listeners = new Set<() => void>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  listeners.forEach(listener => listener());
}

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    if (current.workoutDraft) {
      void settingsRepository.create({ id: STORAGE_KEY, key: STORAGE_KEY, value: current }).catch(() => undefined);
    } else {
      void settingsRepository.delete(STORAGE_KEY).catch(() => undefined);
    }
  }, 150);
}

export function getActiveWorkoutSnapshot(): ActiveWorkoutSnapshot {
  return current;
}

export function setActiveWorkoutSnapshot(
  updater: ActiveWorkoutSnapshot | ((prev: ActiveWorkoutSnapshot) => ActiveWorkoutSnapshot),
) {
  const next = typeof updater === 'function' ? updater(current) : updater;
  current = next;
  emit();
  schedulePersist();
}

export function clearActiveWorkoutSnapshot() {
  if (current.workoutDraft) {
    recordFlightEvent('workout_state', 'clear', { ok: true });
  }
  current = EMPTY_SNAPSHOT;
  emit();
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  void settingsRepository.delete(STORAGE_KEY).catch(() => undefined);
}

export function startActiveWorkout(draft: PersistedWorkoutDraft, date: string): number {
  const startedAt = Date.now();
  recordFlightEvent('workout_state', 'start', { ok: true, meta: `${draft.exercises.length} exercises` });
  setActiveWorkoutSnapshot({
    workoutDraft: draft,
    activeSince: startedAt,
    restUntil: null,
    restPausedSeconds: null,
    date,
  });
  return startedAt;
}

export async function hydrateActiveWorkoutSnapshot(): Promise<ActiveWorkoutSnapshot> {
  if (hydrated) return current;
  hydrated = true;
  try {
    const record = await settingsRepository.getById(STORAGE_KEY);
    const value = record?.value;
    if (value && typeof value === 'object' && 'workoutDraft' in value) {
      const candidate = value as Partial<ActiveWorkoutSnapshot>;
      if (candidate.workoutDraft && Array.isArray(candidate.workoutDraft.exercises)) {
        const now = Date.now();
        const validRestUntil = typeof candidate.restUntil === 'number' && candidate.restUntil > now
          ? candidate.restUntil
          : null;
        current = {
          workoutDraft: candidate.workoutDraft,
          activeSince: typeof candidate.activeSince === 'number' ? candidate.activeSince : null,
          restUntil: validRestUntil,
          restPausedSeconds: typeof candidate.restPausedSeconds === 'number' ? candidate.restPausedSeconds : null,
          date: typeof candidate.date === 'string' ? candidate.date : null,
        };
        recordFlightEvent('workout_state', 'hydrate_restored', { ok: true });
        emit();
      }
    }
  } catch {
    // Ignore corrupt draft silently; user can start a fresh workout.
  }
  return current;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function useActiveWorkout(): ActiveWorkoutSnapshot {
  return useSyncExternalStore(subscribe, getActiveWorkoutSnapshot, () => EMPTY_SNAPSHOT);
}
