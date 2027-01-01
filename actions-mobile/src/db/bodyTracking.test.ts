import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getExerciseLibrary, getFoodSuggestions, loadBodyTrackingSettings, normalizeExerciseEntry, saveBodyWellnessEntry, saveWorkoutEntry, updateWorkoutEntry, validatePlan } from './bodyTracking';

const getDatabaseMock = vi.hoisted(() => vi.fn());
const settingsRepositoryMock = vi.hoisted(() => ({ getById: vi.fn(), create: vi.fn(), read: vi.fn(), remove: vi.fn() }));
const gymSessionsRepositoryMock = vi.hoisted(() => ({ read: vi.fn() }));
const logsRepositoryMock = vi.hoisted(() => ({ read: vi.fn() }));
const factsRepositoryMock = vi.hoisted(() => ({ read: vi.fn() }));

vi.mock('./sqlite', () => ({ getDatabase: getDatabaseMock, markSnapshotDirty: vi.fn() }));
vi.mock('./launchRepositories', () => ({
  settingsRepository: settingsRepositoryMock,
  gymSessionsRepository: gymSessionsRepositoryMock,
  logsRepository: logsRepositoryMock,
  factsRepository: factsRepositoryMock,
}));
vi.mock('../core/dataEvents', () => ({ notifyActivityChanged: vi.fn() }));

