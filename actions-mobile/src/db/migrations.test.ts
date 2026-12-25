import { createRequire } from 'node:module';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrateDatabase } from './migrations';
import { SCHEMA_V1 } from './schema';
import { captureDatabaseSnapshot, importBackupPayload } from './snapshots';

vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('./sqlite', () => ({ isUsingDemoDatabase: () => true }));

const connections: DatabaseSync[] = [];
const { DatabaseSync: OpenSQLite } = createRequire(import.meta.url)('node:sqlite') as typeof import('node:sqlite');

function openDatabase() {
  const sqlite = new OpenSQLite(':memory:');
  connections.push(sqlite);
  const adapter = {
    getFirstAsync: async <T>(sql: string, ...args: SQLInputValue[]) =>
      (sqlite.prepare(sql).get(...args) as T | undefined) ?? null,
    getAllAsync: async <T>(sql: string, ...args: SQLInputValue[]) =>
      sqlite.prepare(sql).all(...args) as T[],
    execAsync: async (sql: string) => { sqlite.exec(sql); },
    runAsync: async (sql: string, ...args: SQLInputValue[]) => sqlite.prepare(sql).run(...args),
    async withTransactionAsync(task: () => Promise<void>) {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    async withExclusiveTransactionAsync(task: (db: SQLiteDatabase) => Promise<void>) {
      await adapter.withTransactionAsync(() => task(db));
    },
  };
  const db = adapter as unknown as SQLiteDatabase;
  return { adapter, db, sqlite };
}

function seedV1(sqlite: DatabaseSync) {
  sqlite.exec(SCHEMA_V1 + 'PRAGMA user_version = 1');
  sqlite.prepare('INSERT INTO goals (id, domain, status, data) VALUES (?, ?, ?, ?)').run(
    'legacy', 'strategy', 'active', '{"id":"legacy","title":"Walk","domain":"strategy","status":"active"}',
  );
  sqlite.prepare('INSERT INTO facts (id, data) VALUES (?, ?)').run(
    'historic', '{"id":"historic","meta":{"domain":"social"}}',
  );
}

afterEach(() => {
  for (const database of connections.splice(0)) database.close();
});

describe('migration and backup recovery with SQLite', () => {
  it('upgrades legacy rows once, preserves history and rejects future versions', async () => {
    const { sqlite, adapter, db } = openDatabase();
    seedV1(sqlite);
    const archived = vi.fn(async () => {
      expect((await captureDatabaseSnapshot(db, 1)).stores.goals?.[0]?.key).toBe('legacy');
    });
    await migrateDatabase(adapter, archived);
    await migrateDatabase(adapter, archived);
    expect(archived).toHaveBeenCalledTimes(1);
    expect(sqlite.prepare('PRAGMA user_version').get()?.user_version).toBe(2);
    expect(sqlite.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
    expect(sqlite.prepare('SELECT id FROM facts').get()?.id).toBe('historic');
    sqlite.exec('PRAGMA user_version = 99');
    await expect(migrateDatabase(adapter)).rejects.toThrow('compatible version');
    expect(sqlite.prepare('PRAGMA user_version').get()?.user_version).toBe(99);
  });

  it('rolls back DDL and version when migration is interrupted, then retries', async () => {
    const { sqlite, adapter } = openDatabase();
    seedV1(sqlite);
    const execute = adapter.execAsync;
    const fault = { ...adapter, async execAsync(sql: string) {
      await execute(sql);
      if (sql.includes('CREATE TABLE dimensions')) throw new Error('Simulated failure');
    } };
    await expect(migrateDatabase(fault)).rejects.toThrow('Simulated failure');
    expect(sqlite.prepare('SELECT name FROM sqlite_master WHERE name = ?').get('dimensions')).toBeUndefined();
    expect(sqlite.prepare('PRAGMA user_version').get()?.user_version).toBe(1);
    await migrateDatabase(adapter);
    expect(sqlite.prepare('PRAGMA user_version').get()?.user_version).toBe(2);
  });

  it('restores legacy and current backups and rolls back partial replacement', async () => {
    const source = openDatabase();
    seedV1(source.sqlite);
    const legacy = await captureDatabaseSnapshot(source.db, 1);
    await migrateDatabase(source.adapter);
    source.sqlite.prepare('INSERT INTO dimensions (id, data) VALUES (?, ?)').run('d1', '{"id":"d1","label":"Outdoors"}');
    const current = await captureDatabaseSnapshot(source.db);

    const target = openDatabase();
    await migrateDatabase(target.adapter);
    await importBackupPayload(target.db, legacy);
    const before = (await captureDatabaseSnapshot(target.db)).stores;
    expect(before.goals).toEqual(legacy.stores.goals);
    expect(before.dimensions).toEqual([]);

    target.sqlite.exec(`
      CREATE TRIGGER fail_dimension_insert BEFORE INSERT ON dimensions
      BEGIN SELECT RAISE(ABORT, 'Simulated write failure'); END;
    `);
    await expect(importBackupPayload(target.db, current)).rejects.toThrow('Simulated write failure');
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual(before);

    target.sqlite.exec('DROP TRIGGER fail_dimension_insert');
    await importBackupPayload(target.db, current);
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual(current.stores);

    const wrongKey = { ...current, stores: { ...current.stores, goals: [{ key: 'other', data: '{"id":"legacy"}' }] } };
    await expect(importBackupPayload(target.db, wrongKey)).rejects.toThrow('Invalid backup');
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual(current.stores);
  });
});
