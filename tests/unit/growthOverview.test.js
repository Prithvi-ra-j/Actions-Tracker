import { describe, expect, it } from 'vitest';
import { computeGrowthOverview } from '../../src/core/calibration/baselineEngine.js';

describe('growth overview attributes', () => {
  it('returns all six keyed attributes with activity assigned to the correct axis', () => {
    const overview = computeGrowthOverview({
      today: '2026-09-26',
      habits: [{ id: 'walk', name: 'Walk', domain: 'body', status: 'active' }],
      occurrences: [{ id: 'occ', habitId: 'walk', scheduledFor: '2026-09-26', status: 'completed' }],
      logs: [],
    });

    expect(Object.keys(overview.attributes).sort()).toEqual(
      ['body', 'creativity', 'discipline', 'knowledge', 'social', 'strategy'].sort()
    );
    expect(overview.attributes.body).toMatchObject({
      axis: 'body', status: 'Calibrating', completed: 1, lifetime: 1,
    });
    expect(overview.attributes.knowledge).toMatchObject({
      axis: 'knowledge', status: 'Calibrating', completed: 0, lifetime: 0,
    });
    expect(overview.habits[0]).toMatchObject({ name: 'Walk', completed: 1 });
  });
});
