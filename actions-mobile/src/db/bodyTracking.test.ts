import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getExerciseLibrary, normalizeExerciseEntry, saveBodyWellnessEntry, saveWorkoutEntry } from './bodyTracking';

const getDatabaseMock = vi.hoisted(() => vi.fn());

vi.mock('./sqlite', () => ({ getDatabase: getDatabaseMock }));
vi.mock('./launchRepositories', () => ({ settingsRepository: { getById: vi.fn(), create: vi.fn() } }));
vi.mock('../core/dataEvents', () => ({ notifyActivityChanged: vi.fn() }));

describe('body workout tracking', () => {
  beforeEach(() => getDatabaseMock.mockReset());

  it('upgrades legacy aggregate exercise records into per-set rows', () => {
    expect(normalizeExerciseEntry({ name: 'Squat', sets: 3, reps: 8, weight: 40 })).toEqual({
      name: 'Squat',
      sets: 3,
      reps: 8,
      weight: 40,
      setRows: [
        { reps: 8, weight: 40 },
        { reps: 8, weight: 40 },
        { reps: 8, weight: 40 },
      ],
    });
  });

  it('preserves valid per-set values and fills incomplete legacy rows safely', () => {
    expect(normalizeExerciseEntry({
      name: 'Press', sets: 3, reps: 10, weight: 15,
      setRows: [{ reps: 8, weight: 20, completed: true }, { reps: 6, weight: 22.5 }],
    }).setRows).toEqual([
      { reps: 8, weight: 20, completed: true },
      { reps: 6, weight: 22.5 },
      { reps: 10, weight: 15 },
    ]);
  });

  it('offers recent and curated movements with case-insensitive search', () => {
    const options = getExerciseLibrary('row', ['Cable row', 'Cable row']);
    expect(options).toEqual(['Cable row', 'One-arm dumbbell row', 'Bent-over row']);
  });

  it('persists independent set values and rejects set-count mismatches', async () => {
    const runAsync = vi.fn().mockResolvedValue({ changes: 1 });
    const transaction = { runAsync };
    const database = {
      withExclusiveTransactionAsync: vi.fn(async (callback: (tx: typeof transaction) => Promise<void>) => callback(transaction)),
    };
    getDatabaseMock.mockResolvedValue(database);

    const session = await saveWorkoutEntry({
      date: '2026-12-12',
      title: 'Strength',
      durationMinutes: 30,
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [{
        name: 'Squat',
        sets: 2,
        reps: 10,
        weight: 20,
        setRows: [{ reps: 10, weight: 20 }, { reps: 8, weight: 25, completed: true }],
      }],
    });
    expect(session.exercises[0]?.setRows).toEqual([
      { reps: 10, weight: 20 },
      { reps: 8, weight: 25, completed: true },
    ]);
    const storedSession = JSON.parse(String(runAsync.mock.calls[0]?.[4])) as typeof session;
    expect(storedSession.exercises[0]?.setRows?.[1]).toEqual({ reps: 8, weight: 25, completed: true });

    await expect(saveWorkoutEntry({
      date: '2026-12-12',
      title: '',
      durationMinutes: '',
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [{ name: 'Squat', sets: 2, reps: 8, weight: 0, setRows: [{ reps: 8, weight: 0 }] }],
    })).rejects.toThrow('needs one entry for each set');
  });

  it('stores optional water and sleep logs with bounded input', async () => {
    const runAsync = vi.fn().mockResolvedValue({ changes: 1 });
    getDatabaseMock.mockResolvedValue({ runAsync });

    const water = await saveBodyWellnessEntry({ date: '2026-12-12', type: 'water', amount: '250' });
    expect(water).toMatchObject({ type: 'water', amount: 250, unit: 'ml' });
    expect(runAsync).toHaveBeenCalledOnce();
    await expect(saveBodyWellnessEntry({ date: '2026-12-12', type: 'sleep', amount: 25 })).rejects.toThrow('24 hours or less');
  });
});
