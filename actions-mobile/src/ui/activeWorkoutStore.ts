import { useSyncExternalStore } from 'react';
import { recordFlightEvent } from '../core/flightRecorder';
import { settingsRepository } from '../db/launchRepositories';
import {
  type DatabaseContext, getDatabase, getDatabaseContext, invalidateDatabaseContext,
  markSnapshotDirty, runInDatabaseContext, subscribeBeforeDatabaseSwitch, subscribeToDatabaseChanges,
} from '../db/sqlite';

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
let dirty = false;
const listeners = new Set<() => void>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;

function emit() {
  listeners.forEach(listener => listener());
}

async function flushDraft(db: Awaited<ReturnType<typeof getDatabase>>) {
  while (dirty) {
    const version = revision;
    const snapshot = current;
    if (snapshot.workoutDraft) {
      await settingsRepository.write(db, { id: STORAGE_KEY, key: STORAGE_KEY, value: snapshot });
    } else {
      await settingsRepository.remove(db, STORAGE_KEY);
    }
    markSnapshotDirty(db);
    if (version === revision) dirty = false;
  }
}

subscribeBeforeDatabaseSwitch(flushDraft);
subscribeToDatabaseChanges(() => {
  revision++;
  dirty = false;
  hydrated = false;
  resetWorkoutMemory();
});

function persistDraft() {
  const context = getDatabaseContext();
  const version = revision;
  void runInDatabaseContext(context, async () => {
    if (version !== revision || !dirty) return;
    const db = await getDatabase(context.name);
    if (version === revision) await flushDraft(db);
  }).catch(() => {
    if (context === getDatabaseContext()) recordFlightEvent('workout_state', 'draft_write_failed', { ok: false });
  });
}

function schedulePersist() {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistDraft();
  }, 150);
}

export function getActiveWorkoutSnapshot(): ActiveWorkoutSnapshot {
  return current;
}

export function setActiveWorkoutSnapshot(
  updater: ActiveWorkoutSnapshot | ((prev: ActiveWorkoutSnapshot) => ActiveWorkoutSnapshot),
  context = getDatabaseContext(),
) {
  if (replacing || context !== getDatabaseContext()) return;
  revision++;
  const next = typeof updater === 'function' ? updater(current) : updater;
  current = next;
  hydrated = true;
  dirty = true;
  emit();
  schedulePersist();
}

export function clearActiveWorkoutSnapshot(context = getDatabaseContext()) {
  if (replacing || context !== getDatabaseContext()) return;
  if (current.workoutDraft) {
    recordFlightEvent('workout_state', 'clear', { ok: true });
  }
  revision++;
  dirty = true;
  hydrated = true;
  resetWorkoutMemory();
  persistDraft();
}

function resetWorkoutMemory() {
  current = EMPTY_SNAPSHOT;
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  emit();
}

export function replaceActiveWorkoutData<T>(
  operation: () => Promise<T>,
  mode: 'finish' | 'restore' | 'erase',
  context: DatabaseContext = getDatabaseContext(),
): Promise<T> {
  // Remember the draft at tap time so a queued or repeated finish cannot log it twice.
  const workout = current;
  return runInDatabaseContext(context, async () => {
    if (mode === 'finish' && (!current.workoutDraft || workout !== current)) {
      throw new Error('The workout draft changed. Please try again.');
    }
    replacing = true;
    revision++;
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = null;
    let committed = false;
    try {
      if (mode === 'restore' && dirty) await flushDraft(await getDatabase(context.name));
      const result = await operation();
      committed = true;
      return result;
    } finally {
      if (mode === 'erase' || (committed && mode === 'restore')) {
        invalidateDatabaseContext();
        if (mode === 'restore') await hydrateActiveWorkoutSnapshot();
      } else if (committed) {
        dirty = false;
        hydrated = true;
        resetWorkoutMemory();
      } else if (dirty) {
        schedulePersist();
      }
      replacing = false;
    }
  });
}

export function startActiveWorkout(draft: PersistedWorkoutDraft, date: string, context = getDatabaseContext()): number {
  const startedAt = Date.now();
  recordFlightEvent('workout_state', 'start', { ok: true, meta: `${draft.exercises.length} exercises` });
  setActiveWorkoutSnapshot({
    workoutDraft: draft,
    activeSince: startedAt,
    restUntil: null,
    restPausedSeconds: null,
    date,
  }, context);
  return startedAt;
}

export async function hydrateActiveWorkoutSnapshot(context = getDatabaseContext()): Promise<ActiveWorkoutSnapshot> {
  if (context !== getDatabaseContext()) return EMPTY_SNAPSHOT;
  if (hydrated) return current;
  hydrated = true;
  const version = revision;
  try {
    const record = await settingsRepository.read(await getDatabase(context.name), STORAGE_KEY);
    if (context !== getDatabaseContext()) return EMPTY_SNAPSHOT;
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
    if (context === getDatabaseContext() && version === revision) hydrated = false;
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
