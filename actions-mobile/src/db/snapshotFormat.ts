import { LAUNCH_STORES, LEGACY_STORES } from './schema';

export type StoreName = (typeof LAUNCH_STORES)[number];
export type SnapshotRow = { key: string; data: string };
export type DatabaseSnapshot = {
  schemaVersion: 1 | 2;
  createdAt: string;
  stores: Partial<Record<StoreName, SnapshotRow[]>>;
};

export const EXPORT_STORE_MAP: Record<string, StoreName> = {
  settings: 'settings',
  appMeta: 'appMeta',
  axisConfig: 'axis_config',
  axis_config: 'axis_config',
  habits: 'habits',
  occurrences: 'habitOccurrences',
  habitOccurrences: 'habitOccurrences',
  logs: 'logs',
  goals: 'goals',
  milestones: 'milestones',
  learnings: 'learnings',
  evidence: 'evidence',
  facts: 'facts',
  statSnapshots: 'statSnapshots',
  lifeObjects: 'lifeObjects',
  relations: 'relations',
  books: 'books',
  gymSessions: 'gymSessions',
};

const knownStores = new Set<string>(LAUNCH_STORES);
const legacyStores = new Set<string>(LEGACY_STORES);
export const MAX_BACKUP_LENGTH = 64 * 1024 * 1024;
// Legacy removed store accepted on validation so older backups still import cleanly;
// import loops iterate LAUNCH_STORES and safely ignore it.
const LEGACY_IGNORED_STORES = new Set<string>(['audits']);

export function isDatabaseSnapshot(value: unknown): value is DatabaseSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<DatabaseSnapshot>;
  const stores = snapshot.schemaVersion === 1 ? legacyStores : knownStores;
  if ((snapshot.schemaVersion !== 1 && snapshot.schemaVersion !== 2) ||
      typeof snapshot.createdAt !== 'string' || !snapshot.stores ||
      typeof snapshot.stores !== 'object' || Array.isArray(snapshot.stores)) return false;
  const entries = Object.entries(snapshot.stores);
  if (!entries.some(([store]) => stores.has(store))) return false;
  if (snapshot.schemaVersion === 2 && LAUNCH_STORES.some(store => !Array.isArray(snapshot.stores?.[store]))) return false;
  return entries.every(([store, rows]) => {
    if ((!stores.has(store) && !(snapshot.schemaVersion === 1 && LEGACY_IGNORED_STORES.has(store))) ||
        !Array.isArray(rows)) return false;
    const seen = new Set<string>();
    return rows.every(row => {
      if (!row || typeof row.key !== 'string' || !row.key.trim() || seen.has(row.key) ||
          typeof row.data !== 'string') return false;
      seen.add(row.key);
      try {
        const record = JSON.parse(row.data) as Record<string, unknown> | null;
        if (!record || typeof record !== 'object' || Array.isArray(record) || (record[keyColumnForStore(store)] ?? record.id) !== row.key) return false;
        if (store === 'relations' && (record.type === 'goal_action' || record.type === 'goal_workout')) {
          return typeof record.sourceId === 'string' && record.sourceId.trim().length > 0 &&
            typeof record.targetId === 'string' && record.targetId.trim().length > 0;
        }
        return true;
      } catch {
        return false;
      }
    });
  });
}

export function keyColumnForStore(store: string): 'id' | 'key' {
  return store === 'settings' || store === 'appMeta' || store === 'axis_config' ? 'key' : 'id';
}

