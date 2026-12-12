import * as FileSystem from 'expo-file-system/legacy';
import * as SQLite from 'expo-sqlite';
import { LAUNCH_STORES } from './schema';
import { DatabaseSnapshot, isDatabaseSnapshot, keyColumnForStore } from './snapshotFormat';

const snapshotDirectory = `${FileSystem.documentDirectory ?? ''}database-snapshots/`;
const KEEP_SNAPSHOTS = 3;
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
  const timestamp = snapshot.createdAt.replace(/[:.]/g, '-');
  const name = `snapshot-${timestamp}-${Math.random().toString(36).slice(2, 8)}.json`;
  const uri = `${snapshotDirectory}${name}`;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(snapshot));
  const files = await getSnapshotFiles();
  await Promise.all(files.slice(KEEP_SNAPSHOTS).map(file => FileSystem.deleteAsync(`${snapshotDirectory}${file}`, { idempotent: true })));
  return uri;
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
  if (writeTimer) {
    clearTimeout(writeTimer);
    writeTimer = null;
  }
  dirty = false;
  writeInProgress = (async () => {
    try {
      const database = db ?? (await import('./sqlite')).getDatabase();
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
      const rows = backup.stores[store] ?? [];
      const keyColumn = keyColumnForStore(store);
      for (const row of rows) {
        const record = JSON.parse(row.data) as Record<string, unknown>;
        if (!record || typeof record !== 'object' || String(record[keyColumn] ?? record.id) !== row.key) continue;
        await db.runAsync(`INSERT OR IGNORE INTO ${store} (${keyColumn}, data) VALUES (?, ?)`, row.key, row.data);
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
      const keyColumn = keyColumnForStore(store);
      for (const row of backup.stores[store] ?? []) {
        const record = JSON.parse(row.data) as Record<string, unknown>;
        if (!record || typeof record !== 'object' || String(record[keyColumn] ?? record.id) !== row.key) continue;
        await db.runAsync(`INSERT OR IGNORE INTO ${store} (${keyColumn}, data) VALUES (?, ?)`, row.key, row.data);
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
