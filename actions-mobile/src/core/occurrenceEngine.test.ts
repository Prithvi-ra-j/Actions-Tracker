import { describe, expect, it } from 'vitest';
import { createOccurrenceRecord, getGraceState, isHabitDue } from './occurrenceEngine';

describe('occurrenceEngine', () => {
  it('only schedules weekly habits on configured weekdays', () => {
    expect(isHabitDue({ type: 'weekly', days: [1, 3, 5] }, 3)).toBe(true);
    expect(isHabitDue({ type: 'weekly', days: [1, 3, 5] }, 2)).toBe(false);
  });

  it('keeps gaps neutral for one and two days', () => {
    expect(getGraceState('2026-12-04', '2026-12-05').state).toBe('grace_day_one');
    expect(getGraceState('2026-12-03', '2026-12-05').state).toBe('grace_day_two');
  });

  it('creates an idempotent occurrence record', () => {
    expect(createOccurrenceRecord({
      habitId: 'habit-1',
      scheduledFor: '2026-12-05',
      status: 'expected',
    })).toMatchObject({
      id: 'occ_habit-1_2026-12-05',
      habitId: 'habit-1',
      scheduledFor: '2026-12-05',
      status: 'expected',
    });
  });
});
