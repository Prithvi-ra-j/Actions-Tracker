import { describe, expect, it } from 'vitest';
import { computeTodayMetrics } from './activityMetrics';
import type { HabitRecord, OccurrenceRecord } from '../db/launchRepositories';

const habits: HabitRecord[] = [
  { id: 'h1', name: 'Lift', domain: 'body', status: 'active', frequency: { type: 'daily' }, reminderTime: '18:15' },
  { id: 'h2', name: 'Walk', domain: 'body', status: 'active', frequency: { type: 'daily' }, reminderTime: '07:30' },
  { id: 'h3', name: 'Read', domain: 'knowledge', status: 'active', frequency: { type: 'daily' } },
  { id: 'h4', name: 'Weekly review', domain: 'strategy', status: 'active', frequency: { type: 'weekly', days: [0] } },
];

const lift: OccurrenceRecord = { id: 'o1', habitId: 'h1', scheduledFor: '2026-12-23', status: 'expected' };
const occurrences: OccurrenceRecord[] = [
  lift,
  { id: 'o2', habitId: 'h2', scheduledFor: '2026-12-23', status: 'completed' },
  { id: 'o3', habitId: 'h3', scheduledFor: '2026-12-23', status: 'expected' },
];

describe('computeTodayMetrics', () => {
  it('excludes unscheduled habits so Today and Widget always match', () => {
    const metrics = computeTodayMetrics(habits, occurrences, '2026-12-23');
    expect(metrics.scheduledCount).toBe(3);
    expect(metrics.completedCount).toBe(1);
    expect(metrics.allDone).toBe(false);
    // Earliest timed open habit (18:15) appears before untimed habit (Read).
    expect(metrics.nextHabit?.id).toBe('h1');
  });

  it('hides nextHabit on rest days without throwing off counts', () => {
    const metrics = computeTodayMetrics(habits, occurrences, '2026-12-23', true);
    expect(metrics.nextHabit).toBeUndefined();
    expect(metrics.allDone).toBe(false);
  });

  it('marks allDone when every actionable occurrence is completed', () => {
    const doneOccs = occurrences.map(item => ({ ...item, status: 'completed' as const }));
    const metrics = computeTodayMetrics(habits, doneOccs, '2026-12-23');
    expect(metrics.allDone).toBe(true);
    expect(metrics.completedCount).toBe(3);
    expect(metrics.scheduledCount).toBe(3);
  });

  it('shows no pending work after moving the only check-in and restores the next action on its new day', () => {
    const moved = [
      { ...lift, status: 'excused', reason: 'parked', rescheduledTo: '2026-12-24' },
      { ...lift, id: 'new-lift', scheduledFor: '2026-12-24', reason: 'rescheduled' },
    ] satisfies OccurrenceRecord[];

    expect(computeTodayMetrics(habits, moved, '2026-12-23')).toMatchObject({
      scheduledCount: 0, completedCount: 0, allDone: false, openScheduled: [], nextHabit: undefined,
    });
    expect(computeTodayMetrics(habits, moved, '2026-12-24').nextHabit?.occurrence.id).toBe('new-lift');
  });
});
