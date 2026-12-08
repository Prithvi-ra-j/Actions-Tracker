import { describe, expect, it } from 'vitest';
import { computeEvidenceScores } from './evidenceScores';
import { computeGrowthOverview } from './baselineEngine';

describe('evidence scores', () => {
  const habits = [{ id: 'habit', name: 'Write', domain: 'discipline', status: 'active' }];
  const dates = ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-01'];
  const occurrences = dates.map((scheduledFor, index) => ({ id: `occ-${index}`, habitId: 'habit', scheduledFor, status: 'completed' }));
  const period = { start: '2026-11-09T00:00:00.000Z', end: '2026-12-09T23:59:59.999Z' };

  it('shows a calibrated score only when coverage and confidence are sufficient', () => {
    const overview = computeGrowthOverview({ habits, occurrences, logs: [], today: '2026-12-09' });
    const scores = computeEvidenceScores({ habits, occurrences, facts: [], learnings: [], books: [], restDays: [], attributes: overview.attributes, period });
    expect(overview.attributes.discipline?.status).toBe('Calibrated');
    expect(scores.discipline).toBe(99);
    expect(scores.body).toBeNull();
  });

  it('hides scores while calibrating or when confidence is too low', () => {
    const overview = computeGrowthOverview({ habits, occurrences, logs: [], today: '2026-12-09' });
    const unknown = Array.from({ length: 10 }, (_, index) => ({ id: `unknown-${index}`, habitId: 'habit', scheduledFor: '2026-12-02', status: 'unknown' }));
    const scores = computeEvidenceScores({ habits, occurrences: [...occurrences, ...unknown], facts: [], learnings: [], books: [], restDays: [], attributes: overview.attributes, period });
    expect(scores.discipline).toBeNull();
    const early = computeGrowthOverview({ habits, occurrences: occurrences.slice(0, 1), logs: [], today: '2026-12-09' });
    expect(computeEvidenceScores({ habits, occurrences, facts: [], learnings: [], books: [], restDays: [], attributes: early.attributes, period }).discipline).toBeNull();
  });

  it('uses the original body engine when its evidence meets the score gates', () => {
    const bodyHabits = [{ ...habits[0], domain: 'body' }];
    const overview = computeGrowthOverview({ habits: bodyHabits, occurrences, logs: [], today: '2026-12-09' });
    const factDates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
    const facts = factDates.flatMap(date => [
      { id: `steps-${date}`, type: 'body.activity.steps', localDate: date, occurredAt: `${date}T12:00:00.000Z`, value: 10000, meta: { domain: 'body' } },
      { id: `sleep-${date}`, type: 'body.recovery.sleep', localDate: date, occurredAt: `${date}T12:00:00.000Z`, value: 8, meta: { domain: 'body' } },
    ]);
    facts.push(...factDates.slice(0, 3).map(date => ({ id: `training-${date}`, type: 'body.training.session', localDate: date, occurredAt: `${date}T12:00:00.000Z`, value: 1, meta: { domain: 'body' } })));
    facts.push(...factDates.slice(0, 2).map(date => ({ id: `progress-${date}`, type: 'body.progression', localDate: date, occurredAt: `${date}T12:00:00.000Z`, value: 100, meta: { domain: 'body' } })));
    facts.push({ id: 'performance', type: 'body.performance', localDate: '2026-12-01', occurredAt: '2026-12-01T12:00:00.000Z', value: 100, meta: { domain: 'body' } });
    expect(computeEvidenceScores({ habits: bodyHabits, occurrences, facts, learnings: [], books: [], restDays: [], attributes: overview.attributes, period }).body).toBe(99);
  });
});