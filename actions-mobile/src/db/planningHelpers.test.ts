import { describe, expect, it, vi } from 'vitest';
import { summarizeOutcome } from '../core/planReview';
import { getExerciseLibrary } from './bodyTracking';
import { activeObservations, observationSourceLabel, type GoalObservation } from './goalPlanning';
import { isRoutineEligible, reviseRoutine, routineScheduleMeta, routineWeekProgress, routineWindowLabel, routineWindowRank, type Routine } from './routinePlanning';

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

  it('keeps an entire correction chain hidden after the latest value is retracted', () => {
    const secondEdit = { ...base[1]!, id: 'o5', value: 55, correctionOf: 'o2', retracted: true };
    const older = { ...base[0]!, id: 'older', value: 45, localDate: '2026-11-28' };
    const current = activeObservations([...base, secondEdit, older]);
    expect(current.map(item => item.id)).toEqual(['o4', 'older']);
    expect(summarizeOutcome({ unit: 'kg', baseline: 40 }, current)).toEqual({ value: 45, change: 5 });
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

  it('counts unique completed days using the steps then in force, excluding rest and other weeks', () => {
    const original = { ...routine, actionIds: ['a1', 'optional'], optionalActionIds: ['optional'] };
    const revised = reviseRoutine({ ...original, actionIds: ['a2'] }, original, '2026-12-02');
    const completed = (scheduledFor: string, habitId: string) => ({ scheduledFor, habitId, status: 'completed' });
    const rows = [
      completed('2026-11-29', 'a1'), completed('2026-11-30', 'a1'), completed('2026-11-30', 'a1'),
      completed('2026-12-01', 'a1'), completed('2026-12-02', 'a1'), completed('2026-12-03', 'a2'),
      { scheduledFor: '2026-12-04', habitId: 'a2', status: 'excused' },
      completed('2026-12-05', 'a2'),
    ];
    expect(routineWeekProgress(revised, rows, '2026-12-04', new Set(['2026-12-01']))).toEqual({ completed: 2, target: 3 });
    expect(routineWeekProgress(revised, rows, '2026-12-07', new Set())).toEqual({ completed: 0, target: 3 });
  });

  it('prioritizes current windows, including custom windows across midnight', () => {
    const overnight = { ...routine, windowStart: '22:00', windowEnd: '03:00' };
    expect(routineWindowRank(overnight, '23:00')).toBe(0);
    expect(routineWindowRank(overnight, '02:59')).toBe(0);
    expect(routineWindowRank(overnight, '03:00')).toBeGreaterThan(routineWindowRank(routine, '03:00'));
    expect(routineWindowRank({ ...routine, timeWindow: 'morning' }, '12:00')).toBeGreaterThan(0);
  });
});

describe('exercise alias search', () => {
  it('matches gym slang and abbreviations offline', () => {
    expect(getExerciseLibrary('rdl')).toContain('Romanian deadlift');
    expect(getExerciseLibrary('ohp')).toContain('Overhead press');
    expect(getExerciseLibrary('lat pull')).toContain('Lat pulldown');
    expect(getExerciseLibrary('pushup')).toContain('Push-up');
    expect(getExerciseLibrary('romnaian')[0]).toBe('Romanian deadlift');
    expect(getExerciseLibrary('bady')[0]).toBe('Badminton');
    expect(getExerciseLibrary('tt')[0]).toBe('Table tennis');
  });
});
