import { describe, expect, it } from 'vitest';
import { monthRange, summarizeRecap, weekRange } from './recapSummary';

describe('recap summaries', () => {
  it('summarizes activity and rest days without treating unknown days as misses', () => {
    expect(summarizeRecap([
      { scheduledFor: '2026-12-02', status: 'completed' },
      { scheduledFor: '2026-12-02', status: 'completed' },
      { scheduledFor: '2026-12-03', status: 'excused', reason: 'rest_day' },
      { scheduledFor: '2026-12-04', status: 'expected' },
    ], [
      { date: '2026-12-05', type: 'learning_practice' },
      { date: '2026-12-06', type: 'meal' },
    ], '2026-12-01', '2026-12-07')).toEqual({
      startDate: '2026-12-01',
      endDate: '2026-12-07',
      completed: 2,
      activeDays: 2,
      restDays: 1,
    });
  });

  it('creates stable previous-week and monthly ranges including leap-month ends', () => {
    expect(weekRange('2026-12-12', 1)).toEqual({ startDate: '2026-11-29', endDate: '2026-12-05' });
    expect(monthRange('2024-03-15', 1)).toEqual({ startDate: '2024-02-01', endDate: '2024-02-29' });
    expect(monthRange('2024-03-15', 0)).toEqual({ startDate: '2024-03-01', endDate: '2024-03-15' });
  });
});
