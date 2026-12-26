import { localDateStr } from '../core/dateHelpers';
import { dimensionIdsFor } from '../core/dimensions';
import { completeOccurrence, isActionInactiveOn } from '../core/occurrenceEngine';
import { QuickLogKind } from '../core/parseQuickLog';
import type { SQLiteDatabase } from 'expo-sqlite';
import { HabitRecord, habitsRepository, occurrencesRepository } from './launchRepositories';
import { getDatabase, markSnapshotDirty } from './sqlite';

export type QuickLogEntry = { kind: QuickLogKind; text: string; value: number | null; unit: string | null; axis: string };

type QuickLogLink = { habit: HabitRecord; occurrenceId: string };

export async function recordQuickLog(entry: QuickLogEntry, intentId?: string) {
  await recordQuickLogs([entry], intentId);
}

export async function recordQuickLogs(
  entries: readonly QuickLogEntry[],
  intentId?: string,
  links: readonly QuickLogLink[] = [],
) {
  if (!entries.length || entries.some(entry => !entry.text.trim() || !entry.axis ||
      (entry.value !== null && (!Number.isFinite(entry.value) || entry.value < 0)))) throw new Error('Invalid entry');
  const now = new Date();
  const intent = intentId ?? `quick_${now.getTime()}_${Math.random().toString(36).slice(2)}`;
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    let changed = false;
    for (const [index, entry] of entries.entries()) {
      const id = entries.length === 1 ? intent : `${intent}:${index}`;
      if (await writeQuickLog(transaction, entry, id, now)) changed = true;
    }
    if (!changed) return;
    for (const { habit, occurrenceId } of links) {
      const current = await occurrencesRepository.read(transaction, occurrenceId);
      if (!current || current.habitId !== habit.id ||
          (current.status !== 'expected' && current.status !== 'unknown')) continue;
      const savedHabit = await habitsRepository.read(transaction, habit.id);
      if (!savedHabit || isActionInactiveOn(savedHabit, current.scheduledFor.slice(0, 10))) continue;
      await occurrencesRepository.write(transaction, completeOccurrence({ ...current, dimensionIds: dimensionIdsFor(savedHabit) }, {
        primary: savedHabit.domain, secondary: savedHabit.secondaryDomain, primaryShare: savedHabit.primaryShare,
      }, 'full', savedHabit.tinyVersion, now.toISOString()));
    }
  });
  markSnapshotDirty(db);
}

async function writeQuickLog(transaction: SQLiteDatabase, entry: QuickLogEntry, id: string, now: Date) {
  const workout = ['run', 'walk', 'workout'].includes(entry.kind);
  const date = localDateStr(now);
  const occurredAt = now.toISOString();
  const factType = workout ? 'body.training.session' : entry.kind === 'sleep' && entry.value !== null ? 'body.recovery.sleep' : null;
  const factId = factType ? `${id}_fact` : null;
  const type = workout ? 'gym_session' : entry.kind === 'reading' ? 'learning_practice' : entry.kind === 'note' ? 'manual_evidence' : entry.kind;
  const axis = workout || ['sleep', 'water', 'meal'].includes(entry.kind) ? 'body' : entry.kind === 'reading' ? 'knowledge' : entry.axis;
  const log = { id, date, axis, type, title: entry.text.trim(), value: entry.text.trim(), amount: entry.value, unit: entry.unit, ...(workout ? { sessionId: id } : {}), ...(factId ? { meta: { factId } } : {}) };
    const inserted = await transaction.runAsync('INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING', id, date, axis, type, JSON.stringify(log));
    if (inserted.changes === 0) return false;
    if (workout) {
      const session = { id, date, axis: 'body', title: entry.text.trim(), minutes: entry.kind === 'workout' && entry.unit === 'min' ? entry.value : null, supportingFactIds: factId ? [factId] : [] };
      await transaction.runAsync('INSERT INTO gymSessions (id, date, axis, data) VALUES (?, ?, ?, ?)', id, date, 'body', JSON.stringify(session));
    }
    if (factId && factType) {
      const fact = { id: factId, schemaVersion: 1, type: factType, objectId: id, value: entry.value, meta: { domain: 'body', sessionType: entry.text.trim(), durationMinutes: entry.kind === 'workout' && entry.unit === 'min' ? entry.value : null }, context: {}, source: { type: 'manual' }, occurredAt, recordedAt: occurredAt, localDate: date, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', correctionOf: null, supersedes: null };
      await transaction.runAsync('INSERT INTO facts (id, type, objectId, localDate, data) VALUES (?, ?, ?, ?, ?)', factId, factType, id, date, JSON.stringify(fact));
    }
  return true;
}
