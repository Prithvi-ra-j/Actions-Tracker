import type { SQLiteDatabase } from 'expo-sqlite';
import { localDateStr } from '../core/dateHelpers';
import { notifyActivityChanged } from '../core/dataEvents';
import type { LearningRecord } from './launchRepositories';
import { getDatabase, markSnapshotDirty } from './sqlite';

export async function recordLearningPractice(id: string): Promise<{ logId: string; title: string }> {
  const db = await getDatabase();
  const now = new Date();
  const timestamp = now.toISOString();
  const date = localDateStr(now);
  const logId = `learning_practice_${id}_${now.getTime()}_${Math.random().toString(36).slice(2)}`;
  let topicTitle = '';
  await db.withExclusiveTransactionAsync(async transaction => {
    const row = await transaction.getFirstAsync<{ data: string }>('SELECT data FROM learnings WHERE id = ?', id);
    if (!row) throw new Error('Learning topic not found');
    const topic = JSON.parse(row.data) as LearningRecord;
    topicTitle = topic.title?.trim() || 'Learning practice';
    const log = {
      id: logId,
      date,
      axis: 'knowledge',
      type: 'learning_practice',
      learningId: id,
      practicedAt: timestamp,
      title: `Practiced ${topicTitle}`,
    };
    const updated = { ...topic, practiceCount: (topic.practiceCount ?? 0) + 1, lastPracticedAt: timestamp };
    await transaction.runAsync('UPDATE learnings SET data = ? WHERE id = ?', JSON.stringify(updated), id);
    await transaction.runAsync('INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)', log.id, log.date, log.axis, log.type, JSON.stringify(log));
  });
  markSnapshotDirty(db);
  notifyActivityChanged();
  return { logId, title: topicTitle };
}

export async function undoLearningPractice(id: string, logId: string): Promise<boolean> {
  const db = await getDatabase();
  let removed = false;
  await db.withExclusiveTransactionAsync(async transaction => {
    removed = await removeLearningPractice(transaction, id, logId);
  });
  if (removed) {
    markSnapshotDirty(db);
    notifyActivityChanged();
  }
  return removed;
}

export async function removeLearningPractice(transaction: SQLiteDatabase, topicId: string, logId: string): Promise<boolean> {
  const result = await transaction.runAsync(
    "DELETE FROM logs WHERE id = ? AND type = 'learning_practice' AND json_extract(data, '$.learningId') = ?",
    logId, topicId,
  );
  if (!result.changes) return false;

  const row = await transaction.getFirstAsync<{ data: string }>('SELECT data FROM learnings WHERE id = ?', topicId);
  if (!row) return true;
  const topic = JSON.parse(row.data) as LearningRecord;
  const remaining = await transaction.getAllAsync<{ id: string; date: string; practicedAt: string | null }>(`
    SELECT id, date, json_extract(data, '$.practicedAt') AS practicedAt
    FROM logs WHERE type = 'learning_practice' AND json_extract(data, '$.learningId') = ?
  `, topicId);
  const legacyPrefix = `learning_practice_${topicId}_`;
  const dates = remaining.map(entry => {
    if (entry.practicedAt) return entry.practicedAt;
    const legacyMillis = entry.id.startsWith(legacyPrefix) ? entry.id.slice(legacyPrefix.length).match(/^(\d{13})_/) : null;
    return legacyMillis ? new Date(Number(legacyMillis[1])).toISOString() : entry.date;
  });
  const updated = {
    ...topic,
    practiceCount: Math.max(remaining.length, (topic.practiceCount ?? 0) - 1),
    lastPracticedAt: dates.sort().at(-1),
  };
  await transaction.runAsync('UPDATE learnings SET data = ? WHERE id = ?', JSON.stringify(updated), topicId);
  return true;
}
