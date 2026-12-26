import { describe, expect, it } from 'vitest';
import { summarizeOutcome, summarizePlan } from './planReview';

describe('plan review', () => {
  it('counts each opportunity once and excludes future, unplanned, and excused dates', () => {
    const action = (day: string, status: string, reason?: string) => ({
      habitId: 'walk', scheduledFor: `2026-12-${day}`, status, reason,
    });
    const summary = summarizePlan([
      action('16', 'completed'), action('17', 'completed'), action('17', 'completed'),
      action('18', 'missed', 'skipped'), action('19', 'missed'),
      action('20', 'excused', 'rest_day'), action('21', 'partial'), action('22', 'expected'),
      action('23', 'expected'),
    ], '2026-12-17', '2026-12-22');
    expect(summary).toEqual({ planned: 5, completed: 1, partial: 1, unrecorded: 2, missed: 1, excused: 1 });
  });

  it('leaves a date range with no opportunities at zero planned', () => {
    expect(summarizePlan([], '2026-12-17', '2026-12-22').planned).toBe(0);
  });

  it('matches the pack examples for five workouts and a week with two rest days', () => {
    const dates = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
    const review = (states: readonly string[]) => summarizePlan(states.map((status, index) => ({
      habitId: 'workout', scheduledFor: dates[index]!, status, reason: status === 'missed' ? 'skipped' : undefined,
    })), dates[0]!, dates[6]!);
    expect(review(['completed', 'completed', 'completed', 'missed', 'expected'])).toEqual({
      planned: 5, completed: 3, missed: 1, unrecorded: 1, partial: 0, excused: 0,
    });
    expect(review(['completed', 'completed', 'completed', 'completed', 'expected', 'excused', 'excused'])).toEqual({
      planned: 5, completed: 4, missed: 0, unrecorded: 1, partial: 0, excused: 2,
    });
  });

  it('separates reading outcomes, qualitative evidence and incomparable walking records', () => {
    const books = { unit: 'books', baseline: 0, target: 12 };
    const reading = [
      { unit: 'books', value: 5, localDate: '2026-12-21', recordedAt: '2026-12-21T10:00:00Z' },
      { unit: 'books', value: 4, localDate: '2026-12-20', recordedAt: '2026-12-22T10:00:00Z' },
    ];
    const actions = [0, 1, 2, 3, 4, 5].map(index => ({
      habitId: 'read', scheduledFor: `2026-12-${15 + index}`, status: index < 4 ? 'completed' : 'expected',
    }));
    expect(summarizePlan(actions, '2026-12-15', '2026-12-21')).toMatchObject({ planned: 6, completed: 4 });
    expect(summarizeOutcome(books, reading)).toEqual({ value: 5, change: 5 });
    expect(summarizeOutcome({ unit: 'books' }, reading)).toEqual({ value: 5, change: null });
    expect(summarizeOutcome(undefined, reading)).toEqual({ value: undefined, change: null });
    expect(summarizeOutcome({ unit: 'running km', baseline: 0 }, [
      { unit: 'walking km', value: 2, localDate: '2026-12-21', recordedAt: '2026-12-21T10:00:00Z' },
      { unit: 'walking km', value: 3, localDate: '2026-12-22', recordedAt: '2026-12-22T10:00:00Z' },
    ])).toEqual({ value: undefined, change: null });
  });
});
