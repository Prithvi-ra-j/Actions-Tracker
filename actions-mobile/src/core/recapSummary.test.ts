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
      totalRestDays: 1,
    });
  });

  it('never lets activeDays plus restDays exceed the 7-day week window', () => {
    const summary = summarizeRecap([
      { scheduledFor: '2026-12-01', status: 'completed' },
      { scheduledFor: '2026-12-01', status: 'excused', reason: 'rest_day' },
      { scheduledFor: '2026-12-02', status: 'excused', reason: 'rest_day' },
    ], [
      { date: '2026-12-02', type: 'gym_session' },
      { date: '2026-12-03', type: 'manual_evidence' },
    ], '2026-12-01', '2026-12-07');
    expect(summary.activeDays).toBe(3);
    expect(summary.restDays).toBe(0);
    expect(summary.totalRestDays).toBe(2);
    expect(summary.activeDays + summary.restDays).toBeLessThanOrEqual(7);
  });

  it('creates stable previous-week and monthly ranges including leap-month ends', () => {
    expect(weekRange('2026-12-12', 1)).toEqual({ startDate: '2026-11-29', endDate: '2026-12-05' });
    expect(monthRange('2024-03-15', 1)).toEqual({ startDate: '2024-02-01', endDate: '2024-02-29' });
    expect(monthRange('2024-03-15', 0)).toEqual({ startDate: '2024-03-01', endDate: '2024-03-15' });
  });
});
