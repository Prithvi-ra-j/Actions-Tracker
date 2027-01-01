import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { localDateStr } from '../core/dateHelpers';
import { LAUNCH_STORES, LEGACY_STORES, SCHEMA_VERSION } from './schema';
import { DatabaseSnapshot, derivedColumnsForRow, exceedsBackupLimit, isDatabaseSnapshot, keyColumnForStore, MAX_BACKUP_LENGTH, StoreName } from './snapshotFormat';

const snapshotDirectory = `${FileSystem.documentDirectory ?? ''}database-snapshots/`;
const legacySnapshotName = 'before-v2.json';
const KEEP_DAILY_SNAPSHOTS = 7;
const DEBOUNCE_MS = 900;
const MIN_AUTO_SNAPSHOT_INTERVAL_MS = 15 * 60_000;
let lastSnapshotAt = 0;
let dirty = false;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let writeInProgress: Promise<string | null> | null = null;
let eraseInProgress = false;

async function ensureDirectory() {
  if (!FileSystem.documentDirectory) throw new Error('Local backup storage is unavailable.');
  const info = await FileSystem.getInfoAsync(snapshotDirectory);
  if (!info.exists) await FileSystem.makeDirectoryAsync(snapshotDirectory, { intermediates: true });
}

async function getSnapshotFiles() {
  await ensureDirectory();
  const names = await FileSystem.readDirectoryAsync(snapshotDirectory);
  const daily = names
    .filter(name => /^snapshot-.*\.json$/.test(name))
    .sort((first, second) => second.localeCompare(first));
  const recovery = names.filter(name => /^pre-restore-.*\.json$/.test(name)).sort().reverse();
  return [...recovery, ...daily, ...(names.includes(legacySnapshotName) ? [legacySnapshotName] : [])];
}

function dailySnapshotName(date = localDateStr()) {
  return `snapshot-${date}.json`;
}

export async function captureDatabaseSnapshot(
  db: SQLite.SQLiteDatabase,
  version: DatabaseSnapshot['schemaVersion'] = SCHEMA_VERSION,
): Promise<DatabaseSnapshot> {
  const names = version === 1 ? LEGACY_STORES : LAUNCH_STORES;
  const stores: DatabaseSnapshot['stores'] = {};
  for (const store of names) stores[store] = [];
  const sql = names.map(store =>
    `SELECT '${store}' AS store, ${keyColumnForStore(store)} AS key, data FROM ${store}`,
  ).join(' UNION ALL ');
  const rows = await db.getAllAsync<{ store: StoreName; key: string; data: string }>(sql);
  for (const { store, key, data } of rows) stores[store]!.push({ key, data });
  return { schemaVersion: version, createdAt: new Date().toISOString(), stores };
}

async function writeSnapshotFile(snapshot: DatabaseSnapshot, filename: string): Promise<string> {
  await ensureDirectory();
  const finalUri = `${snapshotDirectory}${filename}`;
  const tmpUri = `${finalUri}.tmp`;
  const payload = JSON.stringify(snapshot);
  if (exceedsBackupLimit(payload)) throw new Error('The recovery file is too large to save.');
  try {
    await FileSystem.writeAsStringAsync(tmpUri, payload);
    await FileSystem.moveAsync({ from: tmpUri, to: finalUri });
  } catch (error) {
    await FileSystem.deleteAsync(tmpUri, { idempotent: true }).catch(() => undefined);
    throw error;
  }
  return finalUri;
}

export async function preserveLegacyDatabase(db: SQLite.SQLiteDatabase): Promise<void> {
  const snapshot = await captureDatabaseSnapshot(db, 1);
  if (Object.values(snapshot.stores).some(rows => rows.length)) {
    await writeSnapshotFile(snapshot, legacySnapshotName);
  }
}

async function saveSnapshot(db: SQLite.SQLiteDatabase): Promise<string> {
  const finalUri = await writeSnapshotFile(await captureDatabaseSnapshot(db), dailySnapshotName());

  // Deduplicate legacy intra-day snapshots and keep one daily snapshot per day for 7 days.
  const files = (await getSnapshotFiles()).filter(name => name.startsWith('snapshot-'));
  const seenDays = new Set<string>();
  const toDelete: string[] = [];
  for (const file of files) {
    const dayMatch = file.match(/^snapshot-(\d{4}-\d{2}-\d{2})/);
    const dayKey = dayMatch ? dayMatch[1]! : file;
    if (seenDays.has(dayKey) || seenDays.size >= KEEP_DAILY_SNAPSHOTS) {
      toDelete.push(file);
    } else {
      seenDays.add(dayKey);
    }
  }
  await Promise.all(toDelete.map(file => FileSystem.deleteAsync(`${snapshotDirectory}${file}`, { idempotent: true })));
  return finalUri;
}

export function markDatabaseDirty() {
  if (eraseInProgress) return;
  dirty = true;
  if (writeTimer) return;
  const delay = Math.max(DEBOUNCE_MS, lastSnapshotAt + MIN_AUTO_SNAPSHOT_INTERVAL_MS - Date.now());
  writeTimer = setTimeout(() => {
    writeTimer = null;
    void flushDatabaseSnapshot().catch(() => undefined);
  }, delay);
}

