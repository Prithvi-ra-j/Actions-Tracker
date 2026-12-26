type RecordedOpportunity = {
  habitId: string;
  scheduledFor: string;
  status: string;
  reason?: string | null;
};

const priority = { excused: 0, unrecorded: 1, missed: 2, partial: 3, completed: 4 };

function reviewState(record: RecordedOpportunity): keyof typeof priority {
  if (record.status === 'completed' || record.status === 'partial' || record.status === 'excused') return record.status;
  // V1 assigned "missed" automatically, so only an explicit choice counts here.
  if (record.status === 'missed' && record.reason === 'skipped') return 'missed';
  return 'unrecorded';
}

export function summarizePlan(records: readonly RecordedOpportunity[], start: string, end: string) {
  const opportunities = new Map<string, keyof typeof priority>();
  for (const record of records) {
    const day = record.scheduledFor.slice(0, 10);
    if (day < start || day > end) continue;
    const key = JSON.stringify([record.habitId, day]);
    const state = reviewState(record);
    const previous = opportunities.get(key);
    if (!previous || priority[state] > priority[previous]) opportunities.set(key, state);
  }
  const counts = { planned: 0, completed: 0, partial: 0, unrecorded: 0, missed: 0, excused: 0 };
  for (const state of opportunities.values()) {
    counts[state]++;
    if (state !== 'excused') counts.planned++;
  }
  return counts;
}

export function summarizeOutcome(
  metric: { unit: string; baseline?: number } | undefined,
  observations: readonly { unit?: string; value?: number; localDate: string; recordedAt: string }[],
) {
  const latest = metric ? observations.filter(item => item.unit === metric.unit && Number.isFinite(item.value))
    .sort((a, b) => b.localDate.localeCompare(a.localDate) || b.recordedAt.localeCompare(a.recordedAt))[0] : undefined;
  const value = latest?.value;
  const baseline = metric?.baseline;
  return { value, change: value !== undefined && baseline !== undefined && Number.isFinite(baseline) ? value - baseline : null };
}
