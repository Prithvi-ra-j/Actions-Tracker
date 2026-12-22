import { subtractDays } from './dateHelpers';

export type SummaryOccurrence = {
  scheduledFor: string;
  status: 'expected' | 'completed' | 'excused' | 'unknown' | 'missed';
  reason?: unknown;
};

export function weeklySummary(occurrences: SummaryOccurrence[], endDate: string) {
  const startDate = subtractDays(endDate, 6);
  const completed = occurrences.filter(occurrence =>
    occurrence.status === 'completed' && occurrence.scheduledFor >= startDate && occurrence.scheduledFor <= endDate,
  );
  const restDays = new Set(occurrences.filter(occurrence =>
    occurrence.status === 'excused' && occurrence.reason === 'rest_day' && occurrence.scheduledFor >= startDate && occurrence.scheduledFor <= endDate,
  ).map(occurrence => occurrence.scheduledFor));
  const activeDays = new Set(completed.map(occurrence => occurrence.scheduledFor));
  return { startDate, endDate, completed: completed.length, activeDays: activeDays.size, restDays: restDays.size };
}