export function derivedColumnsForRow(store: StoreName, record: Record<string, unknown>): Record<string, string | null> {
  const str = (v: unknown) => (typeof v === 'string' ? v : null);
  switch (store) {
    case 'habits':
      return { domain: str(record.domain), status: str(record.status) };
    case 'habitOccurrences':
      return { habitId: str(record.habitId), scheduledFor: str(record.scheduledFor), status: str(record.status) };
    case 'logs':
      return { date: str(record.date), axis: str(record.axis), type: str(record.type) };
    case 'goals':
      return { domain: str(record.domain), status: str(record.status) };
    case 'milestones':
      return { goalId: str(record.goalId), status: str(record.status) };
    case 'goalObservations':
      return { goalId: str(record.goalId), localDate: str(record.localDate) };
    case 'learnings':
      return { topic: str(record.topic), status: str(record.status) };
    case 'evidence':
      return { type: str(record.type), objectId: str(record.objectId) };
    case 'facts':
      return { type: str(record.type), objectId: str(record.objectId), localDate: str(record.localDate) };
    case 'statSnapshots':
      return { axis: str(record.axis), date: str(record.date) };
    case 'lifeObjects':
      return { type: str(record.type), status: str(record.status) };
    case 'relations':
      return { sourceId: str(record.sourceId), targetId: str(record.targetId), type: str(record.type) };
    case 'books':
      return { status: str(record.status) };
    case 'gymSessions':
      return { date: str(record.date), axis: str(record.axis) };
    default:
      return {};
  }
}

/**
 * Parses either a daily DatabaseSnapshot JSON or a Settings export JSON into
 * a normalized DatabaseSnapshot ready for preview and atomic import.
 */
export function parseBackupPayload(rawText: string): DatabaseSnapshot {
  if (rawText.length > MAX_BACKUP_LENGTH) throw new Error('This backup is too large to import.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not read JSON. Check that the entire backup text was pasted.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid backup format.');
  }
  if (isDatabaseSnapshot(parsed)) return parsed;

  const obj = parsed as Record<string, unknown>;
  if (Object.hasOwn(obj, 'stores')) throw new Error('The snapshot is incomplete or contains an invalid record.');
  if (obj.schemaVersion !== 1 || typeof obj.exportedAt !== 'string') {
    throw new Error('This does not look like an Actions backup file.');
  }
  const stores: DatabaseSnapshot['stores'] = {};
  for (const [exportKey, value] of Object.entries(obj)) {
    if (exportKey === 'exportedAt' || exportKey === 'schemaVersion') continue;
    const store = Object.hasOwn(EXPORT_STORE_MAP, exportKey) ? EXPORT_STORE_MAP[exportKey] : undefined;
    if (!store) {
      if (LEGACY_IGNORED_STORES.has(exportKey)) continue;
      throw new Error(`Backup field "${exportKey}" is unsupported.`);
    }
    if (stores[store]) throw new Error(`Backup contains multiple copies of "${store}".`);
    if (!Array.isArray(value)) throw new Error(`Backup field "${exportKey}" is malformed.`);
    const keyCol = keyColumnForStore(store);
    const rows: SnapshotRow[] = [];
    for (const item of value) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        throw new Error(`Backup field "${exportKey}" contains an invalid record.`);
      }
      const record = item as Record<string, unknown>;
      const rawKey = record[keyCol] ?? record.id;
      if (typeof rawKey !== 'string' || !rawKey.trim()) {
        throw new Error(`Backup field "${exportKey}" contains a record without a valid ${keyCol}.`);
      }
      rows.push({ key: rawKey, data: JSON.stringify(record) });
    }
    stores[store] = rows;
  }
  const snapshot = { schemaVersion: 1, createdAt: obj.exportedAt, stores } as const;
  if (!isDatabaseSnapshot(snapshot)) throw new Error('Backup contains missing or duplicate records.');
  return snapshot;
}

export type BackupSummary = {
  createdAt: string;
  habits: number;
  checkIns: number;
  workouts: number;
  goals: number;
  logs: number;
  learnings: number;
  settings: number;
  total: number;
};

export function summarizeBackupPayload(snapshot: DatabaseSnapshot): BackupSummary {
  const count = (store: StoreName) => snapshot.stores[store]?.length ?? 0;
  const total = LAUNCH_STORES.reduce((sum, store) => sum + count(store), 0);
  return {
    createdAt: snapshot.createdAt,
    habits: count('habits'),
    checkIns: count('habitOccurrences'),
    workouts: count('gymSessions'),
    goals: count('goals'),
    logs: count('logs'),
    learnings: count('learnings'),
    settings: count('settings'),
    total,
  };
}
