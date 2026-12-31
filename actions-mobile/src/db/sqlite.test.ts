import { expect, it, vi } from 'vitest';
import { openDatabaseAsync } from 'expo-sqlite';
import { DEMO_DB_NAME, getDatabase, isUsingDemoDatabase, MAIN_DB_NAME, setActiveDatabase } from './sqlite';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(async (name: string) => ({ name, execAsync: vi.fn() })),
}));
vi.mock('./migrations', () => ({ migrateDatabase: vi.fn() }));
vi.mock('./snapshots', () => ({ preserveLegacyDatabase: vi.fn() }));

it('publishes demo only after preparation succeeds and reuses each database on switching', async () => {
  const main = await getDatabase();
  await expect(setActiveDatabase(DEMO_DB_NAME, async () => {
    expect(await getDatabase()).toBe(main);
    throw new Error('Seed failed');
  })).rejects.toThrow('Seed failed');
  expect(isUsingDemoDatabase()).toBe(false);

  const openDemo = setActiveDatabase(DEMO_DB_NAME, async () => {
    expect(await getDatabase()).toBe(main);
  });
  const returnToMain = setActiveDatabase(MAIN_DB_NAME);
  const demo = await openDemo;
  expect(await returnToMain).toBe(main);
  expect(await setActiveDatabase(DEMO_DB_NAME)).toBe(demo);
  expect(isUsingDemoDatabase()).toBe(true);
  expect(vi.mocked(openDatabaseAsync).mock.calls).toEqual([[MAIN_DB_NAME], [DEMO_DB_NAME]]);
});
