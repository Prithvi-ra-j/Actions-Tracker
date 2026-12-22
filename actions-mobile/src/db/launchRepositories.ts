import { SQLiteRepository } from './sqlite';
import { DocumentRecord } from './repositories';

export type HabitRecord = DocumentRecord & {
  name: string;
  domain: 'body' | 'discipline' | 'knowledge' | 'social' | 'creativity' | 'strategy';
  status: 'active' | 'paused' | 'archived';
  frequency: { type: 'daily' } | { type: 'weekly' | 'custom'; days: number[] };
  cue?: string;
  tinyVersion?: string;
  reminderEnabled?: boolean;
  reminderTime?: string;
  createdAt?: string;
  scheduleChangedAt?: string;
  secondaryDomain?: string;
  primaryShare?: number;
};

export type OccurrenceRecord = DocumentRecord & {
  habitId: string;
  scheduledFor: string;
  status: 'expected' | 'completed' | 'excused' | 'unknown' | 'missed';
  completedAt?: string | null;
  completionVersion?: 'full' | 'tiny';
  completionVersionText?: string | null;
  reason?: string | null;
  attribution?: { primary: string; secondary?: string; primaryShare?: number };
};

export type GoalTarget = { id: string; text: string; completed: boolean; completionId?: string | null; completedOn?: string | null; completedAxis?: string | null };

export type GoalRecord = DocumentRecord & {
  title: string;
  domain: string;
  status: 'active' | 'paused' | 'completed';
  targets?: GoalTarget[];
};

export type LearningRecord = DocumentRecord & {
  title: string;
  topic: string;
  status: 'active' | 'archived';
  practiceCount?: number;
  lastPracticedAt?: string;
};

export type SettingRecord = DocumentRecord & {
  key: string;
  value: unknown;
};

export type AuditFindingState = {
  status: 'open' | 'ignored';
  reason?: string;
  updatedAt?: string;
};

export type AuditRecord = DocumentRecord & {
  period: { start: string; end: string };
  domains: string[];
  scoreChanges: { domain: string; previous: number; current: number; delta: number }[];
  wins: string[];
  failures: string[];
  contradictions: string[];
  patterns: string[];
  risks: string[];
  recommendations: string[];
  nextPeriodFocus: string[];
  supportingEvidenceIds: string[];
  findingStates?: Record<string, AuditFindingState>;
  analysisVersion: string;
  createdAt: string;
};

export const habitsRepository = new SQLiteRepository<HabitRecord>('habits', 'id', [
  { column: 'domain', value: record => record.domain },
  { column: 'status', value: record => record.status },
]);

export const occurrencesRepository = new SQLiteRepository<OccurrenceRecord>('habitOccurrences', 'id', [
  { column: 'habitId', value: record => record.habitId },
  { column: 'scheduledFor', value: record => record.scheduledFor },
  { column: 'status', value: record => record.status },
]);

export const goalsRepository = new SQLiteRepository<GoalRecord>('goals', 'id', [
  { column: 'domain', value: record => record.domain },
  { column: 'status', value: record => record.status },
]);

export const learningsRepository = new SQLiteRepository<LearningRecord>('learnings', 'id', [
  { column: 'topic', value: record => record.topic },
  { column: 'status', value: record => record.status },
]);

export const settingsRepository = new SQLiteRepository<SettingRecord>('settings', 'key');
export const appMetaRepository = new SQLiteRepository<DocumentRecord>('appMeta', 'key');
export const axisConfigRepository = new SQLiteRepository<DocumentRecord>('axis_config', 'key');
export const logsRepository = new SQLiteRepository<DocumentRecord>('logs', 'id', [
  { column: 'date', value: record => typeof record.date === 'string' ? record.date : null },
  { column: 'axis', value: record => typeof record.axis === 'string' ? record.axis : null },
  { column: 'type', value: record => typeof record.type === 'string' ? record.type : null },
]);
export const milestonesRepository = new SQLiteRepository<DocumentRecord>('milestones', 'id', [
  { column: 'goalId', value: record => typeof record.goalId === 'string' ? record.goalId : null },
  { column: 'status', value: record => typeof record.status === 'string' ? record.status : null },
]);
export const evidenceRepository = new SQLiteRepository<DocumentRecord>('evidence', 'id', [
  { column: 'type', value: record => typeof record.type === 'string' ? record.type : null },
  { column: 'objectId', value: record => typeof record.objectId === 'string' ? record.objectId : null },
]);
export const factsRepository = new SQLiteRepository<DocumentRecord>('facts', 'id', [
  { column: 'type', value: record => typeof record.type === 'string' ? record.type : null },
  { column: 'objectId', value: record => typeof record.objectId === 'string' ? record.objectId : null },
  { column: 'localDate', value: record => typeof record.localDate === 'string' ? record.localDate : null },
]);
export const statSnapshotsRepository = new SQLiteRepository<DocumentRecord>('statSnapshots', 'id', [
  { column: 'axis', value: record => typeof record.axis === 'string' ? record.axis : null },
  { column: 'date', value: record => typeof record.date === 'string' ? record.date : null },
]);
export const lifeObjectsRepository = new SQLiteRepository<DocumentRecord>('lifeObjects', 'id', [
  { column: 'type', value: record => typeof record.type === 'string' ? record.type : null },
  { column: 'status', value: record => typeof record.status === 'string' ? record.status : null },
]);
export const relationsRepository = new SQLiteRepository<DocumentRecord>('relations', 'id', [
  { column: 'sourceId', value: record => typeof record.sourceId === 'string' ? record.sourceId : null },
  { column: 'targetId', value: record => typeof record.targetId === 'string' ? record.targetId : null },
  { column: 'type', value: record => typeof record.type === 'string' ? record.type : null },
]);
export const booksRepository = new SQLiteRepository<DocumentRecord>('books', 'id', [
  { column: 'status', value: record => typeof record.status === 'string' ? record.status : null },
]);
export const gymSessionsRepository = new SQLiteRepository<DocumentRecord>('gymSessions', 'id', [
  { column: 'date', value: record => typeof record.date === 'string' ? record.date : null },
  { column: 'axis', value: record => typeof record.axis === 'string' ? record.axis : null },
]);
export const auditsRepository = new SQLiteRepository<AuditRecord>('audits', 'id', [
  { column: 'periodStart', value: record => record.period.start },
]);

export async function getAllAudits(): Promise<AuditRecord[]> {
  return (await auditsRepository.getAll()).sort((first, second) =>
    first.period.start.localeCompare(second.period.start),
  );
}

export const getAllHabits = () => habitsRepository.getAll();
export const getHabitById = (id: string) => habitsRepository.getById(id);
export const createHabit = (habit: HabitRecord) => habitsRepository.create(habit);
export const updateHabit = (habit: HabitRecord) => habitsRepository.update(habit);
export const deleteHabit = (id: string) => habitsRepository.delete(id);

export const getOccurrencesForHabit = (habitId: string) =>
  occurrencesRepository.getAll().then(records => records.filter(record => record.habitId === habitId));
