import { localDateStr, parseLocalDate } from '../core/dateHelpers';
import { createOccurrenceRecord, isActionInactiveOn } from '../core/occurrenceEngine';
import { habitsRepository, occurrencesRepository, settingsRepository } from './launchRepositories';
import type { HabitRecord, OccurrenceRecord } from './launchRepositories';
import { getDatabase, markSnapshotDirty } from './sqlite';

export type PlannedActionChange = {
  before: OccurrenceRecord;
  after: OccurrenceRecord;
  createdDestination?: OccurrenceRecord;
};

export class ActionScheduleError extends Error {}

export function latestScheduleUndo(occurrences: readonly OccurrenceRecord[], day: string): PlannedActionChange[] {
  const candidates = occurrences.filter(item => item.scheduledFor === day && item.scheduleUndo);
  const latest = Math.max(...candidates.map(item => item.scheduleUndo!.changedAt));
  return candidates.filter(item => item.scheduleUndo!.changedAt === latest).map(after => ({
    after, before: after.scheduleUndo!.before,
    createdDestination: after.scheduleUndo!.createdDestination,
  }));
}

type ActionStatusState = Pick<HabitRecord, 'status' | 'inactivePeriods'>;
export type ActionStatusChange = { id: string; before: ActionStatusState; after: ActionStatusState };

export async function setActionsStatus(ids: readonly string[], status: HabitRecord['status'], date = localDateStr()) {
  const db = await getDatabase();
  const changes: ActionStatusChange[] = [];
  await db.withExclusiveTransactionAsync(async transaction => {
    for (const id of new Set(ids)) {
      const action = await habitsRepository.read(transaction, id);
      if (!action || action.status === status) continue;
      const periods = [...(action.inactivePeriods ?? [])];
      const open = periods.at(-1);
      if (status === 'active' && open && !open.until) {
        periods.pop();
        if (open.from < date) periods.push({ ...open, until: date });
      } else if (status !== 'active' && (!open || open.until)) {
        periods.push({ from: date });
      }
      const after = { status, inactivePeriods: periods };
      await habitsRepository.write(transaction, { ...action, ...after });
      changes.push({ id, before: { status: action.status, inactivePeriods: action.inactivePeriods }, after });
    }
  });
  if (changes.length) markSnapshotDirty(db);
  return changes;
}

export async function setActionStatus(id: string, status: HabitRecord['status'], date = localDateStr()) {
  await setActionsStatus([id], status, date);
}

export async function undoActionStatusChanges(changes: readonly ActionStatusChange[]) {
  if (!changes.length) return false;
  const db = await getDatabase();
  let restored = false;
  await db.withExclusiveTransactionAsync(async transaction => {
    const updates = [];
    for (const { id, before, after } of changes) {
      const current = await habitsRepository.read(transaction, id);
      if (current?.status !== after.status || JSON.stringify(current.inactivePeriods) !== JSON.stringify(after.inactivePeriods)) return;
      updates.push({ ...current, ...before });
    }
    for (const action of updates) await habitsRepository.write(transaction, action);
    restored = true;
  });
  if (restored) markSnapshotDirty(db);
  return restored;
}

export async function deleteAction(id: string) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    await transaction.runAsync('DELETE FROM habitOccurrences WHERE habitId = ?', id);
    await transaction.runAsync("DELETE FROM relations WHERE targetId = ? AND type = 'goal_action'", id);
    await habitsRepository.remove(transaction, id);
  });
  markSnapshotDirty(db);
}

