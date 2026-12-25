export const LEGACY_STORES = [
  'settings',
  'appMeta',
  'axis_config',
  'habits',
  'habitOccurrences',
  'logs',
  'goals',
  'milestones',
  'learnings',
  'evidence',
  'facts',
  'statSnapshots',
  'lifeObjects',
  'relations',
  'books',
  'gymSessions',
] as const;

export const SCHEMA_VERSION = 2;

export const LAUNCH_STORES = [
  ...LEGACY_STORES,
  'dimensions',
  'goalObservations',
  'routines',
] as const;

export const SCHEMA_V1 = `
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS appMeta (key TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS axis_config (key TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS habits (
  id TEXT PRIMARY KEY NOT NULL, domain TEXT, status TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_habits_domain ON habits(domain);
CREATE INDEX IF NOT EXISTS idx_habits_status ON habits(status);
CREATE TABLE IF NOT EXISTS habitOccurrences (
  id TEXT PRIMARY KEY NOT NULL, habitId TEXT, scheduledFor TEXT, status TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_occ_habit ON habitOccurrences(habitId);
CREATE INDEX IF NOT EXISTS idx_occ_date ON habitOccurrences(scheduledFor);
CREATE INDEX IF NOT EXISTS idx_occ_status ON habitOccurrences(status);
CREATE TABLE IF NOT EXISTS logs (
  id TEXT PRIMARY KEY NOT NULL, date TEXT, axis TEXT, type TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_logs_date ON logs(date);
CREATE INDEX IF NOT EXISTS idx_logs_axis ON logs(axis);
CREATE TABLE IF NOT EXISTS goals (
  id TEXT PRIMARY KEY NOT NULL, domain TEXT, status TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_goals_domain ON goals(domain);
CREATE INDEX IF NOT EXISTS idx_goals_status ON goals(status);
CREATE TABLE IF NOT EXISTS milestones (
  id TEXT PRIMARY KEY NOT NULL, goalId TEXT, status TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_milestones_goal ON milestones(goalId);
CREATE TABLE IF NOT EXISTS learnings (
  id TEXT PRIMARY KEY NOT NULL, topic TEXT, status TEXT, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS evidence (
  id TEXT PRIMARY KEY NOT NULL, type TEXT, objectId TEXT, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS facts (
  id TEXT PRIMARY KEY NOT NULL, type TEXT, objectId TEXT, localDate TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_facts_type_date ON facts(type, localDate);
CREATE INDEX IF NOT EXISTS idx_facts_object ON facts(objectId);
CREATE TABLE IF NOT EXISTS statSnapshots (
  id TEXT PRIMARY KEY NOT NULL, axis TEXT, date TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_snapshots_axis_date ON statSnapshots(axis, date);
CREATE TABLE IF NOT EXISTS lifeObjects (
  id TEXT PRIMARY KEY NOT NULL, type TEXT, status TEXT, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS relations (
  id TEXT PRIMARY KEY NOT NULL, sourceId TEXT, targetId TEXT, type TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_relations_source ON relations(sourceId);
CREATE INDEX IF NOT EXISTS idx_relations_target ON relations(targetId);
CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY NOT NULL, status TEXT, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gymSessions (
  id TEXT PRIMARY KEY NOT NULL, date TEXT, axis TEXT, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_gym_date ON gymSessions(date);
`;

export const SCHEMA_V2 = `
CREATE TABLE dimensions (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
CREATE TABLE goalObservations (
  id TEXT PRIMARY KEY NOT NULL, goalId TEXT, localDate TEXT, data TEXT NOT NULL
);
CREATE INDEX idx_goal_observations_goal_day ON goalObservations(goalId, localDate);
CREATE TABLE routines (id TEXT PRIMARY KEY NOT NULL, data TEXT NOT NULL);
`;
