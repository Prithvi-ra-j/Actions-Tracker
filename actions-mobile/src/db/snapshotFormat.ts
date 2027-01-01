import { LAUNCH_STORES, LEGACY_STORES } from './schema';
import { readCalibrationControl } from '../core/calibration';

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

const nonempty = (value: unknown) => typeof value === 'string' && value.trim().length > 0;
const day = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const strings = (value: unknown) => Array.isArray(value) && value.every(nonempty);
const amounts = (record: Record<string, unknown>, keys: string[]) => keys.every(key =>
  record[key] == null || (typeof record[key] === 'number' && Number.isFinite(record[key]) && record[key] >= 0),
);
const frequency = (value: unknown) => isObject(value) && (value.type === 'daily' ||
  ((value.type === 'weekly' || value.type === 'custom') && Array.isArray(value.days) &&
    value.days.every(item => Number.isInteger(item) && item >= 0 && item <= 6)));
const actionStatus = (value: unknown) => value === 'active' || value === 'paused' || value === 'archived';

function validStoreRecord(store: string, key: string, record: Record<string, unknown>): boolean {
  switch (store) {
    case 'settings':
      return !key.startsWith('calibration:') || record.value == null || readCalibrationControl(record.value) !== null;
    case 'habits':
      return nonempty(record.name) && actionStatus(record.status) &&
        (record.frequency === undefined || frequency(record.frequency)) &&
        (record.inactivePeriods === undefined || (Array.isArray(record.inactivePeriods) &&
          record.inactivePeriods.every(item => isObject(item) && day(item.from) && (item.until == null || day(item.until))))) &&
        (record.scheduleRevisions === undefined || (Array.isArray(record.scheduleRevisions) &&
          record.scheduleRevisions.every(item => isObject(item) && day(item.effectiveOn) && frequency(item.frequency))));
    case 'habitOccurrences':
      return nonempty(record.habitId) && day(record.scheduledFor) && typeof record.status === 'string' &&
        ['expected', 'completed', 'excused', 'unknown', 'missed'].includes(record.status);
    case 'goals':
      return nonempty(record.title) && (record.status === 'completed' || actionStatus(record.status)) &&
        (record.targets === undefined || (Array.isArray(record.targets) && record.targets.every(item =>
          isObject(item) && nonempty(item.id) && typeof item.text === 'string' && typeof item.completed === 'boolean')));
    case 'logs':
      return day(record.date) && nonempty(record.type) &&
        ((record.type !== 'sleep' && record.type !== 'water') || amounts(record, ['amount'])) &&
        (record.type !== 'meal' || (nonempty(record.title) &&
          amounts(record, ['calories', 'protein', 'carbs', 'fat', 'fiber', 'sodium'])));
    case 'gymSessions':
      return day(record.date) && (record.title == null || typeof record.title === 'string') &&
        amounts(record, ['minutes', 'durationMinutes']) &&
        (record.exercises === undefined || (Array.isArray(record.exercises) && record.exercises.every(item =>
          isObject(item) && nonempty(item.name) && amounts(item, ['sets', 'reps', 'weight', 'distanceKm', 'holdSeconds', 'durationMinutes']) &&
          (item.setRows === undefined || (Array.isArray(item.setRows) &&
            item.setRows.every(set => isObject(set) && amounts(set, ['reps', 'weight', 'rpe'])))))));
    case 'goalObservations':
      return nonempty(record.goalId) && day(record.localDate) && typeof record.text === 'string' &&
        (record.value === undefined || Number.isFinite(record.value));
    case 'dimensions':
      return nonempty(record.label) && (record.archived === undefined || typeof record.archived === 'boolean');
    case 'routines':
      return nonempty(record.title) && actionStatus(record.status) && strings(record.actionIds) &&
        (record.optionalActionIds === undefined || strings(record.optionalActionIds)) &&
        (record.frequency === undefined || frequency(record.frequency)) &&
        (record.revisions === undefined || (Array.isArray(record.revisions) && record.revisions.every(item =>
          isObject(item) && day(item.from) && strings(item.actionIds) && actionStatus(item.status) &&
          (item.optionalActionIds === undefined || strings(item.optionalActionIds)))));
    case 'relations':
      return nonempty(record.sourceId) && nonempty(record.targetId) && nonempty(record.type);
    case 'learnings':
      return nonempty(record.title) && typeof record.topic === 'string' && amounts(record, ['practiceCount']);
    case 'facts':
      return (record.localDate === undefined || day(record.localDate)) &&
        (record.meta == null || isObject(record.meta));
    default:
      return true;
  }
}

export function isDatabaseSnapshot(value: unknown): value is DatabaseSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<DatabaseSnapshot>;
  const stores = snapshot.schemaVersion === 1 ? legacyStores : knownStores;
  if ((snapshot.schemaVersion !== 1 && snapshot.schemaVersion !== 2) ||
      typeof snapshot.createdAt !== 'string' || !Number.isFinite(Date.parse(snapshot.createdAt)) || !snapshot.stores ||
      typeof snapshot.stores !== 'object' || Array.isArray(snapshot.stores)) return false;
  const snapshotStores = snapshot.stores;
  const entries = Object.entries(snapshotStores);
  const requiredStores = snapshot.schemaVersion === 1 ? LEGACY_STORES : LAUNCH_STORES;
  if (requiredStores.some(store => !Object.hasOwn(snapshotStores, store) || !Array.isArray(snapshotStores[store]))) return false;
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
        return validStoreRecord(store, row.key, record);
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
  if (exceedsBackupLimit(rawText)) throw new Error('This backup is too large to import.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not read JSON. Check that the backup file or pasted text is complete.');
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
  if (!isDatabaseSnapshot(snapshot)) throw new Error('Backup is incomplete or contains invalid or duplicate records.');
  return snapshot;
}

export function exceedsBackupLimit(text: string): boolean {
  if (text.length > MAX_BACKUP_LENGTH) return true;
  if (text.length * 3 <= MAX_BACKUP_LENGTH) return false;
  let bytes = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes > MAX_BACKUP_LENGTH) return true;
  }
  return false;
}

export function serializeBackupPayload(snapshot: DatabaseSnapshot): string {
  if (!isDatabaseSnapshot(snapshot)) throw new Error('Could not save a valid backup file.');
  const payload = JSON.stringify(snapshot);
  if (exceedsBackupLimit(payload)) throw new Error('This backup is too large to save.');
  return payload;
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
