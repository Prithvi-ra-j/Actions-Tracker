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
let revision = 0;
let replacing = false;
let persistence = Promise.resolve();
const listeners = new Set<() => void>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  listeners.forEach(listener => listener());
}

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    const snapshot = current;
    const version = revision;
    persistence = persistence.then(async () => {
      if (replacing || version !== revision) return;
      if (snapshot.workoutDraft) {
        await settingsRepository.create({ id: STORAGE_KEY, key: STORAGE_KEY, value: snapshot });
      } else {
        await settingsRepository.delete(STORAGE_KEY);
      }
    }).catch(() => { recordFlightEvent('workout_state', 'draft_write_failed', { ok: false }); });
  }, 150);
}

export function getActiveWorkoutSnapshot(): ActiveWorkoutSnapshot {
  return current;
}

export function setActiveWorkoutSnapshot(
  updater: ActiveWorkoutSnapshot | ((prev: ActiveWorkoutSnapshot) => ActiveWorkoutSnapshot),
) {
  if (replacing) return;
  revision++;
  const next = typeof updater === 'function' ? updater(current) : updater;
  current = next;
  emit();
  schedulePersist();
}

export function clearActiveWorkoutSnapshot() {
  if (replacing) return;
  if (current.workoutDraft) {
    recordFlightEvent('workout_state', 'clear', { ok: true });
  }
  revision++;
  resetWorkoutMemory();
  const version = revision;
  persistence = persistence.then(async () => {
    if (!replacing && version === revision) await settingsRepository.delete(STORAGE_KEY);
  }).catch(() => { recordFlightEvent('workout_state', 'draft_delete_failed', { ok: false }); });
}

function resetWorkoutMemory() {
  current = EMPTY_SNAPSHOT;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  emit();
}

export async function replaceActiveWorkoutData<T>(operation: () => Promise<T>, mode: 'finish' | 'restore' | 'erase'): Promise<T> {
  if (replacing) throw new Error('A workout data change is already in progress.');
  replacing = true;
  revision++;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = null;
  let committed = false;
  try {
    await persistence;
    const result = await operation();
    committed = true;
    return result;
  } finally {
    if (committed || mode === 'erase') {
      resetWorkoutMemory();
      hydrated = mode !== 'restore';
      if (mode === 'restore') await hydrateActiveWorkoutSnapshot();
    } else if (current.workoutDraft) {
      schedulePersist();
    }
    replacing = false;
  }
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
  const version = revision;
  try {
    const record = await settingsRepository.getById(STORAGE_KEY);
    if (version !== revision) return current;
    const value = record?.value;
    if (value && typeof value === 'object' && 'workoutDraft' in value) {
      const candidate = value as Partial<ActiveWorkoutSnapshot>;
      if (candidate.workoutDraft && typeof candidate.workoutDraft.title === 'string' &&
          typeof candidate.workoutDraft.notes === 'string' && typeof candidate.workoutDraft.durationMinutes === 'string' &&
          Array.isArray(candidate.workoutDraft.exercises) && candidate.workoutDraft.exercises.every(exercise =>
            exercise && typeof exercise.name === 'string' && Array.isArray(exercise.setRows))) {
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
    hydrated = false;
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