describe('body workout tracking', () => {
  beforeEach(() => {
    getDatabaseMock.mockReset();
    gymSessionsRepositoryMock.read.mockReset();
    logsRepositoryMock.read.mockReset();
    factsRepositoryMock.read.mockReset();
  });

  it('upgrades legacy aggregate exercise records into per-set rows', () => {
    expect(normalizeExerciseEntry({ name: 'Squat', sets: 3, reps: 8, weight: 40 })).toEqual({
      name: 'Squat',
      kind: 'strength',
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

  it('recognizes bodyweight and cardio entries and removes irrelevant load values', () => {
    expect(normalizeExerciseEntry({ name: 'Plank', sets: 3, reps: 10, weight: 20 })).toMatchObject({
      kind: 'bodyweight',
      weight: 0,
      setRows: [{ weight: 0 }, { weight: 0 }, { weight: 0 }],
    });
    expect(normalizeExerciseEntry({ name: 'Easy jog', sets: 3, reps: 10, weight: 20 })).toMatchObject({
      kind: 'cardio',
      sets: 0,
      reps: 0,
      weight: 0,
      setRows: [],
    });
    expect(normalizeExerciseEntry({ name: 'Outdoor cycling', sets: 3, reps: 10, weight: 20 }).kind).toBe('cardio');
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
    expect(options[0]).toBe('Cable row');
    expect(options).toContain('One-arm dumbbell row');
    expect(options).toContain('Seated cable row');
    expect(options).toContain('Renegade row');
    expect(options).toContain('Indoor rowing');
    expect(options.length).toBeLessThanOrEqual(12);
  });

  it('searches an expanded movement library and caps the unfiltered picker list', () => {
    expect(getExerciseLibrary('bulgarian')).toEqual(['Bulgarian split squat']);
    expect(getExerciseLibrary()).toHaveLength(12);
  });

  it('reuses nutrition values from recent and saved foods without inventing curated values', () => {
    const recent = [{
      title: 'Oats', meal: 'Breakfast' as const, serving: '50 g',
      calories: 190, protein: 7, carbs: 33, fat: 4, fiber: 5, sodium: 2,
    }];
    const saved = [{
      title: 'Paneer bowl', meal: 'Lunch' as const, serving: '1 bowl',
      calories: 420, protein: 28, carbs: 34, fat: 20, fiber: 6, sodium: 410,
    }];

    expect(getFoodSuggestions('oat', recent, saved)).toEqual([{
      title: 'Oats',
      serving: '50 g',
      meal: 'Breakfast',
      source: 'recent',
      nutrition: { calories: 190, protein: 7, carbs: 33, fat: 4, fiber: 5, sodium: 2 },
    }]);
    expect(getFoodSuggestions('paneer', recent, saved)[0]).toMatchObject({
      title: 'Paneer bowl',
      source: 'saved',
      nutrition: { calories: 420, protein: 28 },
    });
    expect(getFoodSuggestions('banana', recent, saved)[0]).toEqual({
      title: 'Banana',
      serving: '',
      source: 'curated',
    });
    expect(getFoodSuggestions('kela', recent, saved)[0]?.title).toBe('Banana');
    expect(getFoodSuggestions('anda', recent, saved)[0]?.title).toBe('Egg / anda');
    expect(getFoodSuggestions('dahi', recent, saved)[0]?.title).toBe('Curd / dahi');
    expect(getFoodSuggestions('daih', recent, saved)[0]?.title).toBe('Curd / dahi');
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

  it('saves cardio time and distance without strength-only fields', async () => {
    const runAsync = vi.fn().mockResolvedValue({ changes: 1 });
    getDatabaseMock.mockResolvedValue({
      withExclusiveTransactionAsync: vi.fn(async callback => callback({ runAsync })),
    });

    const session = await saveWorkoutEntry({
      date: '2026-12-12',
      title: 'Run',
      durationMinutes: 25,
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [{ name: 'Easy jog', kind: 'cardio', sets: '', reps: '', weight: '', durationMinutes: 25, distanceKm: 3 }],
    });

    expect(session.exercises[0]).toMatchObject({
      name: 'Easy jog',
      kind: 'cardio',
      sets: 0,
      weight: 0,
      durationMinutes: 25,
      distanceKm: 3,
    });
    expect(JSON.parse(String(runAsync.mock.calls[0]?.[4])).exercises[0].weight).toBe(0);
  });

  it('saves timed bodyweight exercises without a load', async () => {
    const runAsync = vi.fn().mockResolvedValue({ changes: 1 });
    getDatabaseMock.mockResolvedValue({
      withExclusiveTransactionAsync: vi.fn(async callback => callback({ runAsync })),
    });

    const session = await saveWorkoutEntry({
      date: '2026-12-12',
      title: 'Core',
      durationMinutes: 10,
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [{
        name: 'Plank',
        kind: 'bodyweight',
        sets: 3,
        reps: '',
        weight: '',
        holdSeconds: 30,
        setRows: [{ reps: '', weight: '' }, { reps: '', weight: '' }, { reps: '', weight: '' }],
      }],
    });

    expect(session.exercises[0]).toMatchObject({
      kind: 'bodyweight',
      weight: 0,
      holdSeconds: 30,
      setRows: [{ reps: 0, weight: 0 }, { reps: 0, weight: 0 }, { reps: 0, weight: 0 }],
    });
  });

  it('updates a saved workout and its linked records without adding a second session', async () => {
    const existing = {
      id: 'workout_existing',
      date: '2026-12-12',
      axis: 'body',
      title: 'Old workout',
      exercises: [],
      durationMinutes: 20,
      notes: '',
      isBenchmarkAttempt: false,
      supportingFactIds: ['workout_existing_fact'],
      createdAt: '2026-12-12T10:00:00.000Z',
    };
    gymSessionsRepositoryMock.read.mockResolvedValueOnce(existing);
    logsRepositoryMock.read.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'workout_existing_log', createdAt: existing.createdAt });
    factsRepositoryMock.read.mockResolvedValueOnce({ id: 'workout_existing_fact', recordedAt: existing.createdAt });
    const runAsync = vi.fn().mockResolvedValue({ changes: 1 });
    getDatabaseMock.mockResolvedValue({
      withExclusiveTransactionAsync: vi.fn(async callback => callback({ runAsync })),
    });

    const session = await updateWorkoutEntry('workout_existing', {
      date: existing.date,
      title: 'Easy run',
      durationMinutes: 25,
      notes: 'Updated notes',
      isBenchmarkAttempt: false,
      exercises: [{ name: 'Easy jog', kind: 'cardio', sets: '', reps: '', weight: '', durationMinutes: 25, distanceKm: 3 }],
    });

    expect(session).toMatchObject({ id: existing.id, title: 'Easy run', createdAt: existing.createdAt });
    expect(session.exercises[0]).toMatchObject({ kind: 'cardio', distanceKm: 3 });
    expect(runAsync).toHaveBeenCalledTimes(3);
    expect(String(runAsync.mock.calls[0]?.[0])).toContain('UPDATE gymSessions');
    expect(String(runAsync.mock.calls[1]?.[0])).toContain('ON CONFLICT(id) DO UPDATE');
    expect(String(runAsync.mock.calls[2]?.[0])).toContain('ON CONFLICT(id) DO UPDATE');
  });

  it('stores optional water and sleep logs with bounded input', async () => {
    const runAsync = vi.fn().mockResolvedValue({ changes: 1 });
    getDatabaseMock.mockResolvedValue({ runAsync });

    const water = await saveBodyWellnessEntry({ date: '2026-12-12', type: 'water', amount: '250' });
    expect(water).toMatchObject({ type: 'water', amount: 250, unit: 'ml' });
    expect(runAsync).toHaveBeenCalledOnce();
    await expect(saveBodyWellnessEntry({ date: '2026-12-12', type: 'sleep', amount: 25 })).rejects.toThrow('24 hours or less');
  });

  it('validates both legacy string plans and rich structured cardio/rest weekly plans', () => {
    const legacy = {
      days: Array.from({ length: 7 }, (_, weekday) => ({
        weekday,
        focus: weekday === 6 ? 'Longer cardio' : '',
        exercises: weekday === 6 ? ['Running'] : [],
      })),
    };
    const parsedLegacy = validatePlan(legacy);
    expect(parsedLegacy.days[6]?.items?.[0]).toMatchObject({ name: 'Running', kind: 'cardio' });
    expect(parsedLegacy.days[6]?.exercises).toEqual(['Running']);

    const rich = {
      days: Array.from({ length: 7 }, (_, weekday) => weekday === 0
        ? { weekday, focus: 'Rest day', isRest: true, exercises: [], items: [] }
        : weekday === 6
          ? { weekday, focus: 'Push + Run', isRest: false, exercises: [], items: [{ name: 'Running', kind: 'cardio', distanceKm: 5, durationMinutes: 32 }, { name: 'Push-up', kind: 'bodyweight', sets: 3, reps: 15 }] }
          : { weekday, focus: '', isRest: false, exercises: [], items: [] }),
    };
    const parsedRich = validatePlan(rich);
    expect(parsedRich.days[0]?.isRest).toBe(true);
    expect(parsedRich.days[6]?.items?.[0]).toMatchObject({ name: 'Running', kind: 'cardio', distanceKm: 5, durationMinutes: 32 });
    expect(parsedRich.days[6]?.exercises).toEqual(['Running', 'Push-up']);
  });

  it('removes activeWorkoutDraft inside the same transaction when finishing a workout', async () => {
    const runAsync = vi.fn().mockResolvedValue({ changes: 1 });
    const transaction = { runAsync };
    getDatabaseMock.mockResolvedValue({
      withExclusiveTransactionAsync: vi.fn(async (callback: (tx: typeof transaction) => Promise<void>) => callback(transaction)),
    });
    settingsRepositoryMock.remove.mockResolvedValueOnce(undefined);

    await saveWorkoutEntry({
      date: '2026-12-12',
      title: 'Push day',
      durationMinutes: 30,
      notes: '',
      isBenchmarkAttempt: false,
      exercises: [{ name: 'Push-up', kind: 'bodyweight', sets: 2, reps: 10, weight: 0 }],
    }, { finishActiveDraft: true });

    expect(settingsRepositoryMock.remove).toHaveBeenCalledWith(transaction, 'activeWorkoutDraft');
  });

  it('preserves saved meals with partial nutrition values and rejects meals with no nutrition values', async () => {
    getDatabaseMock.mockResolvedValue({});
    settingsRepositoryMock.read.mockImplementation(async (_db, key: string) => key === 'bodySavedMeals'
      ? {
        value: [
          { title: 'Oats', meal: 'Breakfast', serving: '100 g', calories: 180, fat: 0 },
          { title: 'Empty', meal: 'Snack', serving: '1 item' },
          { title: 'Bad', meal: 'Lunch', serving: '100 g', calories: 100, protein: -5 },
        ],
      }
      : undefined);

    const settings = await loadBodyTrackingSettings();
    expect(settings.savedMeals).toEqual([
      { title: 'Oats', meal: 'Breakfast', serving: '100 g', calories: 180, fat: 0 },
    ]);
  });
});
