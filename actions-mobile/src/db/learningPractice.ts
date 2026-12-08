import { localDateStr } from '../core/dateHelpers';
import { LearningRecord } from './launchRepositories';
import { getDatabase } from './sqlite';

export async function recordLearningPractice(id: string) {
  const db = await getDatabase();
  const now = new Date();
  const timestamp = now.toISOString();
  const date = localDateStr(now);
  const log = { id: `learning_practice_${id}_${now.getTime()}_${Math.random().toString(36).slice(2)}`, date, axis: 'knowledge', type: 'learning_practice', learningId: id };
  await db.withExclusiveTransactionAsync(async transaction => {
    const row = await transaction.getFirstAsync<{ data: string }>('SELECT data FROM learnings WHERE id = ?', id);
    if (!row) throw new Error('Learning topic not found');
    const topic = JSON.parse(row.data) as LearningRecord;
    const updated = { ...topic, practiceCount: (topic.practiceCount ?? 0) + 1, lastPracticedAt: timestamp };
    await transaction.runAsync('UPDATE learnings SET data = ? WHERE id = ?', JSON.stringify(updated), id);
    await transaction.runAsync('INSERT INTO logs (id, date, axis, type, data) VALUES (?, ?, ?, ?, ?)', log.id, log.date, log.axis, log.type, JSON.stringify(log));
  });
}