import * as SQLite from 'expo-sqlite';
import { DocumentRecord, Repository } from './repositories';
import { SCHEMA_V1 } from './schema';

export const MAIN_DB_NAME = 'actions-tracker.db';
export const DEMO_DB_NAME = 'actions-demo.db';

let activeDbName = MAIN_DB_NAME;
let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function isUsingDemoDatabase(): boolean {
  return activeDbName === DEMO_DB_NAME;
}

export async function setActiveDatabase(name: typeof MAIN_DB_NAME | typeof DEMO_DB_NAME): Promise<SQLite.SQLiteDatabase> {
  if (activeDbName !== name) {
    activeDbName = name;
    databasePromise = null;
  }
  return getDatabase();
}

function markSnapshotDirty() {
  if (isUsingDemoDatabase()) return;
  void import('./snapshots').then(({ markDatabaseDirty }) => markDatabaseDirty()).catch(() => undefined);
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!databasePromise) {
    const dbName = activeDbName;
    databasePromise = SQLite.openDatabaseAsync(dbName).then(async db => {
      await db.execAsync(SCHEMA_V1);
      if (dbName === MAIN_DB_NAME) {
        const { restoreSnapshotIfEmpty } = await import('./snapshots');
        await restoreSnapshotIfEmpty(db);
      }
      return db;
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
    const rows = await db.getAllAsync<{ data: string }>(`SELECT data FROM ${this.table}`);
    return rows.map(row => JSON.parse(row.data) as T);
  }

  async getById(id: string): Promise<T | null> {
    const db = await this.db();
    const row = await db.getFirstAsync<{ data: string }>(
      `SELECT data FROM ${this.table} WHERE ${String(this.keyColumn)} = ?`,
      id,
    );
    return row ? (JSON.parse(row.data) as T) : null;
  }

  async create(record: T): Promise<T> {
    return this.update(record);
  }

  async update(record: T): Promise<T> {
    const db = await this.db();
    const json = JSON.stringify(record);
    const keyValue = String(record[this.keyColumn as keyof T] ?? record.id);
    if (this.derivedColumns.length === 0) {
      await db.runAsync(
        `INSERT OR REPLACE INTO ${this.table} (${String(this.keyColumn)}, data) VALUES (?, ?)`,
        keyValue,
        json,
      );
      markSnapshotDirty();
      return { ...record };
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
    markSnapshotDirty();
    return { ...record };
  }

  async delete(id: string): Promise<void> {
    const db = await this.db();
    await db.runAsync(`DELETE FROM ${this.table} WHERE ${String(this.keyColumn)} = ?`, id);
    markSnapshotDirty();
  }
}