export async function changePlannedActions(
  ids: readonly string[],
  change: 'skip' | { moveTo: string },
  { todayOnly }: { todayOnly?: string } = {},
) {
  const nextDay = change === 'skip' ? null : change.moveTo;
  if (nextDay !== null && (!parseLocalDate(nextDay) || nextDay <= localDateStr())) {
    throw new ActionScheduleError('Choose a future date.');
  }
  const db = await getDatabase();
  const changes: PlannedActionChange[] = [];
  const changedAt = Date.now();
  await db.withExclusiveTransactionAsync(async transaction => {
    if (todayOnly && todayOnly !== localDateStr()) {
      throw new ActionScheduleError('The date changed. Open Today again to see the current plan.');
    }
    if (nextDay) {
      const restDay = await settingsRepository.read(transaction, `restDay:${nextDay}`);
      const latestRestDay = await settingsRepository.read(transaction, 'restDay');
      if (restDay?.value === true || restDay?.value === 'true' || latestRestDay?.value === nextDay) {
        throw new ActionScheduleError('Choose a day without planned rest.');
      }
    }
    for (const id of ids) {
      const current = await occurrencesRepository.read(transaction, id);
      if (!current || (current.status !== 'expected' && current.status !== 'unknown')) continue;
      if (todayOnly && current.scheduledFor.slice(0, 10) !== todayOnly) continue;
      const action = await habitsRepository.read(transaction, current.habitId);
      if (!action || isActionInactiveOn(action, current.scheduledFor.slice(0, 10))) continue;
      if (todayOnly && action.status !== 'active') continue;
      let createdDestination: OccurrenceRecord | undefined;
      if (nextDay) {
        if (action.status !== 'active' || isActionInactiveOn(action, nextDay)) {
          throw new ActionScheduleError('Choose a day when this action is active.');
        }
        const existing = await transaction.getFirstAsync<{ data: string }>(
          'SELECT data FROM habitOccurrences WHERE habitId = ? AND scheduledFor = ?',
          current.habitId, nextDay,
        );
        if (existing && (JSON.parse(existing.data) as OccurrenceRecord).status !== 'expected') {
          throw new ActionScheduleError('There is already a recorded check-in on that day.');
        }
        if (!existing) {
          createdDestination = createOccurrenceRecord({
            habitId: current.habitId, scheduledFor: nextDay, status: 'expected', reason: 'rescheduled',
          });
          await occurrencesRepository.write(transaction, createdDestination);
        }
      }
      const after: OccurrenceRecord = {
        ...current, status: nextDay ? 'excused' : 'missed',
        reason: nextDay ? 'parked' : 'skipped',
        ...(nextDay ? { rescheduledTo: nextDay } : {}),
        scheduleUndo: { changedAt, before: current, createdDestination },
      };
      await occurrencesRepository.write(transaction, after);
      changes.push({ before: current, after, createdDestination });
    }
  });
  if (changes.length) markSnapshotDirty(db);
  return changes;
}

export async function undoPlannedActions(changes: readonly PlannedActionChange[]) {
  if (!changes.length) return false;
  const db = await getDatabase();
  let undone = false;
  await db.withExclusiveTransactionAsync(async transaction => {
    const sourceIds = new Set(changes.map(change => change.before.id));
    for (const { before, after, createdDestination } of changes) {
      const source = await occurrencesRepository.read(transaction, before.id);
      if (JSON.stringify(source) !== JSON.stringify(after)) return;
      if (!after.rescheduledTo) continue;
      const destination = await transaction.getFirstAsync<{ data: string }>(
        'SELECT data FROM habitOccurrences WHERE habitId = ? AND scheduledFor = ?',
        before.habitId, after.rescheduledTo,
      );
      const record = destination ? JSON.parse(destination.data) as OccurrenceRecord : null;
      if (record?.status !== 'expected') return;
      if (!createdDestination) continue;
      if (JSON.stringify(record) !== JSON.stringify(createdDestination)) return;
      const otherSources = await transaction.getAllAsync<{ id: string }>(
        "SELECT id FROM habitOccurrences WHERE habitId = ? AND json_extract(data, '$.rescheduledTo') = ?",
        before.habitId, after.rescheduledTo,
      );
      if (otherSources.some(item => !sourceIds.has(item.id))) return;
    }
    for (const { before, createdDestination } of changes) {
      await occurrencesRepository.write(transaction, before);
      if (createdDestination) await occurrencesRepository.remove(transaction, createdDestination.id);
    }
    undone = true;
  });
  if (undone) markSnapshotDirty(db);
  return undone;
}

export async function setActionRestDay(date: string, resting: boolean) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const datedKey = 'restDay:' + date;
    if (resting) {
      await settingsRepository.write(transaction, { id: 'restDay', key: 'restDay', value: date });
      await settingsRepository.write(transaction, { id: datedKey, key: datedKey, value: true });
    } else {
      const latest = await settingsRepository.read(transaction, 'restDay');
      if (latest?.value === date) await settingsRepository.remove(transaction, 'restDay');
      await settingsRepository.remove(transaction, datedKey);
      await settingsRepository.remove(transaction, 'restReason:' + date);
    }
    const rows = await transaction.getAllAsync<{ data: string }>(
      'SELECT data FROM habitOccurrences WHERE scheduledFor = ?',
      date,
    );
    for (const row of rows) {
      const current = JSON.parse(row.data) as OccurrenceRecord;
      if (resting && (current.status === 'expected' || current.status === 'unknown')) {
        await occurrencesRepository.write(transaction, { ...current, status: 'excused', reason: 'rest_day' });
      } else if (!resting && current.status === 'excused' && current.reason === 'rest_day') {
        await occurrencesRepository.write(transaction, { ...current, status: 'expected', reason: null });
      }
    }
  });
  markSnapshotDirty(db);
}
