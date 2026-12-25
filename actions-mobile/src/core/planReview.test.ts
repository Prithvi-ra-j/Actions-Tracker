import { describe, expect, it } from 'vitest';
import { summarizePlan } from './planReview';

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
});
