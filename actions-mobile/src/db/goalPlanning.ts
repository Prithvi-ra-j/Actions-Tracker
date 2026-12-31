import { localDateStr } from '../core/dateHelpers';
import { dimensionIdsFor, type DimensionAssignments } from '../core/dimensions';
import { GROWTH_AREAS } from '../data/growthAreas';
import { goalsRepository, habitsRepository, relationsRepository } from './launchRepositories';
import type { DocumentRecord } from './repositories';
import { getDatabase, markSnapshotDirty, SQLiteRepository } from './sqlite';

export type Dimension = DocumentRecord & { label: string; archived?: boolean };
export type GoalObservationSource = 'self_reported' | 'workout_link';
export type GoalObservation = DocumentRecord & {
  goalId: string;
  localDate: string;
  recordedAt: string;
  text: string;
  value?: number;
  unit?: string;
  source?: GoalObservationSource;
  correctionOf?: string;
  editedAt?: string;
  retracted?: boolean;
};

export function activeObservations(list: readonly GoalObservation[]): GoalObservation[] {
  const superseded = new Set(list.flatMap(item => (item.correctionOf && !item.retracted ? [item.correctionOf] : [])));
  return list.filter(item => !item.retracted && !superseded.has(item.id));
}

export function observationSourceLabel(item: Pick<GoalObservation, 'source' | 'correctionOf' | 'editedAt'>): string {
  const base = item.source === 'workout_link' ? 'Workout link' : 'Self-reported';
  return item.correctionOf || item.editedAt ? `${base} · Edited` : base;
}

export const dimensionsRepository = new SQLiteRepository<Dimension>('dimensions');
export const observationsRepository = new SQLiteRepository<GoalObservation>('goalObservations', 'id', [
  { column: 'goalId', value: record => record.goalId },
  { column: 'localDate', value: record => record.localDate },
]);

export function newPlanningId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2)}`;
}

export async function loadDimensions(plans?: readonly DimensionAssignments[]): Promise<Dimension[]> {
  const db = await getDatabase();
  const saved = await dimensionsRepository.readAll(db);
  const records = plans ?? (await Promise.all([goalsRepository.readAll(db), habitsRepository.readAll(db)])).flat();
  const legacyLabels = new Map<string, string>(GROWTH_AREAS.map(area => [area.key, area.label]));
  legacyLabels.set('discipline', 'Discipline');
  const retired = new Map([['creativity', 'Creation'], ['social', 'Connection']]);
  const catalog = new Map(saved.map(dimension => [dimension.id, dimension]));
  for (const record of records) {
    const { domain, secondaryDomain } = record;
    for (const id of [...dimensionIdsFor(record), ...dimensionIdsFor({ domain, secondaryDomain })]) {
      if (catalog.has(id)) continue;
      const retiredLabel = retired.get(id);
      catalog.set(id, { id, label: legacyLabels.get(id) ?? retiredLabel ?? id, ...(retiredLabel ? { archived: true } : {}) });
    }
  }
  return [...catalog.values()].sort((a, b) => a.label.localeCompare(b.label));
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
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    if (!linked) {
      await relationsRepository.remove(transaction, relation.id);
      return;
    }
    const goal = await transaction.getFirstAsync('SELECT id FROM goals WHERE id = ?', goalId);
    const session = await transaction.getFirstAsync('SELECT id FROM gymSessions WHERE id = ?', sessionId);
    if (!goal || !session) throw new Error('This goal or workout is no longer available.');
    await relationsRepository.write(transaction, relation);
  });
  markSnapshotDirty(db);
}

export async function recentGoalWorkouts(goalId: string) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ data: string; source: string }>(`
    SELECT session.data, CASE
      WHEN EXISTS (SELECT 1 FROM logs WHERE id = session.id AND type = 'gym_session') THEN 'Quick Log'
      WHEN EXISTS (SELECT 1 FROM logs WHERE id = session.id || '_log' AND type = 'gym_session') THEN 'Train'
      ELSE 'Vitality'
    END AS source FROM gymSessions session WHERE session.id IN (
      SELECT targetId FROM relations WHERE sourceId = ? AND type = 'goal_workout'
      UNION SELECT id FROM (SELECT id FROM gymSessions ORDER BY date DESC, id DESC LIMIT 20)
    ) ORDER BY session.date DESC, session.id DESC
  `, goalId);
  return rows.map(row => ({ record: JSON.parse(row.data) as DocumentRecord, source: row.source }));
}

export async function setGoalAction(goalId: string, actionId: string, linked: boolean) {
  const relation = goalActionRelation(goalId, actionId);
  const db = await getDatabase();
  await db.withExclusiveTransactionAsync(async transaction => {
    if (!linked) {
      await relationsRepository.remove(transaction, relation.id);
      return;
    }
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
      createdLocalDate: localDateStr(),
      frequency: { type: 'daily' },
      reminderEnabled: false,
      ...(oneOff ? { oneOffDate: localDateStr() } : {}),
    });
    await relationsRepository.write(transaction, goalActionRelation(goalId, actionId));
  });
  markSnapshotDirty(db);
}
