import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { localDateStr } from '../core/dateHelpers';
import { LAUNCH_STORES } from './schema';
import { DatabaseSnapshot, derivedColumnsForRow, isDatabaseSnapshot, keyColumnForStore, StoreName } from './snapshotFormat';

const snapshotDirectory = `${FileSystem.documentDirectory ?? ''}database-snapshots/`;
const KEEP_DAILY_SNAPSHOTS = 7;
const DEBOUNCE_MS = 900;
let dirty = false;
let writeTimer: ReturnType<typeof setTimeout> | null = null;
let writeInProgress: Promise<string | null> | null = null;

async function ensureDirectory() {
  if (!FileSystem.documentDirectory) throw new Error('Local backup storage is unavailable.');
  const info = await FileSystem.getInfoAsync(snapshotDirectory);
  if (!info.exists) await FileSystem.makeDirectoryAsync(snapshotDirectory, { intermediates: true });
}

async function getSnapshotFiles() {
  await ensureDirectory();
  const names = await FileSystem.readDirectoryAsync(snapshotDirectory);
  return names
    .filter(name => /^snapshot-.*\.json$/.test(name))
    .sort((first, second) => second.localeCompare(first));
}

function dailySnapshotName(date = localDateStr()) {
  return `snapshot-${date}.json`;
}

async function saveSnapshot(db: SQLite.SQLiteDatabase): Promise<string> {
  const stores: DatabaseSnapshot['stores'] = {};
  for (const store of LAUNCH_STORES) {
    const keyColumn = keyColumnForStore(store);
    const rows = await db.getAllAsync<{ key: string; data: string }>(
      `SELECT ${keyColumn} AS key, data FROM ${store}`,
    );
    stores[store] = rows;
  }
  const snapshot: DatabaseSnapshot = { schemaVersion: 1, createdAt: new Date().toISOString(), stores };
  await ensureDirectory();
  const todayName = dailySnapshotName();
  const finalUri = `${snapshotDirectory}${todayName}`;
  const tmpUri = `${finalUri}.tmp`;
  await FileSystem.writeAsStringAsync(tmpUri, JSON.stringify(snapshot));
  await FileSystem.moveAsync({ from: tmpUri, to: finalUri });

  // Deduplicate legacy intra-day snapshots and keep one daily snapshot per day for 7 days.
  const files = await getSnapshotFiles();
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
  dirty = true;
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = setTimeout(() => {
    writeTimer = null;
    void flushDatabaseSnapshot().catch(() => undefined);
  }, DEBOUNCE_MS);
}

