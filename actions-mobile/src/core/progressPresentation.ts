export type EvidenceCounts = {
  completed: number;
  notes: number;
  milestones: number;
};

export function evidenceMix(counts: EvidenceCounts) {
  const segments = [
    { key: 'completed', label: 'Habit completions', value: counts.completed },
    { key: 'notes', label: 'Notes and practice', value: counts.notes },
    { key: 'milestones', label: 'Milestones', value: counts.milestones },
  ];
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0);
  return {
    total,
    segments: segments.map(segment => ({
      ...segment,
      share: total ? Math.max(0, segment.value) / total : 0,
    })),
  };
}

export function calibrationCopy(status: string, activeDays: number, activeWeeks: number) {
  if (status === 'Calibrated') return 'A steady baseline is taking shape.';
  if (status === 'Provisional') return 'This is an early read. It will settle with more time.';
  const remainingDays = Math.max(0, 5 - activeDays);
  const dayCopy = remainingDays === 0
    ? 'A few more weeks will help build a useful baseline.'
    : `${remainingDays} more active ${remainingDays === 1 ? 'day' : 'days'} will help us learn your usual rhythm.`;
  return activeWeeks > 0
    ? `Still learning your usual rhythm. ${dayCopy}`
    : 'Still learning your usual rhythm. Your early activity is kept here; nothing is being graded.';
}

export function momentumLabel(momentum: string | null | undefined, status: string, paused?: boolean) {
  if (paused) return 'Paused';
  if (status !== 'Calibrated' || !momentum) return status === 'Calibrated' ? 'On pace' : 'Calibrating';
  if (momentum === 'Building') return 'Rising pace';
  if (momentum === 'Resting') return 'Quieter week';
  return 'On pace';
}

export function momentumDescription(momentum: string | null | undefined, status: string, activeDays: number, activeWeeks: number) {
  if (status !== 'Calibrated') return calibrationCopy(status, activeDays, activeWeeks);
  if (momentum === 'Building') return 'More active this week than your usual rhythm.';
  if (momentum === 'Resting') return 'A calmer week than your usual rhythm. Rest is part of pacing.';
  return 'Moving in line with your usual rhythm.';
}

export function evidenceMovedThisWeek<T extends { date: string }>(items: T[], today: string) {
  const from = new Date(`${today}T00:00:00`);
  from.setDate(from.getDate() - 6);
  const start = `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, '0')}-${String(from.getDate()).padStart(2, '0')}`;
  return items.filter(item => item.date >= start && item.date <= today);
}
