import { describe, expect, it } from 'vitest';
import { completeOccurrence, createOccurrenceRecord, getGraceState, isHabitDue, summarizeToday } from './occurrenceEngine';
import { isDateEligible } from './calibration';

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

  it('excludes rest days and calibration pauses', () => {
    expect(isDateEligible({}, '2026-12-05', new Set(['2026-12-05']))).toBe(false);
    expect(isDateEligible({ pauses: [{ start: '2026-12-01', end: '2026-12-31' }] }, '2026-12-05', new Set())).toBe(false);
  });

  it('excludes unscheduled and excused habits from today\'s completion count', () => {
    expect(summarizeToday(['completed', null, 'excused'])).toEqual({ completed: 1, scheduled: 1, allDone: true });
    expect(summarizeToday(['excused', null])).toEqual({ completed: 0, scheduled: 0, allDone: false });
    expect(summarizeToday(['completed', 'expected'])).toEqual({ completed: 1, scheduled: 2, allDone: false });
  });

  it('records tiny completion and preserves prior attribution for undo', () => {
    const previous = { id: 'occ-1', status: 'expected', attribution: { primary: 'body' } };
    const completed = completeOccurrence(previous, { primary: 'knowledge' }, 'tiny', 'One page', '2026-12-09T12:00:00Z');
    expect(completed).toMatchObject({ status: 'completed', completionVersion: 'tiny', completionVersionText: 'One page', attribution: { primary: 'body' } });
    expect(previous).toEqual({ id: 'occ-1', status: 'expected', attribution: { primary: 'body' } });
  });
});
