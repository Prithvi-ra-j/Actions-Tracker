import { addDays, localDateStr, parseLocalDate } from '../core/dateHelpers';
import { isHabitDue, type HabitFrequency } from '../core/occurrenceEngine';
import type { DocumentRecord } from './repositories';
import { getDatabase, markSnapshotDirty, SQLiteRepository } from './sqlite';

export type RoutineTimeWindow = 'anytime' | 'morning' | 'afternoon' | 'evening' | 'custom';

export type Routine = DocumentRecord & {
  title: string;
  actionIds: string[];
  optionalActionIds?: string[];
  frequency?: HabitFrequency;
  timeWindow?: RoutineTimeWindow;
  customWindowLabel?: string;
  windowStart?: string;
  windowEnd?: string;
  weeklyQuota?: number;
  status: 'active' | 'paused' | 'archived';
  revisions?: RoutineRevision[];
};

type RoutineRevision = Pick<Routine, 'actionIds' | 'optionalActionIds' | 'status'> & { from: string };

export function routineWindowLabel(routine: Pick<Routine, 'timeWindow' | 'customWindowLabel' | 'windowStart' | 'windowEnd'>): string {
  if (routine.timeWindow === 'morning') return 'Morning';
  if (routine.timeWindow === 'afternoon') return 'Afternoon';
  if (routine.timeWindow === 'evening') return 'Evening';
  if (routine.timeWindow === 'custom') {
    return [routine.customWindowLabel?.trim() || 'Custom', routine.windowStart && routine.windowEnd
      ? `${routine.windowStart}–${routine.windowEnd}` : ''].filter(Boolean).join(' · ');
  }
  return '';
}

export function routineScheduleMeta(routine: Pick<Routine, 'timeWindow' | 'customWindowLabel' | 'windowStart' | 'windowEnd' | 'weeklyQuota'>): string {
  const windowText = routineWindowLabel(routine);
  const quotaText = typeof routine.weeklyQuota === 'number' && routine.weeklyQuota > 0
    ? `${routine.weeklyQuota}× / week`
    : '';
  return [windowText, quotaText].filter(Boolean).join(' · ');
}

export function isRoutineEligible(routine: Pick<Routine, 'status' | 'frequency' | 'weeklyQuota'>, weekday: number): boolean {
  if (routine.status !== 'active') return false;
  if (typeof routine.weeklyQuota === 'number' && routine.weeklyQuota > 0) return true;
  return isHabitDue(routine.frequency, weekday);
}

export const routinesRepository = new SQLiteRepository<Routine>('routines');

export function reviseRoutine(routine: Routine, previous?: Routine, day = localDateStr()): Routine {
  const snapshot = (plan: Routine, from: string): RoutineRevision => ({
    from, status: plan.status, actionIds: plan.actionIds, optionalActionIds: plan.optionalActionIds,
  });
  const next = snapshot(routine, day);
  const revisions = previous?.revisions ?? (previous ? [snapshot(previous, '0000-01-01')] : []);
  const last = revisions.at(-1);
  if (last && JSON.stringify({ ...last, from: day }) === JSON.stringify(next)) {
    return { ...routine, revisions };
  }
  return { ...routine, revisions: [...revisions.filter(item => item.from < day), next] };
}

export async function saveRoutine(routine: Routine) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const previous = await routinesRepository.read(transaction, routine.id);
    await routinesRepository.write(transaction, reviseRoutine(routine, previous ?? undefined));
  });
  markSnapshotDirty(db);
}

type RoutineCheckIn = { scheduledFor: string; habitId: string; status: string };

export function routineWeekProgress(
  routine: Routine, occurrences: readonly RoutineCheckIn[], date: string, restDates: ReadonlySet<string>,
) {
  const day = parseLocalDate(date);
  if (!routine.weeklyQuota || !day) return null;
  const monday = addDays(date, -((day.getDay() + 6) % 7));
  const completedByDay = new Map<string, Set<string>>();
  for (const occurrence of occurrences) {
    const scheduledDay = occurrence.scheduledFor.slice(0, 10);
    if (scheduledDay < monday || scheduledDay > date || occurrence.status !== 'completed') continue;
    const completed = completedByDay.get(scheduledDay) ?? new Set<string>();
    completed.add(occurrence.habitId);
    completedByDay.set(scheduledDay, completed);
  }
  let completed = 0;
  for (const [scheduledDay, actions] of completedByDay) {
    if (restDates.has(scheduledDay)) continue;
    const plan = routine.revisions ? routine.revisions.findLast(item => item.from <= scheduledDay) : routine;
    if (plan?.status !== 'active') continue;
    const required = plan.actionIds.filter(id => !plan.optionalActionIds?.includes(id));
    if (required.length ? required.every(id => actions.has(id)) : plan.actionIds.some(id => actions.has(id))) completed++;
  }
  return { completed, target: routine.weeklyQuota };
}

export function routineWindowRank(routine: Routine, time: string) {
  const presets = { morning: ['05:00', '12:00'], afternoon: ['12:00', '18:00'], evening: ['18:00', '24:00'] };
  const window = routine.timeWindow === 'custom'
    ? [routine.windowStart, routine.windowEnd]
    : routine.timeWindow && routine.timeWindow !== 'anytime' ? presets[routine.timeWindow] : undefined;
  const [start, end] = window ?? [];
  if (!start || !end || start === end) return 1;
  if (start > end) return time >= start || time < end ? 0 : 2;
  if (time >= start && time < end) return 0;
  return time < start ? 2 : 3;
}

export function groupRoutineActions<T extends { id: string }>(actions: readonly T[], routines: readonly Routine[], date = localDateStr()) {
  const weekday = parseLocalDate(date)?.getDay();
  const remaining = new Map(actions.map(action => [action.id, action]));
  const groups = routines.filter(routine => weekday !== undefined && isRoutineEligible(routine, weekday)).flatMap(routine => {
    const members = routine.actionIds.flatMap(id => {
      const action = remaining.get(id);
      remaining.delete(id);
      return action ? [action] : [];
    });
    return members.length ? [{ routine, actions: members }] : [];
  });
  return { groups, remaining: [...remaining.values()] };
}
