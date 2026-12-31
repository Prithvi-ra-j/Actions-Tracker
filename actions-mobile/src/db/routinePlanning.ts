import { localDateStr, parseLocalDate } from '../core/dateHelpers';
import { isHabitDue, type HabitFrequency } from '../core/occurrenceEngine';
import type { DocumentRecord } from './repositories';
import { SQLiteRepository } from './sqlite';

export type RoutineTimeWindow = 'anytime' | 'morning' | 'afternoon' | 'evening' | 'custom';

export type Routine = DocumentRecord & {
  title: string;
  actionIds: string[];
  optionalActionIds?: string[];
  frequency?: HabitFrequency;
  timeWindow?: RoutineTimeWindow;
  customWindowLabel?: string;
  weeklyQuota?: number;
  status: 'active' | 'paused' | 'archived';
};

export function routineWindowLabel(routine: Pick<Routine, 'timeWindow' | 'customWindowLabel'>): string {
  if (routine.timeWindow === 'morning') return 'Morning';
  if (routine.timeWindow === 'afternoon') return 'Afternoon';
  if (routine.timeWindow === 'evening') return 'Evening';
  if (routine.timeWindow === 'custom') return routine.customWindowLabel?.trim() || 'Custom';
  return '';
}

export function routineScheduleMeta(routine: Pick<Routine, 'timeWindow' | 'customWindowLabel' | 'weeklyQuota' | 'frequency'>): string {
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
