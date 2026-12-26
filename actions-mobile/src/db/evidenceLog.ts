import { getDatabase } from './sqlite';
import { DocumentRecord } from './repositories';
import { logsRepository } from './launchRepositories';
import { notifyActivityChanged } from '../core/dataEvents';

export type EvidenceLogRecord = DocumentRecord & {
  date?: string;
  type?: string;
  axis?: string;
  title?: string;
  value?: string;
  detail?: string;
  learningId?: string;
  sessionId?: string;
  meta?: { factId?: string; supportingFactIds?: string[]; [key: string]: unknown };
};

const VISIBLE_EVIDENCE_TYPES = new Set([
  'manual_evidence', 'learning_practice', 'gym_session', 'journal_entry',
  'master_copy', 'finished_piece', 'personal_record',
]);

export async function listEvidenceLog(): Promise<EvidenceLogRecord[]> {
  return (await logsRepository.getAll())
    .filter((entry): entry is EvidenceLogRecord => typeof entry.type === 'string' && VISIBLE_EVIDENCE_TYPES.has(entry.type))
    .sort((first, second) => String(second.date ?? '').localeCompare(String(first.date ?? '')));
}

export async function updateEvidenceLog(id: string, title: string) {
  const cleanTitle = title.trim();
  if (!cleanTitle || cleanTitle.length > 160) throw new Error('Use a title between 1 and 160 characters.');
  const log = await logsRepository.getById(id) as EvidenceLogRecord | null;
  if (!log) throw new Error('This evidence entry is no longer available.');
  const previousTitle = log.title ?? log.value;
  const updated: EvidenceLogRecord = {
    ...log,
    title: cleanTitle,
    ...(typeof log.value === 'string' && log.value === previousTitle ? { value: cleanTitle } : {}),
  };
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    await transaction.runAsync('UPDATE logs SET data = ? WHERE id = ?', JSON.stringify(updated), id);
    if (log.sessionId) {
      const sessionRow = await transaction.getFirstAsync<{ data: string }>('SELECT data FROM gymSessions WHERE id = ?', log.sessionId);
      if (sessionRow) {
        const session = JSON.parse(sessionRow.data) as DocumentRecord;
        await transaction.runAsync('UPDATE gymSessions SET data = ? WHERE id = ?', JSON.stringify({ ...session, title: cleanTitle }), log.sessionId);
      }
    }
    const factId = log.meta?.factId;
    if (factId) {
      const factRow = await transaction.getFirstAsync<{ data: string }>('SELECT data FROM facts WHERE id = ?', factId);
      if (factRow) {
        const fact = JSON.parse(factRow.data) as DocumentRecord & { meta?: Record<string, unknown> };
        await transaction.runAsync('UPDATE facts SET data = ? WHERE id = ?', JSON.stringify({
          ...fact,
          meta: fact.meta ? { ...fact.meta, sessionType: cleanTitle } : fact.meta,
        }), factId);
      }
    }
  });
  void import('./snapshots').then(({ markDatabaseDirty }) => markDatabaseDirty());
  notifyActivityChanged();
  return updated;
}

export async function deleteEvidenceLog(id: string) {
  const log = await logsRepository.getById(id) as EvidenceLogRecord | null;
  if (!log) return;
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    await transaction.runAsync('DELETE FROM logs WHERE id = ?', id);
    const linkedFactIds = new Set([
      ...(log.meta?.factId ? [log.meta.factId] : []),
      ...(log.meta?.supportingFactIds ?? []),
    ]);
    if (log.sessionId) {
      const sessionRow = await transaction.getFirstAsync<{ data: string }>('SELECT data FROM gymSessions WHERE id = ?', log.sessionId);
      if (sessionRow) {
        const session = JSON.parse(sessionRow.data) as DocumentRecord & { supportingFactIds?: string[] };
        for (const factId of session.supportingFactIds ?? []) linkedFactIds.add(factId);
      }
      await transaction.runAsync('DELETE FROM gymSessions WHERE id = ?', log.sessionId);
      await transaction.runAsync("DELETE FROM relations WHERE targetId = ? AND type = 'goal_workout'", log.sessionId);
    }
    for (const factId of linkedFactIds) await transaction.runAsync('DELETE FROM facts WHERE id = ?', factId);
    if (log.learningId) {
      const learningRow = await transaction.getFirstAsync<{ data: string }>('SELECT data FROM learnings WHERE id = ?', log.learningId);
      if (learningRow) {
        const learning = JSON.parse(learningRow.data) as DocumentRecord & { practiceCount?: number };
        if (typeof learning.practiceCount === 'number') {
          const practiceCount = Math.max(0, learning.practiceCount - 1);
          await transaction.runAsync(
            'UPDATE learnings SET data = ? WHERE id = ?',
            JSON.stringify({ ...learning, practiceCount, ...(practiceCount === 0 ? { lastPracticedAt: undefined } : {}) }),
            log.learningId,
          );
        }
      }
    }
  });
  void import('./snapshots').then(({ markDatabaseDirty }) => markDatabaseDirty());
  notifyActivityChanged();
}