export async function flushDatabaseSnapshot(db?: SQLite.SQLiteDatabase, force = false): Promise<string | null> {
  if (!dirty || eraseInProgress) return null;
  if (!force && Date.now() - lastSnapshotAt < MIN_AUTO_SNAPSHOT_INTERVAL_MS) return null;
  if (writeInProgress) return writeInProgress;
  const sqlite = await import('./sqlite');
  if (!dirty || eraseInProgress) return null;
  if (writeInProgress) return writeInProgress;
  if (sqlite.isUsingDemoDatabase()) {
    dirty = false;
    return null;
  }
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  dirty = false;
  writeInProgress = (async () => {
    let succeeded = false;
    try {
      const database = db ?? sqlite.getDatabase();
      const uri = await saveSnapshot(await database);
      lastSnapshotAt = Date.now();
      succeeded = true;
      return uri;
    } catch (error) {
      dirty = true;
      throw error;
    } finally {
      writeInProgress = null;
      if (succeeded && dirty && !writeTimer) markDatabaseDirty();
    }
  })();
  return writeInProgress;
}

export async function listDatabaseSnapshots() {
  try {
    const files = await getSnapshotFiles();
    return files.map(name => ({ name, uri: `${snapshotDirectory}${name}` }));
  } catch {
    return [];
  }
}

export async function removeOlderRecoveryCopies() {
  const recoveries = (await getSnapshotFiles()).filter(name => name.startsWith('pre-restore-'));
  for (const filename of recoveries.slice(1)) {
    await FileSystem.deleteAsync(`${snapshotDirectory}${filename}`, { idempotent: true });
  }
}

async function readSnapshot(uri: string): Promise<DatabaseSnapshot | null> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && info.size > MAX_BACKUP_LENGTH) return null;
    const raw = await FileSystem.readAsStringAsync(uri);
    if (exceedsBackupLimit(raw)) return null;
    const value: unknown = JSON.parse(raw);
    return isDatabaseSnapshot(value) ? value : null;
  } catch {
    return null;
  }
}

export async function readDatabaseSnapshot(uri: string): Promise<DatabaseSnapshot | null> {
  return readSnapshot(uri);
}

async function insertStoreRow(db: SQLite.SQLiteDatabase, store: StoreName, key: string, rawData: string) {
  const record = JSON.parse(rawData) as Record<string, unknown>;
  const keyColumn = keyColumnForStore(store);
  const derived = derivedColumnsForRow(store, record);
  const derivedCols = Object.keys(derived);
  const cols = [keyColumn, ...derivedCols, 'data'];
  const placeholders = cols.map(() => '?').join(', ');
  await db.runAsync(
    `INSERT INTO ${store} (${cols.join(', ')}) VALUES (${placeholders})`,
    key,
    ...derivedCols.map(col => derived[col] ?? null),
    rawData,
  );
}

export async function importBackupPayload(db: SQLite.SQLiteDatabase, snapshot: DatabaseSnapshot): Promise<void> {
  if (!isDatabaseSnapshot(snapshot)) throw new Error('Invalid backup data.');
  if (eraseInProgress) throw new Error('Data erase is in progress.');
  await db.withExclusiveTransactionAsync(async transaction => {
    // Take the SQLite write lock before capture so no writes can slip in before replacement.
    await transaction.runAsync('UPDATE settings SET data = data WHERE 0');
    try {
      const recovery = await captureDatabaseSnapshot(transaction);
      const stamp = recovery.createdAt.replace(/:/g, '-');
      const suffix = Math.random().toString(36).slice(2);
      await writeSnapshotFile(recovery, `pre-restore-${stamp}-${suffix}.json`);
    } catch {
      throw new Error('Could not save a recovery copy. Free up storage and try again.');
    }
    for (const store of LAUNCH_STORES) {
      await transaction.runAsync(`DELETE FROM ${store}`);
    }
    for (const store of LAUNCH_STORES) {
      for (const row of snapshot.stores[store] ?? []) {
        await insertStoreRow(transaction, store, row.key, row.data);
      }
    }
  });
  dirty = true;
  await flushDatabaseSnapshot(db, true).catch(() => undefined);
}

export async function createDatabaseBackup(db: SQLite.SQLiteDatabase): Promise<string> {
  if (writeInProgress) await writeInProgress.catch(() => undefined);
  if (eraseInProgress) throw new Error('Data erase is in progress.');
  dirty = true;
  const uri = await flushDatabaseSnapshot(db, true);
  if (!uri) throw new Error('Local backup storage is unavailable.');
  return uri;
}

export async function eraseSavedData(db: SQLite.SQLiteDatabase) {
  if (eraseInProgress) throw new Error('Data erase is in progress.');
  eraseInProgress = true;
  try {
    if (writeInProgress) await writeInProgress.catch(() => undefined);
    await db.withExclusiveTransactionAsync(async transaction => {
      for (const store of LAUNCH_STORES) await transaction.runAsync(`DELETE FROM ${store}`);
    });
    await clearDatabaseSnapshots();
  } finally {
    eraseInProgress = false;
  }
}

async function clearDatabaseSnapshots() {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  if (writeInProgress) await writeInProgress.catch(() => undefined);
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  dirty = false;
  lastSnapshotAt = 0;
  writeInProgress = null;
  if (FileSystem.documentDirectory) await Promise.all([
    FileSystem.deleteAsync(snapshotDirectory, { idempotent: true }),
    FileSystem.deleteAsync(`${FileSystem.documentDirectory}actions-tracker-export.json`, { idempotent: true }),
    FileSystem.deleteAsync(`${FileSystem.documentDirectory}actions-diagnostic-log.json`, { idempotent: true }),
  ]);
}