export async function flushDatabaseSnapshot(db?: SQLite.SQLiteDatabase): Promise<string | null> {
  if (!dirty) return null;
  if (writeInProgress) return writeInProgress;
  const sqlite = await import('./sqlite');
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
    try {
      const database = db ?? sqlite.getDatabase();
      return await saveSnapshot(await database);
    } catch (error) {
      dirty = true;
      throw error;
    } finally {
      writeInProgress = null;
      if (dirty && !writeTimer) markDatabaseDirty();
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

async function readSnapshot(uri: string): Promise<DatabaseSnapshot | null> {
  try {
    const value: unknown = JSON.parse(await FileSystem.readAsStringAsync(uri));
    return isDatabaseSnapshot(value) ? value : null;
  } catch {
    return null;
  }
}

async function readLatestSnapshot(): Promise<DatabaseSnapshot | null> {
  const files = await getSnapshotFiles().catch(() => []);
  for (const file of files) {
    const snapshot = await readSnapshot(`${snapshotDirectory}${file}`);
    if (snapshot) return snapshot;
  }
  return null;
}

async function countRows(db: SQLite.SQLiteDatabase): Promise<number> {
  let count = 0;
  for (const store of LAUNCH_STORES) {
    const result = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${store}`);
    count += result?.count ?? 0;
  }
  return count;
}

export async function readDatabaseSnapshot(uri: string): Promise<DatabaseSnapshot | null> {
  return readSnapshot(uri);
}

async function insertStoreRow(db: SQLite.SQLiteDatabase, store: StoreName, key: string, rawData: string, mode: 'IGNORE' | 'REPLACE') {
  const record = JSON.parse(rawData) as Record<string, unknown>;
  const keyColumn = keyColumnForStore(store);
  if (!record || typeof record !== 'object' || String(record[keyColumn] ?? record.id) !== key) return;
  const derived = derivedColumnsForRow(store, record);
  const derivedCols = Object.keys(derived);
  const cols = [keyColumn, ...derivedCols, 'data'];
  const placeholders = cols.map(() => '?').join(', ');
  await db.runAsync(
    `INSERT OR ${mode} INTO ${store} (${cols.join(', ')}) VALUES (${placeholders})`,
    key,
    ...derivedCols.map(col => derived[col] ?? null),
    rawData,
  );
}

export async function importBackupPayload(db: SQLite.SQLiteDatabase, snapshot: DatabaseSnapshot): Promise<void> {
  if (!isDatabaseSnapshot(snapshot)) throw new Error('Invalid backup data.');
  await db.withExclusiveTransactionAsync(async transaction => {
    for (const store of LAUNCH_STORES) {
      await transaction.runAsync(`DELETE FROM ${store}`);
    }
    for (const store of LAUNCH_STORES) {
      for (const row of snapshot.stores[store] ?? []) {
        await insertStoreRow(transaction, store, row.key, row.data, 'REPLACE');
      }
    }
  });
  dirty = true;
  await flushDatabaseSnapshot(db).catch(() => undefined);
}

export async function restoreSnapshotIfEmpty(db: SQLite.SQLiteDatabase, snapshot?: DatabaseSnapshot): Promise<boolean> {
  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (integrity && integrity.integrity_check !== 'ok') throw new Error('The local database failed its integrity check.');
  if (await countRows(db) > 0) return false;

  const backup = snapshot ?? await readLatestSnapshot();
  if (!backup || !isDatabaseSnapshot(backup)) return false;
  const rowCount = Object.values(backup.stores).reduce((total, rows) => total + (rows?.length ?? 0), 0);
  if (rowCount === 0) return false;

  await db.withTransactionAsync(async () => {
    if (await countRows(db) > 0) throw new Error('Restore cancelled because local data already exists.');
    for (const store of LAUNCH_STORES) {
      for (const row of backup.stores[store] ?? []) {
        await insertStoreRow(db, store, row.key, row.data, 'IGNORE');
      }
    }
  });
  return (await countRows(db)) > 0;
}

export async function createDatabaseBackup(db: SQLite.SQLiteDatabase): Promise<string> {
  dirty = true;
  return (await flushDatabaseSnapshot(db)) ?? saveSnapshot(db);
}

export async function restoreLatestDatabaseBackup(db: SQLite.SQLiteDatabase): Promise<boolean> {
  const integrity = await db.getFirstAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  if (integrity && integrity.integrity_check !== 'ok') throw new Error('The local database failed its integrity check.');
  const backup = await readLatestSnapshot();
  if (!backup) return false;
  const before = await countRows(db);
  await db.withTransactionAsync(async () => {
    for (const store of LAUNCH_STORES) {
      for (const row of backup.stores[store] ?? []) {
        await insertStoreRow(db, store, row.key, row.data, 'IGNORE');
      }
    }
  });
  return (await countRows(db)) > before;
}

export async function clearDatabaseSnapshots() {
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  if (writeInProgress) await writeInProgress.catch(() => undefined);
  if (writeTimer) clearTimeout(writeTimer);
  writeTimer = null;
  dirty = false;
  writeInProgress = null;
  try {
    const files = await getSnapshotFiles();
    await Promise.all(files.map(file => FileSystem.deleteAsync(`${snapshotDirectory}${file}`, { idempotent: true })));
  } catch {
    if (FileSystem.documentDirectory) await FileSystem.deleteAsync(snapshotDirectory, { idempotent: true }).catch(() => undefined);
  }
}
