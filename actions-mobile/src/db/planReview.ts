import { addDays, localDateStr, subtractDays } from '../core/dateHelpers';
import { dimensionIdsFor } from '../core/dimensions';
import { actionCreatedDate, applyInactivePeriod, isActionDue } from '../core/occurrenceEngine';
import { summarizePlan } from '../core/planReview';
import { GoalRecord, goalsRepository, HabitRecord, habitsRepository, OccurrenceRecord, settingsRepository } from './launchRepositories';
import { loadDimensions } from './goalPlanning';
import { getDatabase } from './sqlite';

export async function loadPlanReview(goal?: GoalRecord, end = localDateStr()) {
  const db = await getDatabase();
  const days = Array.from({ length: 7 }, (_, index) => subtractDays(end, 6 - index));
  const start = days[0]!;
  const exclusiveEnd = addDays(end, 1);
  const [rows, actions, settings] = await Promise.all([
    db.getAllAsync<{ data: string }>(`
    SELECT occurrence.data FROM habitOccurrences occurrence
    WHERE occurrence.scheduledFor >= ? AND occurrence.scheduledFor < ?
      ${goal ? `AND EXISTS (
        SELECT 1 FROM relations link WHERE link.sourceId = ?
          AND link.targetId = occurrence.habitId AND link.type = 'goal_action'
      )` : ''}
    `, start, exclusiveEnd, ...(goal ? [goal.id] : [])),
    goal ? db.getAllAsync<{ data: string }>(`
      SELECT data FROM habits WHERE id IN (SELECT targetId FROM relations WHERE sourceId = ? AND type = 'goal_action')
    `, goal.id).then(items => items.map(item => JSON.parse(item.data) as HabitRecord)) : habitsRepository.readAll(db),
    settingsRepository.readAll(db),
  ]);
  const actionById = new Map(actions.map(action => [action.id, action]));
  const occurrences = rows.map(({ data }) => {
    const occurrence = JSON.parse(data) as OccurrenceRecord;
    return applyInactivePeriod(occurrence, actionById.get(occurrence.habitId));
  });
  const recorded = new Map<string, Set<string>>();
  for (const item of occurrences) {
    let dates = recorded.get(item.habitId);
    if (!dates) recorded.set(item.habitId, dates = new Set());
    dates.add(item.scheduledFor.slice(0, 10));
  }
  const restDates = new Set(settings.flatMap(({ key, value }) => {
    if (key === 'restDay' && typeof value === 'string') return [value];
    if (key.startsWith('restDay:') && (value === true || value === 'true')) return [key.slice('restDay:'.length)];
    return [];
  }));
  const missing = [];
  for (const action of actions) {
    if (action.status !== 'active' && !action.inactivePeriods?.some(period => !period.until)) continue;
    const createdOn = actionCreatedDate(action) ?? action.oneOffDate;
    if (!createdOn) continue;
    for (const day of days) {
      if (day < createdOn || recorded.get(action.id)?.has(day) || !isActionDue(action, day)) continue;
      if (!action.scheduleRevisions?.length && action.scheduleChangedAt && day < action.scheduleChangedAt) continue;
      missing.push({ habitId: action.id, scheduledFor: day, status: restDates.has(day) ? 'excused' : 'unknown' });
    }
  }
  return summarizePlan([...occurrences, ...missing], start, end);
}

export async function countWorkoutEvidence(end = localDateStr()) {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ total: number }>(
    'SELECT COUNT(*) AS total FROM gymSessions WHERE date >= ? AND date < ?',
    subtractDays(end, 6), addDays(end, 1),
  );
  return row?.total ?? 0;
}

export async function loadReviewDimensions() {
  const db = await getDatabase();
  const [goals, actions] = await Promise.all([goalsRepository.readAll(db), habitsRepository.readAll(db)]);
  const dimensions = await loadDimensions([...goals, ...actions]);
  const activeGoals = goals.filter(goal => goal.status !== 'archived');
  const activeActions = actions.filter(action => action.status !== 'archived');
  return dimensions.filter(item => !item.archived).map(dimension => ({
    ...dimension,
    goals: activeGoals.filter(goal => dimensionIdsFor(goal).includes(dimension.id)),
    actions: activeActions.filter(action => dimensionIdsFor(action).includes(dimension.id)),
  }));
}
