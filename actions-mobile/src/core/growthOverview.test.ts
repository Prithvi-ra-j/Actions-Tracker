import { describe, expect, it } from 'vitest';
import { computeGrowthOverview as computeMobileGrowthOverview } from './baselineEngine';

describe('reference growth overview', () => {
  it('attributes completed habits to their domain without counting expected or rest-day occurrences', () => {
    const input = {
      habits: [{ id: 'walk', name: 'Walk', domain: 'body', status: 'active' }],
      occurrences: [
        { id: 'first', habitId: 'walk', scheduledFor: '2026-12-01', status: 'completed' },
        { id: 'second', habitId: 'walk', scheduledFor: '2026-12-02', status: 'expected' },
        { id: 'rest', habitId: 'walk', scheduledFor: '2026-12-03', status: 'excused', reason: 'rest_day' },
      ],
      logs: [], facts: [], goals: [], restDay: null, restDays: [], calibration: {},
      today: '2026-12-09', startedOn: null,
    };
    const overview = computeMobileGrowthOverview(input);
    expect(overview.attributes.body).toMatchObject({ lifetime: 1, activeDays: 1, status: 'Calibrating' });
    expect(overview.attributes.knowledge?.lifetime).toBe(0);
  });

  it('matches calibration, shared credit, rest days and dated milestones', () => {
    const input = {
      habits: [{ id: 'walk', name: 'Walk', domain: 'body', secondaryDomain: 'knowledge', primaryShare: 60, status: 'active' }],
      occurrences: ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-01'].map((date, index) => ({ id: `occ-${index}`, habitId: 'walk', scheduledFor: date, status: 'completed' })),
      logs: [], facts: [], goals: [{ id: 'goal', targets: [{ id: 'target', text: 'Step', completed: true, completionId: 'complete-1', completedOn: '2026-12-02', completedAxis: 'strategy' }] }],
      restDay: null, restDays: ['2026-12-01'], calibration: {}, today: '2026-12-09', startedOn: null,
    };
    const mobile = computeMobileGrowthOverview(input);
    expect(mobile.attributes.body).toMatchObject({ lifetime: 3, activeDays: 4, status: 'Calibrating' });
    expect(mobile.attributes.strategy).toMatchObject({ lifetime: 1, milestones: 1 });
    const undone = computeMobileGrowthOverview({ ...input, goals: [{ id: 'goal', targets: [{ id: 'target', text: 'Step', completed: false }] }] });
    expect(undone.attributes.strategy?.lifetime).toBe(0);
  });
});