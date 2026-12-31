import { describe, expect, it } from 'vitest';
import {
  completeOccurrence,
  createOccurrenceRecord,
  findMatchingHabitsForQuickLog,
  getGraceState,
  isHabitDue,
  isActionDue,
  isWithinGraceWindow,
  previewRecurringDates,
  settlePastOccurrences,
  summarizeHabitWindow,
  summarizeToday,
  uncompleteOccurrence,
} from './occurrenceEngine';
import { isDateEligible } from './calibration';

describe('occurrenceEngine', () => {
  it('only schedules weekly habits on configured weekdays', () => {
    expect(isHabitDue({ type: 'weekly', days: [1, 3, 5] }, 3)).toBe(true);
    expect(isHabitDue({ type: 'weekly', days: [1, 3, 5] }, 2)).toBe(false);
  });

  it('previews the next three dates from the selected local start date', () => {
    expect(previewRecurringDates({ type: 'daily' }, '2026-12-31')).toEqual(['2026-12-31', '2027-01-01', '2027-01-02']);
    expect(previewRecurringDates({ type: 'weekly', days: [5] }, '2026-12-26')).toEqual(['2027-01-01', '2027-01-08', '2027-01-15']);
    expect(previewRecurringDates({ type: 'weekly', days: [] }, '2026-12-31')).toEqual([]);
  });

  it('keeps gaps neutral for one and two days', () => {
    expect(getGraceState('2026-12-04', '2026-12-05').state).toBe('grace_day_one');
    expect(getGraceState('2026-12-03', '2026-12-05').state).toBe('grace_day_two');
  });

  it('counts local calendar days across the spring and fall clock changes', () => {
    for (const [start, end] of [['2026-03-07', '2026-03-09'], ['2026-10-31', '2026-11-02']] as const) {
      expect(getGraceState(start, end)).toEqual({ daysLate: 2, state: 'grace_day_two' });
      expect(isWithinGraceWindow(start, end)).toBe(true);
      expect(isWithinGraceWindow(end, start)).toBe(false);
    }
  });

  it('schedules a one-off action only on the chosen local date', () => {
    const action = { oneOffDate: '2028-02-29' };
    expect(isActionDue(action, '2028-02-29')).toBe(true);
    expect(isActionDue(action, '2028-03-01')).toBe(false);
    expect(isActionDue(action, '2027-02-29')).toBe(false);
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

  it('reopens a completed occurrence cleanly without dropping attribution', () => {
    const completed = {
      id: 'occ-1',
      status: 'completed' as const,
      completedAt: '2026-12-09T12:00:00Z',
      completionVersion: 'tiny' as const,
      completionVersionText: 'One page',
      attribution: { primary: 'body' },
    };
    expect(uncompleteOccurrence(completed)).toEqual({
      id: 'occ-1',
      status: 'expected',
      completedAt: null,
      completionVersion: null,
      completionVersionText: null,
      attribution: { primary: 'body' },
    });
  });

  it('settles unticked days past the 2-day grace window without touching rest days or prior schedules', () => {
    const habits = [
      {
        id: 'daily',
        status: 'active' as const,
        frequency: { type: 'daily' as const },
        createdAt: '2026-12-10T08:00:00Z',
      },
      {
        id: 'gym',
        status: 'active' as const,
        frequency: { type: 'weekly' as const, days: [1, 3, 5] },
        createdAt: '2026-12-10T08:00:00Z',
        scheduleChangedAt: '2026-12-15',
      },
    ];
    const occurrences = [
      { id: 'occ_daily_2026-12-11', habitId: 'daily', scheduledFor: '2026-12-11', status: 'completed' as const },
      { id: 'occ_daily_2026-12-12', habitId: 'daily', scheduledFor: '2026-12-12', status: 'expected' as const },
      { id: 'occ_daily_2026-12-14', habitId: 'daily', scheduledFor: '2026-12-14', status: 'expected' as const },
      { id: 'occ_daily_2026-12-18', habitId: 'daily', scheduledFor: '2026-12-18', status: 'expected' as const }, // 2 days ago (in grace)
    ];
    const { updates, creates } = settlePastOccurrences({
      habits,
      occurrences,
      restDates: new Set(['2026-12-13']),
      today: '2026-12-20',
    });

    expect(updates).toEqual([
      expect.objectContaining({ id: 'occ_daily_2026-12-12', status: 'unknown' }),
      expect.objectContaining({ id: 'occ_daily_2026-12-14', status: 'unknown' }),
    ]);
    // Dec 13 is a rest day; Dec 18–20 are in the 2-day grace window; Dec 15 (Tue), 16 (Wed), 17 (Thu) are settled:
    expect(creates.filter(c => c.habitId === 'daily').map(c => c.scheduledFor).sort()).toEqual([
      '2026-12-10',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
    ]);
    // Only Wed Dec 16 is backfilled after the new schedule takes effect.
    expect(creates.filter(c => c.habitId === 'gym').map(c => c.scheduledFor)).toEqual(['2026-12-16']);
    expect(creates.every(item => item.status === 'unknown')).toBe(true);
  });

  it('summarizes 7 planned and 4 completed as 4/7 excluding rest days', () => {
    const dates = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'];
    const occs = [
      { scheduledFor: '2026-12-10', status: 'completed' as const },
      { scheduledFor: '2026-12-11', status: 'completed' as const },
      { scheduledFor: '2026-12-12', status: 'missed' as const },
      { scheduledFor: '2026-12-13', status: 'excused' as const },
      { scheduledFor: '2026-12-14', status: 'completed' as const },
      { scheduledFor: '2026-12-15', status: 'missed' as const },
      { scheduledFor: '2026-12-16', status: 'completed' as const },
      { scheduledFor: '2026-12-17', status: 'expected' as const },
    ];
    expect(summarizeHabitWindow(occs, dates)).toEqual({ completed: 4, planned: 7 });
    expect(isWithinGraceWindow('2026-12-18', '2026-12-20')).toBe(true);
    expect(isWithinGraceWindow('2026-12-17', '2026-12-20')).toBe(false);
  });

  it('matches quick-log actions to open habits due today', () => {
    const habits = [
      { id: 'walk', name: 'Morning walk', status: 'active' },
      { id: 'read', name: 'Read 15 pages', status: 'active' },
      { id: 'done', name: 'Evening walk', status: 'active' },
    ];
    const occurrences = [
      { habitId: 'walk', scheduledFor: '2026-12-20', status: 'expected' as const },
      { habitId: 'read', scheduledFor: '2026-12-20', status: 'expected' as const },
      { habitId: 'done', scheduledFor: '2026-12-20', status: 'completed' as const },
    ];
    expect(findMatchingHabitsForQuickLog(habits, occurrences, 'walk', 'Walked 30 min', '2026-12-20').map(h => h.id)).toEqual(['walk']);
    expect(findMatchingHabitsForQuickLog(habits, occurrences, 'reading', 'Read 10 pages', '2026-12-20').map(h => h.id)).toEqual(['read']);
  });
});
