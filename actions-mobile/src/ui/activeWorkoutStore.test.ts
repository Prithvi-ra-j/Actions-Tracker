import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearActiveWorkoutSnapshot,
  getActiveWorkoutSnapshot,
  replaceActiveWorkoutData,
  setActiveWorkoutSnapshot,
  startActiveWorkout,
} from './activeWorkoutStore';

const mockSettings = vi.hoisted(() => ({
  read: vi.fn(),
  write: vi.fn().mockResolvedValue(undefined),
  remove: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(async (name: string) => ({ databasePath: name, execAsync: vi.fn() })),
}));
vi.mock('../db/migrations', () => ({ migrateDatabase: vi.fn() }));
vi.mock('../db/snapshots', () => ({ preserveLegacyDatabase: vi.fn(), markDatabaseDirty: vi.fn() }));

vi.mock('../db/launchRepositories', () => ({
  settingsRepository: mockSettings,
}));

describe('activeWorkoutStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearActiveWorkoutSnapshot();
  });

  it('starts and retains an active workout snapshot across consumers', () => {
    const startedAt = startActiveWorkout({
      title: 'Push day',
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [],
    }, '2026-12-24');

    const snapshot = getActiveWorkoutSnapshot();
    expect(snapshot.activeSince).toBe(startedAt);
    expect(snapshot.date).toBe('2026-12-24');
    expect(snapshot.workoutDraft?.title).toBe('Push day');
    expect(snapshot.restUntil).toBeNull();
  });

  it('preserves absolute restUntil timestamps and clears cleanly', () => {
    startActiveWorkout({
      title: 'Leg day',
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [],
    }, '2026-12-24');
    const restEnds = Date.now() + 90_000;
    setActiveWorkoutSnapshot(prev => ({ ...prev, restUntil: restEnds }));
    expect(getActiveWorkoutSnapshot().restUntil).toBe(restEnds);

    clearActiveWorkoutSnapshot();
    expect(getActiveWorkoutSnapshot().workoutDraft).toBeNull();
    expect(getActiveWorkoutSnapshot().activeSince).toBeNull();
    expect(getActiveWorkoutSnapshot().restUntil).toBeNull();
  });

  it('cancels a pending draft write before erase and allows a new draft afterward', async () => {
    vi.useFakeTimers();
    try {
      const draft = { title: 'Push day', durationMinutes: '', notes: '', isBenchmarkAttempt: false, exercises: [] };
      startActiveWorkout(draft, '2026-12-24');
      await replaceActiveWorkoutData(async () => { await vi.advanceTimersByTimeAsync(200); }, 'erase');
      expect(mockSettings.write).not.toHaveBeenCalled();
      expect(getActiveWorkoutSnapshot().workoutDraft).toBeNull();
      startActiveWorkout(draft, '2026-12-25');
      await vi.advanceTimersByTimeAsync(200);
      expect(mockSettings.write).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits for an in-flight draft write before erasing memory and storage', async () => {
    vi.useFakeTimers();
    try {
      let resolveWrite!: () => void;
      mockSettings.write.mockImplementationOnce(() => new Promise<void>(resolve => { resolveWrite = resolve; }));
      const draft = { title: 'Pull day', durationMinutes: '', notes: '', isBenchmarkAttempt: false, exercises: [] };
      startActiveWorkout(draft, '2026-12-24');
      await vi.advanceTimersByTimeAsync(200);
      expect(mockSettings.write).toHaveBeenCalledOnce();

      const operation = vi.fn().mockResolvedValue(undefined);
      const erasePromise = replaceActiveWorkoutData(operation, 'erase');
      expect(operation).not.toHaveBeenCalled();

      resolveWrite();
      await erasePromise;
      expect(operation).toHaveBeenCalledOnce();
      expect(getActiveWorkoutSnapshot().workoutDraft).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('replaces memory on restore and preserves draft when finishing fails', async () => {
    const draft = { title: 'Current', durationMinutes: '', notes: '', isBenchmarkAttempt: false, exercises: [] };
    startActiveWorkout(draft, '2026-12-24');

    await expect(replaceActiveWorkoutData(async () => { throw new Error('disk full'); }, 'finish')).rejects.toThrow('disk full');
    expect(getActiveWorkoutSnapshot().workoutDraft?.title).toBe('Current');

    const restoredDraft = { title: 'Restored', durationMinutes: '20', notes: '', isBenchmarkAttempt: false, exercises: [] };
    mockSettings.read.mockResolvedValueOnce({ value: { workoutDraft: restoredDraft, activeSince: 100, restUntil: null, date: '2026-12-20' } });
    await replaceActiveWorkoutData(async () => undefined, 'restore');
    expect(getActiveWorkoutSnapshot().workoutDraft?.title).toBe('Restored');

    mockSettings.read.mockResolvedValueOnce(null);
    await replaceActiveWorkoutData(async () => undefined, 'restore');
    expect(getActiveWorkoutSnapshot().workoutDraft).toBeNull();
  });
});
