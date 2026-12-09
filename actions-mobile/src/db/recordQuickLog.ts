import { localDateStr } from '../core/dateHelpers';
import { QuickLogKind } from '../core/parseQuickLog';
import { getDatabase } from './sqlite';

export type QuickLogEntry = { kind: QuickLogKind; text: string; value: number | null; unit: string | null; axis: string };

export async function recordQuickLog(entry: QuickLogEntry) {
  if (!entry.text.trim() || !entry.axis || (entry.value !== null && (!Number.isFinite(entry.value) || entry.value < 0))) throw new Error('Invalid entry');
  const workout = ['run', 'walk', 'workout'].includes(entry.kind);
  const now = new Date();
  const date = localDateStr(now);
  const occurredAt = now.toISOString();
  const id = `quick_${now.getTime()}_${Math.random().toString(36).slice(2)}`;
  const factType = workout ? 'body.training.session' : entry.kind === 'sleep' && entry.value !== null ? 'body.recovery.sleep' : null;
  const factId = factType ? `${id}_fact` : null;
  const type = workout ? 'gym_session' : entry.kind === 'reading' ? 'learning_practice' : entry.kind === 'note' ? 'manual_evidence' : entry.kind;
  const axis = workout || ['sleep', 'water', 'meal'].includes(entry.kind) ? 'body' : entry.kind === 'reading' ? 'knowledge' : entry.axis;
  const log = { id, date, axis, type, title: entry.text.trim(), value: entry.text.trim(), amount: entry.value, unit: entry.unit, ...(workout ? { sessionId: id } : {}), ...(factId ? { meta: { factId } } : {}) };
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    await transaction.runAsync('INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)', id, date, axis, type, JSON.stringify(log));
    if (workout) {
      const session = { id, date, axis: 'body', title: entry.text.trim(), minutes: entry.kind === 'workout' && entry.unit === 'min' ? entry.value : null, supportingFactIds: factId ? [factId] : [] };
      await transaction.runAsync('INSERT INTO gymSessions (id, date, axis, data) VALUES (?, ?, ?, ?)', id, date, 'body', JSON.stringify(session));
    }
    if (factId && factType) {
      const fact = { id: factId, schemaVersion: 1, type: factType, objectId: id, value: entry.value, meta: { domain: 'body', sessionType: entry.text.trim(), durationMinutes: entry.kind === 'workout' && entry.unit === 'min' ? entry.value : null }, context: {}, source: { type: 'manual' }, occurredAt, recordedAt: occurredAt, localDate: date, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', correctionOf: null, supersedes: null };
      await transaction.runAsync('INSERT INTO facts (id, type, objectId, localDate, data) VALUES (?, ?, ?, ?, ?)', factId, factType, id, date, JSON.stringify(fact));
    }
  });
}