import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  DEMO_DB_NAME, getDatabase, getDatabaseContext, MAIN_DB_NAME, setActiveDatabase, subscribeToDatabaseChanges,
} from '../db/sqlite';
import {
  clearActiveWorkoutSnapshot, getActiveWorkoutSnapshot, hydrateActiveWorkoutSnapshot, replaceActiveWorkoutData,
  setActiveWorkoutSnapshot, startActiveWorkout,
} from './activeWorkoutStore';

const rows = vi.hoisted(() => new Map<string, Map<string, string>>());

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(async (name: string) => {
    const settings = rows.get(name) ?? new Map<string, string>();
    rows.set(name, settings);
    return {
      databasePath: name,
      execAsync: vi.fn(),
      getFirstAsync: vi.fn(async (_sql: string, id: string) => {
        const data = settings.get(id);
        return data ? { data } : null;
      }),
      runAsync: vi.fn(async (sql: string, id: string, data: string) => {
        if (sql.startsWith('DELETE')) settings.delete(id);
        else settings.set(id, data);
      }),
    };
  }),
}));
vi.mock('../db/migrations', () => ({ migrateDatabase: vi.fn() }));
vi.mock('../db/snapshots', () => ({ preserveLegacyDatabase: vi.fn(), markDatabaseDirty: vi.fn() }));

const draft = (title: string) => ({
  title, durationMinutes: '', notes: '', isBenchmarkAttempt: false, exercises: [],
});

beforeEach(async () => {
  vi.useFakeTimers();
  await setActiveDatabase(MAIN_DB_NAME, async () => {
    rows.forEach(settings => settings.clear());
    return true;
  });
});

afterEach(() => vi.useRealTimers());

it('isolates a pending main draft and its timer on main → demo → main', async () => {
  startActiveWorkout(draft('Main sentinel'), '2027-01-02');
  const restUntil = Date.now() + 90_000;
  setActiveWorkoutSnapshot(previous => ({ ...previous, restUntil }));

  await setActiveDatabase(DEMO_DB_NAME);
  expect((await hydrateActiveWorkoutSnapshot()).workoutDraft).toBeNull();
  await vi.advanceTimersByTimeAsync(200);
  expect(rows.get(DEMO_DB_NAME)?.has('activeWorkoutDraft')).toBe(false);

  await setActiveDatabase(MAIN_DB_NAME);
  expect(await hydrateActiveWorkoutSnapshot()).toMatchObject({
    workoutDraft: { title: 'Main sentinel' }, restUntil,
  });
});

it('invalidates cached screens and the workout when the same demo file is reseeded', async () => {
  await setActiveDatabase(DEMO_DB_NAME);
  const changed = vi.fn();
  const unsubscribe = subscribeToDatabaseChanges(changed);
  try {
    startActiveWorkout(draft('Persona A sentinel'), '2027-01-02');
    await setActiveDatabase(DEMO_DB_NAME, async () => {
      rows.get(DEMO_DB_NAME)?.clear();
      return true;
    });
    expect(changed).toHaveBeenCalledOnce();
    expect(getActiveWorkoutSnapshot().workoutDraft).toBeNull();
    await vi.advanceTimersByTimeAsync(200);
    expect(rows.get(DEMO_DB_NAME)?.has('activeWorkoutDraft')).toBe(false);
  } finally {
    unsubscribe();
  }
});

it('keeps the draft and generation when persona reseeding fails', async () => {
  await setActiveDatabase(DEMO_DB_NAME);
  const context = getDatabaseContext();
  startActiveWorkout(draft('Existing demo sentinel'), '2027-01-02');

  await expect(setActiveDatabase(DEMO_DB_NAME, async () => {
    throw new Error('Seed failed');
  })).rejects.toThrow('Seed failed');
  expect(getDatabaseContext()).toBe(context);
  expect(getActiveWorkoutSnapshot().workoutDraft?.title).toBe('Existing demo sentinel');
  await vi.advanceTimersByTimeAsync(200);
  expect(rows.get(DEMO_DB_NAME)?.get('activeWorkoutDraft')).toContain('Existing demo sentinel');
});

