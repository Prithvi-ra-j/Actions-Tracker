export type CalibrationControl = {
  since?: string;
  pauses?: { start: string; end?: string }[];
};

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
