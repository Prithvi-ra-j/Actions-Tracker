import { localDateStr, parseLocalDate } from '../core/dateHelpers';
import { isHabitDue, type HabitFrequency } from '../core/occurrenceEngine';
import type { DocumentRecord } from './repositories';
import { SQLiteRepository } from './sqlite';

export type Routine = DocumentRecord & {
  title: string;
  actionIds: string[];
  optionalActionIds?: string[];
  frequency?: HabitFrequency;
  status: 'active' | 'paused' | 'archived';
};

export const routinesRepository = new SQLiteRepository<Routine>('routines');

export function groupRoutineActions<T extends { id: string }>(actions: readonly T[], routines: readonly Routine[], date = localDateStr()) {
  const weekday = parseLocalDate(date)?.getDay();
  const remaining = new Map(actions.map(action => [action.id, action]));
  const groups = routines.filter(routine => routine.status === 'active' && weekday !== undefined && isHabitDue(routine.frequency, weekday)).flatMap(routine => {
    const members = routine.actionIds.flatMap(id => {
      const action = remaining.get(id);
      remaining.delete(id);
      return action ? [action] : [];
    });
    return members.length ? [{ routine, actions: members }] : [];
  });
  return { groups, remaining: [...remaining.values()] };
}
