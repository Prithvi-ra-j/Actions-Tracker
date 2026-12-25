import { localDateStr } from '../core/dateHelpers';
import { GROWTH_AREAS } from '../data/growthAreas';
import { habitsRepository, relationsRepository } from './launchRepositories';
import type { GoalRecord } from './launchRepositories';
import type { DocumentRecord } from './repositories';
import { getDatabase, markSnapshotDirty, SQLiteRepository } from './sqlite';

export type Dimension = DocumentRecord & { label: string; archived?: boolean };
export type GoalObservation = DocumentRecord & {
  goalId: string;
  localDate: string;
  recordedAt: string;
  text: string;
  value?: number;
  unit?: string;
};

export const dimensionsRepository = new SQLiteRepository<Dimension>('dimensions');
export const observationsRepository = new SQLiteRepository<GoalObservation>('goalObservations', 'id', [
  { column: 'goalId', value: record => record.goalId },
  { column: 'localDate', value: record => record.localDate },
]);

export function newPlanningId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

export function goalDimensions(goal: GoalRecord): string[] {
  return goal.dimensionIds ?? (goal.domain ? [goal.domain] : []);
}

export async function loadDimensions(goals: GoalRecord[]): Promise<Dimension[]> {
  const saved = await dimensionsRepository.getAll();
  const legacyLabels = new Map<string, string>(GROWTH_AREAS.map(area => [area.key, area.label]));
  legacyLabels.set('discipline', 'Discipline');
  const legacy = new Set(goals.flatMap(goalDimensions));
  return [
    ...saved,
    ...[...legacy].filter(id => !saved.some(dimension => dimension.id === id))
      .map(id => ({ id, label: legacyLabels.get(id) ?? id })),
  ].sort((a, b) => a.label.localeCompare(b.label));
}

export function goalActionRelation(goalId: string, actionId: string) {
  return {
    id: `goal_action:${JSON.stringify([goalId, actionId])}`,
    sourceId: goalId,
    targetId: actionId,
    type: 'goal_action',
  };
}

export async function linkedActions(goalId: string): Promise<Set<string>> {
  return linkedTargets(goalId, 'goal_action');
}

export async function linkedTargets(goalId: string, kind: 'goal_action' | 'goal_workout'): Promise<Set<string>> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ targetId: string }>(
    'SELECT targetId FROM relations WHERE sourceId = ? AND type = ?',
    goalId, kind,
  );
  return new Set(rows.map(row => row.targetId));
}

export async function setGoalWorkout(goalId: string, sessionId: string, linked: boolean) {
  const relation = {
    id: `goal_workout:${JSON.stringify([goalId, sessionId])}`,
    sourceId: goalId, targetId: sessionId, type: 'goal_workout',
  };
  if (!linked) return relationsRepository.delete(relation.id);
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const goal = await transaction.getFirstAsync('SELECT id FROM goals WHERE id = ?', goalId);
    const session = await transaction.getFirstAsync('SELECT id FROM gymSessions WHERE id = ?', sessionId);
    if (!goal || !session) throw new Error('This goal or workout is no longer available.');
    await relationsRepository.write(transaction, relation);
  });
  markSnapshotDirty(db);
}

export async function recentGoalWorkouts(goalId: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ data: string }>(`
    SELECT data FROM gymSessions WHERE id IN (
      SELECT targetId FROM relations WHERE sourceId = ? AND type = 'goal_workout'
    )
    UNION
    SELECT data FROM (
      SELECT data FROM gymSessions ORDER BY date DESC, id DESC LIMIT 20
    )
  `, goalId);
  return rows.map(row => JSON.parse(row.data) as DocumentRecord).sort((a, b) =>
    String(b.date ?? '').localeCompare(String(a.date ?? '')),
  );
}

export async function setGoalAction(goalId: string, actionId: string, linked: boolean) {
  const relation = goalActionRelation(goalId, actionId);
  if (!linked) return relationsRepository.delete(relation.id);
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const goal = await transaction.getFirstAsync('SELECT id FROM goals WHERE id = ?', goalId);
    const action = await transaction.getFirstAsync('SELECT id FROM habits WHERE id = ?', actionId);
    if (!goal || !action) throw new Error('This goal or action is no longer available.');
    await relationsRepository.write(transaction, relation);
  });
  markSnapshotDirty(db);
}

export async function createGoalAction(goalId: string, actionId: string, name: string, oneOff: boolean) {
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    const goal = await transaction.getFirstAsync('SELECT id FROM goals WHERE id = ?', goalId);
    if (!goal) throw new Error('This goal is no longer available.');
    const action = await transaction.getFirstAsync('SELECT id FROM habits WHERE id = ?', actionId);
    if (action) return;
    await habitsRepository.write(transaction, {
      id: actionId,
      name: name.trim(),
      status: 'active',
      domain: '',
      createdAt: new Date().toISOString(),
      frequency: { type: 'daily' },
      reminderEnabled: false,
      ...(oneOff ? { oneOffDate: localDateStr() } : {}),
    });
    await relationsRepository.write(transaction, goalActionRelation(goalId, actionId));
  });
  markSnapshotDirty(db);
}