it('rejects stale edit, discard and finish callbacks after returning to the same database file', async () => {
  const oldContext = getDatabaseContext();
  startActiveWorkout(draft('Original main sentinel'), '2027-01-02');
  await setActiveDatabase(DEMO_DB_NAME);
  await setActiveDatabase(MAIN_DB_NAME);
  await hydrateActiveWorkoutSnapshot();

  startActiveWorkout(draft('Current main sentinel'), '2027-01-02');
  const staleEdit = vi.fn();
  setActiveWorkoutSnapshot(staleEdit, oldContext);
  clearActiveWorkoutSnapshot(oldContext);
  const staleSave = vi.fn();
  await expect(replaceActiveWorkoutData(staleSave, 'finish', oldContext)).rejects.toThrow('active data changed');
  expect(staleEdit).not.toHaveBeenCalled();
  expect(staleSave).not.toHaveBeenCalled();
  expect(getActiveWorkoutSnapshot().workoutDraft?.title).toBe('Current main sentinel');
});

it('ignores a late hydration result from the previous persona', async () => {
  const db = await setActiveDatabase(DEMO_DB_NAME);
  let finishRead!: (row: { data: string }) => void;
  const read = vi.spyOn(db, 'getFirstAsync').mockImplementationOnce(() => new Promise(resolve => {
    finishRead = resolve;
  }));
  try {
    const oldLoad = hydrateActiveWorkoutSnapshot();
    await vi.advanceTimersByTimeAsync(0);
    expect(read).toHaveBeenCalled();
    await setActiveDatabase(DEMO_DB_NAME, async () => true);
    startActiveWorkout(draft('New persona sentinel'), '2027-01-02');
    finishRead({ data: JSON.stringify({ value: { workoutDraft: draft('Old persona sentinel') } }) });
    expect((await oldLoad).workoutDraft).toBeNull();
    expect(getActiveWorkoutSnapshot().workoutDraft?.title).toBe('New persona sentinel');
  } finally {
    read.mockRestore();
  }
});

it('serializes a finish with a database switch and calls the save once in the original database', async () => {
  const db = await getDatabase();
  startActiveWorkout(draft('Main sentinel'), '2027-01-02');
  const save = vi.fn(async () => {
    expect(await getDatabase()).toBe(db);
    rows.get(MAIN_DB_NAME)?.set('workout-log', 'Main sentinel');
  });
  const finishing = replaceActiveWorkoutData(save, 'finish');
  const duplicate = replaceActiveWorkoutData(save, 'finish');
  const switched = setActiveDatabase(DEMO_DB_NAME);

  await finishing;
  await expect(duplicate).rejects.toThrow('workout draft changed');
  await switched;
  expect(save).toHaveBeenCalledOnce();
  expect(rows.get(MAIN_DB_NAME)?.get('workout-log')).toBe('Main sentinel');
  expect(rows.get(DEMO_DB_NAME)?.has('workout-log')).toBe(false);
});

it('checkpoints the outgoing draft and publishes restored content in a new generation', async () => {
  const oldContext = getDatabaseContext();
  startActiveWorkout(draft('Before restore sentinel'), '2027-01-02');
  const restored = { workoutDraft: draft('Backup sentinel'), activeSince: 100, date: '2026-12-20' };
  await replaceActiveWorkoutData(async () => {
    const settings = rows.get(MAIN_DB_NAME)!;
    expect(settings.get('activeWorkoutDraft')).toContain('Before restore sentinel');
    settings.set('activeWorkoutDraft', JSON.stringify({ value: restored }));
  }, 'restore', oldContext);

  expect(getDatabaseContext()).not.toBe(oldContext);
  expect(getActiveWorkoutSnapshot()).toMatchObject(restored);
  await vi.advanceTimersByTimeAsync(200);
  expect(rows.get(MAIN_DB_NAME)?.get('activeWorkoutDraft')).toContain('Backup sentinel');
});

it('hydrates the main draft after a simulated process restart with demo active', async () => {
  startActiveWorkout(draft('Main restart sentinel'), '2027-01-02');
  await setActiveDatabase(DEMO_DB_NAME);
  startActiveWorkout(draft('Demo restart sentinel'), '2027-01-02');
  await vi.advanceTimersByTimeAsync(200);

  vi.resetModules();
  const restarted = await import('./activeWorkoutStore');
  expect((await restarted.hydrateActiveWorkoutSnapshot()).workoutDraft?.title).toBe('Main restart sentinel');
});
