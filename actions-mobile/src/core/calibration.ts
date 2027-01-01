export type CalibrationControl = {
  since?: string;
  pauses?: { start: string; end?: string }[];
};

export function readCalibrationControl(value: unknown): CalibrationControl | null {
  try {
    const control: unknown = typeof value === 'string' ? JSON.parse(value) : value;
    if (!control || typeof control !== 'object' || Array.isArray(control)) return null;
    const { since, pauses } = control as CalibrationControl;
    const isDay = (input: unknown): input is string => typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input) &&
      Number.isFinite(Date.parse(input)) && new Date(input).toISOString().slice(0, 10) === input;
    if ((since != null && !isDay(since)) || !Array.isArray(pauses) || !pauses.every(period =>
      period && isDay(period.start) && (period.end == null || (isDay(period.end) && period.end >= period.start)),
    )) return null;
    return { since: since ?? undefined, pauses };
  } catch {
    return null;
  }
}

export function isCalibrationPaused(control: CalibrationControl, date: string): boolean {
  return (control.pauses ?? []).some(period =>
    date >= period.start && (!period.end || date <= period.end),
  );
}

export function isDateEligible(control: CalibrationControl, date: string, restDates: Set<string>): boolean {
  if (restDates.has(date)) return false;
  if (control.since && date < control.since) return false;
  return !isCalibrationPaused(control, date);
}
