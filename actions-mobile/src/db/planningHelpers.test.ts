import { describe, expect, it, vi } from 'vitest';
import { getExerciseLibrary } from './bodyTracking';
import { activeObservations, observationSourceLabel, type GoalObservation } from './goalPlanning';
import { isRoutineEligible, routineScheduleMeta, routineWindowLabel, type Routine } from './routinePlanning';

vi.mock('./sqlite', () => ({
  getDatabase: vi.fn(),
  markSnapshotDirty: vi.fn(),
  SQLiteRepository: class {},
}));
vi.mock('./launchRepositories', () => ({
  goalsRepository: { readAll: vi.fn() },
  habitsRepository: { readAll: vi.fn() },
  relationsRepository: { write: vi.fn(), remove: vi.fn() },
  settingsRepository: { getById: vi.fn(), create: vi.fn() },
  gymSessionsRepository: { read: vi.fn() },
  logsRepository: { read: vi.fn() },
  factsRepository: { read: vi.fn() },
}));
vi.mock('../core/dataEvents', () => ({ notifyActivityChanged: vi.fn() }));

describe('goal observation helpers', () => {
  const base: GoalObservation[] = [
    { id: 'o1', goalId: 'g1', localDate: '2026-12-01', recordedAt: '2026-12-01T10:00:00Z', text: 'Typo', value: 500, unit: 'kg', source: 'self_reported' },
    { id: 'o2', goalId: 'g1', localDate: '2026-12-01', recordedAt: '2026-12-01T10:05:00Z', text: 'Fixed', value: 50, unit: 'kg', source: 'self_reported', correctionOf: 'o1', editedAt: '2026-12-01T10:05:00Z' },
    { id: 'o3', goalId: 'g1', localDate: '2026-12-02', recordedAt: '2026-12-02T10:00:00Z', text: 'Removed', retracted: true },
    { id: 'o4', goalId: 'g1', localDate: '2026-12-03', recordedAt: '2026-12-03T10:00:00Z', text: 'Run', source: 'workout_link' },
  ];

  it('hides retracted and superseded observations while keeping corrections', () => {
    expect(activeObservations(base).map(item => item.id)).toEqual(['o2', 'o4']);
  });

  it('formats source and edited labels accurately', () => {
    expect(observationSourceLabel(base[0]!)).toBe('Self-reported');
    expect(observationSourceLabel(base[1]!)).toBe('Self-reported · Edited');
    expect(observationSourceLabel(base[3]!)).toBe('Workout link');
  });
});

describe('routine time windows and weekly quota', () => {
  const routine: Routine = {
    id: 'r1',
    title: 'Lift',
    actionIds: ['a1'],
    status: 'active',
    timeWindow: 'custom',
    customWindowLabel: 'After work',
    weeklyQuota: 3,
    frequency: { type: 'custom', days: [1] },
  };

  it('formats window and quota labels', () => {
    expect(routineWindowLabel({ timeWindow: 'morning' })).toBe('Morning');
    expect(routineWindowLabel(routine)).toBe('After work');
    expect(routineScheduleMeta(routine)).toBe('After work · 3× / week');
  });

  it('treats weekly-quota routines as eligible on any day while active', () => {
    expect(isRoutineEligible(routine, 4)).toBe(true);
    expect(isRoutineEligible({ ...routine, status: 'paused' }, 4)).toBe(false);
    expect(isRoutineEligible({ ...routine, weeklyQuota: undefined }, 4)).toBe(false);
    expect(isRoutineEligible({ ...routine, weeklyQuota: undefined }, 1)).toBe(true);
  });
});

describe('exercise alias search', () => {
  it('matches gym slang and abbreviations offline', () => {
    expect(getExerciseLibrary('rdl')).toContain('Romanian deadlift');
    expect(getExerciseLibrary('ohp')).toContain('Overhead press');
    expect(getExerciseLibrary('lat pull')).toContain('Lat pulldown');
    expect(getExerciseLibrary('pushup')).toContain('Push-up');
  });
});
