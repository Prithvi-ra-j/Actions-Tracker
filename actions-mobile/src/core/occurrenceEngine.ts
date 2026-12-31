import { addDays, daysBetween, localDateStr, parseLocalDate, subtractDays } from './dateHelpers';

export type HabitFrequency = { type: 'daily' } | { type: 'weekly' | 'custom'; days: number[] };
export type ScheduleRevision = { effectiveOn: string; frequency: HabitFrequency };
export type InactivePeriod = { from: string; until?: string };
export type OccurrenceStatus = 'expected' | 'completed' | 'excused' | 'unknown' | 'missed';

export function completeOccurrence<T extends { attribution?: { primary: string; secondary?: string; primaryShare?: number } }>(
  occurrence: T,
  attribution: { primary: string; secondary?: string; primaryShare?: number },
  version: 'full' | 'tiny',
  tinyVersion: string | undefined,
  completedAt: string,
) {
  return { ...occurrence, status: 'completed' as const, completedAt, completionVersion: version, completionVersionText: version === 'tiny' ? tinyVersion ?? null : null, attribution: occurrence.attribution ?? attribution };
}

export function uncompleteOccurrence<T extends Record<string, unknown>>(occurrence: T) {
  return {
    ...occurrence,
    status: 'expected' as const,
    completedAt: null,
    completionVersion: null,
    completionVersionText: null,
  };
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

export function isActionDue(action: {
  frequency?: HabitFrequency; oneOffDate?: string; scheduleRevisions?: ScheduleRevision[];
  inactivePeriods?: InactivePeriod[];
}, date: string): boolean {
  const day = parseLocalDate(date);
  if (!day || isActionInactiveOn(action, date)) return false;
  if (action.oneOffDate) return action.oneOffDate === date;
  const revisions = action.scheduleRevisions;
  const revision = revisions?.findLast(item => item.effectiveOn <= date);
  if (revisions?.length && !revision) return false;
  return isHabitDue(revision?.frequency ?? action.frequency, day.getDay());
}

export function previewRecurringDates(frequency: HabitFrequency, from: string) {
  const dates: string[] = [];
  // Three weeks contain three hits for any nonempty weekday rule.
  for (let offset = 0; offset < 21 && dates.length < 3; offset++) {
    const date = addDays(from, offset);
    if (isActionDue({ frequency }, date)) dates.push(date);
  }
  return dates;
}

export function isActionInactiveOn(action: { inactivePeriods?: InactivePeriod[] }, date: string): boolean {
  return action.inactivePeriods?.some(period => period.from <= date && (!period.until || date < period.until)) ?? false;
}

export function applyInactivePeriod<T extends { scheduledFor: string; status: string; reason?: string | null }>(
  occurrence: T, action: { inactivePeriods?: InactivePeriod[] } | undefined,
): T {
  const { status, reason } = occurrence;
  const pending = status === 'expected' || status === 'unknown' || (status === 'missed' && reason !== 'skipped');
  return pending && action && isActionInactiveOn(action, occurrence.scheduledFor.slice(0, 10))
    ? { ...occurrence, status: 'excused', reason: 'action_inactive' }
    : occurrence;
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

export type SettleHabitInput = {
  id: string;
  status: 'active' | 'paused' | 'archived';
  frequency?: HabitFrequency;
  createdAt?: string;
  createdLocalDate?: string;
  scheduleChangedAt?: string;
  oneOffDate?: string;
  scheduleRevisions?: ScheduleRevision[];
  inactivePeriods?: InactivePeriod[];
};

export function actionCreatedDate(action: { createdLocalDate?: string; createdAt?: string }) {
  if (action.createdLocalDate && parseLocalDate(action.createdLocalDate)) return action.createdLocalDate;
  return action.createdAt && Number.isFinite(Date.parse(action.createdAt)) ? localDateStr(new Date(action.createdAt)) : null;
}

export type SettleOccurrenceInput = {
  id: string;
  habitId: string;
  scheduledFor: string;
  status: OccurrenceStatus;
  reason?: string | null;
  completedAt?: string | null;
  [key: string]: unknown;
};

/**
 * Settles unticked occurrences past the grace window as unrecorded.
 * Rest-day entries become excused.
 * - Completed / excused / missed records are never overwritten.
 * - Schedule changes never retroactively create missed rows before `scheduleChangedAt`.
 */
export function settlePastOccurrences<T extends SettleOccurrenceInput>(input: {
  habits: readonly SettleHabitInput[];
  occurrences: readonly T[];
  restDates: ReadonlySet<string>;
  today: string;
  maxBackfillDays?: number;
}): { updates: T[]; creates: ReturnType<typeof createOccurrenceRecord>[] } {
  const { habits, occurrences, restDates, today, maxBackfillDays = 60 } = input;
  const updates: T[] = [];
  const creates: ReturnType<typeof createOccurrenceRecord>[] = [];
  const byHabitAndDate = new Map<string, T>();

  for (const occ of occurrences) {
    const date = occ.scheduledFor.slice(0, 10);
    byHabitAndDate.set(`${occ.habitId}|${date}`, occ);
    if (occ.status !== 'expected' && occ.status !== 'unknown') continue;
    if (!parseLocalDate(date) || date >= today) continue;
    if (restDates.has(date)) {
      updates.push({ ...occ, status: 'excused', reason: 'rest_day' });
      continue;
    }
    if (occ.status === 'expected' && getGraceState(date, today).state === 'grace_expired') {
      updates.push({ ...occ, status: 'unknown' });
    }
  }

  const earliestAllowed = subtractDays(today, maxBackfillDays);
  const cutoff = subtractDays(today, 3); // strictly past 2-day grace window

  for (const habit of habits) {
    if (habit.status !== 'active' && !habit.inactivePeriods?.some(period => !period.until)) continue;
    const createdDate = actionCreatedDate(habit);
    if (!createdDate) continue;
    const scheduleStart = !habit.scheduleRevisions?.length && habit.scheduleChangedAt && parseLocalDate(habit.scheduleChangedAt)
      ? habit.scheduleChangedAt
      : createdDate;
    const start = [createdDate, scheduleStart, earliestAllowed].sort().at(-1)!;
    if (start > cutoff) continue;

    for (let date = start; date <= cutoff; date = addDays(date, 1)) {
      const key = `${habit.id}|${date}`;
      if (byHabitAndDate.has(key)) continue;
      if (restDates.has(date)) continue;
      if (!isActionDue(habit, date)) continue;
      creates.push(createOccurrenceRecord({
        habitId: habit.id,
        scheduledFor: date,
        status: 'unknown',
      }));
    }
  }

  return { updates, creates };
}

/**
 * Counts completed vs planned occurrences over a date window, excluding rest days
 * so 7 planned and 4 completed reads `4/7`.
 */
export function summarizeHabitWindow(
  occurrences: readonly { scheduledFor: string; status: OccurrenceStatus }[],
  dates: readonly string[],
): { completed: number; planned: number } {
  let completed = 0;
  let planned = 0;
  const dateSet = new Set(dates);
  for (const occ of occurrences) {
    const day = occ.scheduledFor.slice(0, 10);
    if (!dateSet.has(day)) continue;
    if (occ.status === 'excused') continue;
    planned += 1;
    if (occ.status === 'completed') completed += 1;
  }
  return { completed, planned };
}

export function isWithinGraceWindow(date: string, today: string): boolean {
  if (!parseLocalDate(date) || !parseLocalDate(today)) return false;
  const diff = daysBetween(date, today);
  return diff >= 0 && diff <= 2;
}

const KIND_KEYWORDS: Record<string, string[]> = {
  walk: ['walk', 'walking', 'steps', 'stroll'],
  run: ['run', 'running', 'jog', 'jogging', '5k', 'cardio'],
  workout: ['workout', 'strength', 'lift', 'gym', 'exercise', 'push-up', 'squat', 'train', 'mobility', 'stretch'],
  reading: ['read', 'reading', 'pages', 'book', 'study', 'learn'],
  sleep: ['sleep', 'bed', 'rest'],
  water: ['water', 'hydrate', 'hydration'],
};

/**
 * Matches a quick-log action against active, uncompleted habits due today so
 * logging "walked 30 min" can offer to check off "Morning walk".
 */
export function findMatchingHabitsForQuickLog<H extends { id: string; name: string; domain?: string; status: string }>(
  habits: readonly H[],
  occurrences: readonly { habitId: string; scheduledFor: string; status: OccurrenceStatus }[],
  kind: string,
  text: string,
  today: string,
): H[] {
  const keywords = KIND_KEYWORDS[kind];
  if (!keywords) return [];
  const textTokens = new Set(text.toLowerCase().split(/[^a-z0-9]+/).filter(token => token.length >= 3));
  const openToday = new Set(
    occurrences
      .filter(occ => occ.scheduledFor.slice(0, 10) === today && (occ.status === 'expected' || occ.status === 'unknown'))
      .map(occ => occ.habitId),
  );
  return habits.filter(habit => {
    if (habit.status !== 'active' || !openToday.has(habit.id)) return false;
    const nameLower = habit.name.toLowerCase();
    const keywordMatch = keywords.some(word => nameLower.includes(word));
    const tokenMatch = nameLower.split(/[^a-z0-9]+/).filter(token => token.length >= 4).some(token => textTokens.has(token));
    return keywordMatch || tokenMatch;
  });
}
