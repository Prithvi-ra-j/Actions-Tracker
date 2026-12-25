import { addDays, localDateStr, subtractDays } from '../core/dateHelpers';
import { summarizePlan } from '../core/planReview';
import { GoalRecord, goalsRepository, OccurrenceRecord } from './launchRepositories';
import { goalDimensions, loadDimensions } from './goalPlanning';
import { getDatabase } from './sqlite';

export async function loadPlanReview(goal?: GoalRecord, end = localDateStr()) {
  const db = await getDatabase();
  const start = subtractDays(end, 6);
  const exclusiveEnd = addDays(end, 1);
  const rows = goal
    ? await db.getAllAsync<{ data: string }>(`
        SELECT occurrence.data FROM habitOccurrences occurrence
        WHERE occurrence.scheduledFor >= ? AND occurrence.scheduledFor < ?
          AND EXISTS (
            SELECT 1 FROM relations link WHERE link.sourceId = ?
              AND link.targetId = occurrence.habitId AND link.type = 'goal_action'
          )
      `, start, exclusiveEnd, goal.id)
    : await db.getAllAsync<{ data: string }>(
      'SELECT data FROM habitOccurrences WHERE scheduledFor >= ? AND scheduledFor < ?',
      start, exclusiveEnd,
    );
  return summarizePlan(rows.map(row => JSON.parse(row.data) as OccurrenceRecord), start, end);
}

export async function loadReviewDimensions() {
  const goals = await goalsRepository.getAll();
  const dimensions = await loadDimensions(goals);
  return dimensions.filter(item => !item.archived).map(dimension => ({
    ...dimension,
    goals: goals.filter(goal => goal.status !== 'archived' && goalDimensions(goal).includes(dimension.id)),
  }));
}
