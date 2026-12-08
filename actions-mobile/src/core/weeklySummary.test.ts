import { describe, expect, it } from 'vitest';
import { weeklySummary } from './weeklySummary';

describe('weeklySummary', () => {
  it('counts completed actions and distinct active and rest days within the last seven days', () => {
    expect(weeklySummary([
      { scheduledFor: '2026-12-01', status: 'completed' },
      { scheduledFor: '2026-12-02', status: 'completed' },
      { scheduledFor: '2026-12-02', status: 'completed' },
      { scheduledFor: '2026-12-03', status: 'excused', reason: 'rest_day' },
      { scheduledFor: '2026-12-03', status: 'excused', reason: 'rest_day' },
      { scheduledFor: '2026-12-04', status: 'excused', reason: 'other' },
      { scheduledFor: '2026-12-08', status: 'expected' },
      { scheduledFor: '2026-12-09', status: 'completed' },
    ], '2026-12-08')).toEqual({ startDate: '2026-12-02', endDate: '2026-12-08', completed: 2, activeDays: 1, restDays: 1 });
  });

  it('handles an empty week without inventing activity', () => {
    expect(weeklySummary([], '2026-01-03')).toEqual({ startDate: '2025-12-28', endDate: '2026-01-03', completed: 0, activeDays: 0, restDays: 0 });
  });
});