import { SCHEMA_V1, SCHEMA_V2, SCHEMA_VERSION } from './schema';

type MigrationDatabase = {
  getFirstAsync<T>(sql: string): Promise<T | null>;
  execAsync(sql: string): Promise<void>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};

export async function migrateDatabase(
  db: MigrationDatabase,
  beforeUpgrade?: () => Promise<void>,
): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version;
  if (version === SCHEMA_VERSION) return;
  if (version !== 0 && version !== 1) {
    throw new Error('This database requires a compatible version of Actions.');
  }
  if (version === 1) await beforeUpgrade?.();

  // Startup owns this connection until migration and recovery finish.
  await db.withTransactionAsync(async () => {
    if (version === 0) await db.execAsync(SCHEMA_V1);
    await db.execAsync(SCHEMA_V2);
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}
