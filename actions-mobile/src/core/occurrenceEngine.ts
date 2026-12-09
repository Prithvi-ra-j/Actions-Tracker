export type HabitFrequency = { type: 'daily' } | { type: 'weekly' | 'custom'; days: number[] };
export type OccurrenceStatus = 'expected' | 'completed' | 'excused' | 'unknown';

export function completeOccurrence<T extends { attribution?: { primary: string; secondary?: string; primaryShare?: number } }>(
  occurrence: T,
  attribution: { primary: string; secondary?: string; primaryShare?: number },
  version: 'full' | 'tiny',
  tinyVersion: string | undefined,
  completedAt: string,
) {
  return { ...occurrence, status: 'completed' as const, completedAt, completionVersion: version, completionVersionText: version === 'tiny' ? tinyVersion ?? null : null, attribution: occurrence.attribution ?? attribution };
}

export function summarizeToday(statuses: (OccurrenceStatus | null)[]) {
  const scheduled = statuses.filter(status => status !== null && status !== 'excused');
  const completed = scheduled.filter(status => status === 'completed').length;
  return { completed, scheduled: scheduled.length, allDone: completed > 0 && completed === scheduled.length };
}

export function isHabitDue(frequency: HabitFrequency | undefined, dayOfWeek: number): boolean {
  const rule = frequency || { type: 'daily' };
  if ((rule.type === 'weekly' || rule.type === 'custom') && 'days' in rule) {
    return rule.days.includes(dayOfWeek);
  }
  return true;
}

export function getGraceState(scheduledFor: string, currentDateStr: string): {
  daysLate: number;
  state: 'scheduled' | 'grace_day_one' | 'grace_day_two' | 'grace_expired';
} {
  const scheduled = new Date(`${scheduledFor}T00:00:00`).getTime();
  const current = new Date(`${currentDateStr}T00:00:00`).getTime();
  const daysLate = Math.max(0, Math.round((current - scheduled) / 86_400_000));
  if (daysLate <= 0) return { daysLate: 0, state: 'scheduled' };
  if (daysLate === 1) return { daysLate, state: 'grace_day_one' };
  if (daysLate === 2) return { daysLate, state: 'grace_day_two' };
  return { daysLate, state: 'grace_expired' };
}

export function createOccurrenceRecord(input: {
  habitId: string;
  scheduledFor: string;
  status: OccurrenceStatus;
  reason?: string;
}) {
  return {
    id: `occ_${input.habitId}_${input.scheduledFor}`,
    habitId: input.habitId,
    scheduledFor: input.scheduledFor,
    status: input.status,
    reason: input.reason || null,
    completedAt: null,
    schemaVersion: 1,
  };
}
