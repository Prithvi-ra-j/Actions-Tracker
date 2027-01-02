import * as SQLite from 'expo-sqlite';
import { DocumentRecord, Repository } from './repositories';
import { migrateDatabase } from './migrations';

export const MAIN_DB_NAME = 'actions-tracker.db';
export const DEMO_DB_NAME = 'actions-demo.db';

type DatabaseName = typeof MAIN_DB_NAME | typeof DEMO_DB_NAME;
export type DatabaseContext = Readonly<{ name: DatabaseName; generation: number }>;
let activeContext: DatabaseContext = { name: MAIN_DB_NAME, generation: 0 };
const databases = new Map<DatabaseName, Promise<SQLite.SQLiteDatabase>>();
const databaseListeners = new Set<() => void>();
const beforeDatabaseSwitchListeners = new Set<(db: SQLite.SQLiteDatabase) => Promise<void>>();
const mainWriteListeners = new Set<() => void>();
let switchQueue: Promise<unknown> = Promise.resolve();

export function isUsingDemoDatabase(): boolean {
  return activeContext.name === DEMO_DB_NAME;
}

export function getDatabaseContext(): DatabaseContext {
  return activeContext;
}

export function subscribeBeforeDatabaseSwitch(listener: (db: SQLite.SQLiteDatabase) => Promise<void>) {
  beforeDatabaseSwitchListeners.add(listener);
  return () => { beforeDatabaseSwitchListeners.delete(listener); };
}

export function subscribeToDatabaseChanges(listener: () => void) {
  databaseListeners.add(listener);
  return () => { databaseListeners.delete(listener); };
}

export function subscribeToMainDatabaseWrites(listener: () => void) {
  mainWriteListeners.add(listener);
  return () => { mainWriteListeners.delete(listener); };
}

function queueDatabaseOperation<T>(operation: () => Promise<T>): Promise<T> {
  const pending = switchQueue.then(operation);
  switchQueue = pending.catch(() => undefined);
  return pending;
}

function publishDatabaseContext(name: DatabaseName) {
  activeContext = { name, generation: activeContext.generation + 1 };
  databaseListeners.forEach(listener => listener());
}

export function runInDatabaseContext<T>(context: DatabaseContext, operation: () => Promise<T>): Promise<T> {
  return queueDatabaseOperation(async () => {
    if (context !== activeContext) throw new Error('The active data changed. Please try again.');
    return operation();
  });
}

// Call within runInDatabaseContext after replacing the active database's contents.
export function invalidateDatabaseContext() {
  publishDatabaseContext(activeContext.name);
}

// A preparation that replaces the current dataset returns true, even when the filename stays the same.
export function setActiveDatabase(name: DatabaseName, prepare?: (db: SQLite.SQLiteDatabase) => Promise<boolean | void>) {
  return queueDatabaseOperation(async () => {
    const db = await getDatabase(name);
    const replaced = await prepare?.(db);
    if (activeContext.name !== name) {
      if (beforeDatabaseSwitchListeners.size) {
        const previousDb = await getDatabase(activeContext.name);
        for (const listener of beforeDatabaseSwitchListeners) await listener(previousDb);
      }
      publishDatabaseContext(name);
    } else if (replaced) {
      publishDatabaseContext(name);
    }
    return db;
  });
}

export function markSnapshotDirty(db: SQLite.SQLiteDatabase) {
  if (db.databasePath.split(/[\\/]/).at(-1) !== MAIN_DB_NAME) return;
  mainWriteListeners.forEach(listener => listener());
  void import('./snapshots').then(({ markDatabaseDirty }) => markDatabaseDirty()).catch(() => undefined);
}

export async function getDatabase(dbName: DatabaseName = activeContext.name): Promise<SQLite.SQLiteDatabase> {
  let databasePromise = databases.get(dbName);
  if (!databasePromise) {
    const opening = SQLite.openDatabaseAsync(dbName).then(async db => {
      try {
        await db.execAsync('PRAGMA busy_timeout = 5000;');
        if (dbName === MAIN_DB_NAME) {
          const { preserveLegacyDatabase } = await import('./snapshots');
          await migrateDatabase(db, () => preserveLegacyDatabase(db));
        } else {
          await migrateDatabase(db);
        }
        return db;
      } catch (error) {
        await db.closeAsync().catch(() => undefined);
        throw error;
      }
    });
    databases.set(dbName, opening);
    databasePromise = opening;
    void opening.catch(() => {
      if (databases.get(dbName) === opening) databases.delete(dbName);
    });
  }
  return databasePromise;
}

export class SQLiteRepository<T extends DocumentRecord> implements Repository<T> {
  constructor(
    private readonly table: string,
    private readonly keyColumn: keyof T | 'id' | 'key' = 'id',
    private readonly derivedColumns: {
      column: string;
      value: (record: T) => string | null;
    }[] = [],
  ) {}

  private async db() {
    return getDatabase();
  }

  async getAll(): Promise<T[]> {
    const db = await this.db();
    return this.readAll(db);
  }

  async readAll(db: SQLite.SQLiteDatabase): Promise<T[]> {
    const rows = await db.getAllAsync<{ data: string }>(`SELECT data FROM ${this.table}`);
    return rows.map(row => JSON.parse(row.data) as T);
  }

  async getById(id: string): Promise<T | null> {
    const db = await this.db();
    return this.read(db, id);
  }

  async read(db: SQLite.SQLiteDatabase, id: string): Promise<T | null> {
    const row = await db.getFirstAsync<{ data: string }>(
      `SELECT data FROM ${this.table} WHERE ${String(this.keyColumn)} = ?`,
      id,
    );
    return row ? (JSON.parse(row.data) as T) : null;
  }

  async create(record: T): Promise<T> {
    return this.update(record);
  }

  async update(record: T, { notify = true } = {}): Promise<T> {
    const db = await this.db();
    await this.write(db, record);
    if (notify) markSnapshotDirty(db);
    return { ...record };
  }

  async write(db: SQLite.SQLiteDatabase, record: T): Promise<void> {
    const json = JSON.stringify(record);
    const keyValue = String(record[this.keyColumn as keyof T] ?? record.id);
    if (this.derivedColumns.length === 0) {
      await db.runAsync(
        `INSERT OR REPLACE INTO ${this.table} (${String(this.keyColumn)}, data) VALUES (?, ?)`,
        keyValue,
        json,
      );
      return;
    }
    const columnNames = this.derivedColumns.map(item => item.column);
    const values = this.derivedColumns.map(item => item.value(record));
    const placeholders = ['?', ...columnNames.map(() => '?'), '?'].join(', ');
    await db.runAsync(
      `INSERT OR REPLACE INTO ${this.table} (${String(this.keyColumn)}, ${columnNames.join(', ')}, data) VALUES (${placeholders})`,
      keyValue,
      ...values,
      json,
    );
  }

  async delete(id: string): Promise<void> {
    const db = await this.db();
    await this.remove(db, id);
    markSnapshotDirty(db);
  }

  async remove(db: SQLite.SQLiteDatabase, id: string): Promise<void> {
    await db.runAsync(`DELETE FROM ${this.table} WHERE ${String(this.keyColumn)} = ?`, id);
  }
}
