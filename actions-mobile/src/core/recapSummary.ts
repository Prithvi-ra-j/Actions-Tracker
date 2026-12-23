import { addDays, subtractDays } from './dateHelpers';

export type RecapOccurrence = {
  scheduledFor: string;
  status: string;
  reason?: unknown;
};

export type RecapLog = {
  [key: string]: unknown;
  date?: unknown;
  type?: unknown;
};

const RECAP_LOG_TYPES = new Set([
  'manual_evidence',
  'learning_practice',
  'gym_session',
  'journal_entry',
  'master_copy',
  'finished_piece',
]);

export function summarizeRecap(
  occurrences: RecapOccurrence[],
  logs: RecapLog[],
  startDate: string,
  endDate: string,
) {
  const completed = occurrences.filter(item =>
    item.status === 'completed' && item.scheduledFor >= startDate && item.scheduledFor <= endDate,
  );
  const activeDays = new Set(completed.map(item => item.scheduledFor.slice(0, 10)));
  for (const log of logs) {
    if (typeof log.date === 'string' && RECAP_LOG_TYPES.has(String(log.type)) &&
        log.date >= startDate && log.date <= endDate) activeDays.add(log.date.slice(0, 10));
  }
  const restDays = new Set(occurrences.filter(item =>
    item.status === 'excused' && item.reason === 'rest_day' &&
    item.scheduledFor >= startDate && item.scheduledFor <= endDate &&
    !activeDays.has(item.scheduledFor.slice(0, 10)),
  ).map(item => item.scheduledFor.slice(0, 10)));
  return {
    startDate,
    endDate,
    completed: completed.length,
    activeDays: activeDays.size,
    restDays: restDays.size,
  };
}

export function weekRange(today: string, weeksAgo = 0) {
  const endDate = subtractDays(today, weeksAgo * 7);
  return { startDate: subtractDays(endDate, 6), endDate };
}

export function monthRange(today: string, monthsAgo = 0) {
  const date = new Date(`${today}T12:00:00`);
  date.setDate(1);
  date.setMonth(date.getMonth() - monthsAgo);
  const startDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const endDate = monthsAgo === 0
    ? today
    : `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  return { startDate, endDate };
}

function formatFriendlyDate(dateStr: string, includeYear: boolean) {
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7));
  const day = Number(dateStr.slice(8, 10));
  if (!year || !month || !day) return dateStr;
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
  }).format(new Date(year, month - 1, day));
}

export function recapWeekLabel(startDate: string, endDate: string) {
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const start = formatFriendlyDate(startDate, !sameYear);
  const end = formatFriendlyDate(endDate, true);
  return `${start} – ${end}`;
}

export function daysInRange(startDate: string, endDate: string) {
  const days: string[] = [];
  for (let date = startDate; date <= endDate; date = addDays(date, 1)) days.push(date);
  return days.length;
}
