import { createRequire } from 'node:module';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, localDateStr } from '../core/dateHelpers';
import { dimensionIdsFor } from '../core/dimensions';
import { createOccurrenceRecord } from '../core/occurrenceEngine';
import { changePlannedActions, deleteAction, latestScheduleUndo, setActionRestDay, setActionStatus, setActionsStatus, undoActionStatusChanges, undoPlannedActions } from './actionSchedule';
import { changeMealBundle, loadBodyTrackingSettings, mealItems, repeatMealItems, saveFoodEntry, saveWorkoutEntry, updateWorkoutEntry } from './bodyTracking';
import { createGoalAction, dimensionsRepository, goalActionRelation, linkedActions, loadDimensions, recentGoalWorkouts, setGoalAction, setGoalWorkout } from './goalPlanning';
import { completeHabitCheckIn, completeReminderCheckIn, reopenHabitCheckIn, undoHabitCheckIn } from './habitProof';
import { booksRepository, goalsRepository, habitsRepository, learningsRepository, logsRepository, occurrencesRepository, settingsRepository } from './launchRepositories';
import { recordLearningPractice, undoLearningPractice } from './learningPractice';
import { deleteEvidenceLog } from './evidenceLog';
import { migrateDatabase } from './migrations';
import { commitOnboarding, loadOnboardingDraft, saveOnboardingDraft } from './onboardingCommit';
import { countWorkoutEvidence, loadPlanReview, loadReviewDimensions } from './planReview';
import { recordQuickLogs } from './recordQuickLog';
import { groupRoutineActions, routinesRepository } from './routinePlanning';
import { LEGACY_STORES, SCHEMA_V1 } from './schema';
import { derivedColumnsForRow, keyColumnForStore, parseBackupPayload } from './snapshotFormat';
import { syncAndSettleHabitOccurrences } from './settleOccurrences';
import { captureDatabaseSnapshot, eraseSavedData, importBackupPayload, listDatabaseSnapshots, readDatabaseSnapshot } from './snapshots';
import { logAppOpenedToday, logFunnelEvent, summarizeFunnelLog } from './funnelLog';
import { getDatabase } from './sqlite';

const snapshotFiles = vi.hoisted(() => new Map<string, string>());
const writeSnapshot = vi.hoisted(() => vi.fn(async (uri: string, data: string) => { snapshotFiles.set(uri, data); }));
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///test/',
  getInfoAsync: async () => ({ exists: true }),
  readDirectoryAsync: async (directory: string) =>
    [...snapshotFiles.keys()].filter(uri => uri.startsWith(directory)).map(uri => uri.slice(directory.length)),
  writeAsStringAsync: writeSnapshot,
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    snapshotFiles.set(to, snapshotFiles.get(from)!);
    snapshotFiles.delete(from);
  },
  readAsStringAsync: async (uri: string) => snapshotFiles.get(uri),
  deleteAsync: async (path: string) => {
    for (const uri of snapshotFiles.keys()) {
      if (uri === path || (path.endsWith('/') && uri.startsWith(path))) snapshotFiles.delete(uri);
    }
  },
}));
vi.mock('expo-sqlite', () => ({}));
vi.mock('./sqlite', async importOriginal => ({
  ...await importOriginal<typeof import('./sqlite')>(),
  getDatabase: vi.fn(),
  markSnapshotDirty: vi.fn(),
  isUsingDemoDatabase: () => true,
}));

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

async function openCurrentDatabase() {
  const database = openDatabase();
  await migrateDatabase(database.adapter);
  vi.mocked(getDatabase).mockResolvedValue(database.db);
  return database;
}

const action = {
  id: 'read', name: 'Read', domain: 'knowledge', status: 'active', frequency: { type: 'daily' },
  createdAt: '2026-03-07T12:00:00Z',
} as const;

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
  snapshotFiles.clear();
  writeSnapshot.mockClear();
  for (const database of connections.splice(0)) database.close();
  vi.mocked(getDatabase).mockReset();
});

describe('migration and backup recovery with SQLite', () => {
  it('saves and copies a meal bundle atomically while preserving the original meals', async () => {
    const { db, sqlite } = await openCurrentDatabase();
    await saveFoodEntry({ date: '2026-12-31', meal: 'Breakfast', name: 'Oats', serving: '40 g', calories: 150, protein: 6, carbs: 25, fat: 3 });
    await saveFoodEntry({ date: '2026-12-31', meal: 'Breakfast', name: 'Curd', serving: 'Bowl', calories: 100, protein: 5, carbs: 7, fat: 5 });
    await logsRepository.write(db, { id: 'quick-lunch', date: '2026-12-31', axis: 'body', type: 'meal', title: 'Sandwich' });
    const entries = mealItems(await logsRepository.readAll(db), '2026-12-31', 'Breakfast');
    const [bundle] = await changeMealBundle({ title: 'Usual breakfast', items: entries });
    expect((await loadBodyTrackingSettings()).mealBundles).toEqual([bundle]);

    sqlite.exec(`CREATE TRIGGER fail_curd BEFORE INSERT ON logs WHEN NEW.date = '2027-01-01'
      AND json_extract(NEW.data, '$.title') = 'Curd' BEGIN SELECT RAISE(ABORT, 'disk fixture'); END;`);
    await expect(repeatMealItems('2027-01-01', bundle!.items, 0.5)).rejects.toThrow('disk fixture');
    expect(mealItems(await logsRepository.readAll(db), '2027-01-01', 'Breakfast')).toEqual([]);
    sqlite.exec('DROP TRIGGER fail_curd');

    await repeatMealItems('2027-01-01', bundle!.items, 0.5);
    const logs = await logsRepository.readAll(db);
    expect(mealItems(logs, '2027-01-01', 'Breakfast')).toEqual(expect.arrayContaining([
      expect.objectContaining({ title: 'Oats', serving: '20 g', calories: 75, protein: 3 }),
      expect.objectContaining({ title: 'Curd', serving: '0.5× Bowl', calories: 50 }),
    ]));
    expect(mealItems(logs, '2026-12-31', 'Breakfast')).toEqual(entries);
    await repeatMealItems('2027-01-01', mealItems(logs, '2026-12-31', 'Snack'), 1);
    expect(mealItems(await logsRepository.readAll(db), '2027-01-01', 'Snack'))
      .toEqual([{ title: 'Sandwich', meal: 'Snack', serving: '' }]);
    expect(await changeMealBundle({ removeId: bundle!.id })).toEqual([]);
  });

  it('preserves a portable synthetic Android upgrade fixture across every legacy store', async () => {
    const { db, adapter, sqlite } = openDatabase();
    sqlite.exec(`${SCHEMA_V1} PRAGMA user_version = 1`);
    const day = '2026-12-22';
    const timestamp = `${day}T12:00:00.000Z`;
    const rows = {
      settings: [{ key: 'remindersEnabled', value: false }, { key: 'quietHours', value: { start: '22:00', end: '07:00' } }],
      appMeta: [{ key: 'onboarded', value: true }],
      axis_config: [{ key: 'body', enabled: true }],
      habits: [
        { ...action, id: 'qa_read', name: 'Read ten pages', createdAt: timestamp },
        { ...action, id: 'qa_archived', name: 'Archived writing habit', domain: 'creativity', status: 'archived', createdAt: timestamp },
      ],
      habitOccurrences: [
        { ...createOccurrenceRecord({ habitId: 'qa_read', scheduledFor: day, status: 'completed' }), completedAt: timestamp },
        createOccurrenceRecord({ habitId: 'qa_archived', scheduledFor: day, status: 'excused', reason: 'rest_day' }),
      ],
      logs: [{ id: 'qa_workout_log', date: day, axis: 'body', type: 'gym_session', title: 'Fixture strength session', sessionId: 'qa_workout' }],
      goals: [{ id: 'qa_goal', title: 'Finish a book', domain: 'knowledge', status: 'active', targets: [{ id: 'qa_target', text: 'Read a chapter', completed: true }] }],
      milestones: [{ id: 'qa_milestone', goalId: 'qa_goal', status: 'active', title: 'Halfway through' }],
      learnings: [{ id: 'qa_topic', title: 'Synthetic topic', topic: 'Practice', status: 'active', practiceCount: 1 }],
      evidence: [{ id: 'qa_evidence', type: 'fixture', objectId: 'qa_goal', title: 'Fixture evidence' }],
      facts: [
        { id: 'qa_workout_fact', type: 'body.training.session', objectId: 'qa_workout', localDate: day, occurredAt: timestamp, recordedAt: timestamp, source: { type: 'manual' }, value: 1, meta: { domain: 'body' } },
        { id: 'qa_social_fact', type: 'fixture', localDate: day, meta: { domain: 'social' } },
        { id: 'qa_discipline_fact', type: 'fixture', localDate: day, meta: { domain: 'discipline' } },
      ],
      statSnapshots: [{ id: 'qa_stat', axis: 'body', date: day, value: 1 }],
      lifeObjects: [{ id: 'qa_object', type: 'fixture', status: 'active' }],
      relations: [goalActionRelation('qa_goal', 'qa_read')],
      books: [{ id: 'qa_book', title: 'Synthetic book', status: 'active', currentPage: 10, totalPages: 100 }],
      gymSessions: [{ id: 'qa_workout', title: 'Fixture strength session', axis: 'body', date: day, supportingFactIds: ['qa_workout_fact'], exercises: [] }],
    };
    for (const store of LEGACY_STORES) {
      const keyColumn = keyColumnForStore(store);
      for (const row of rows[store]) {
        const key = keyColumn === 'key' && 'key' in row ? row.key : 'id' in row ? row.id : undefined;
        expect(key).toBeTruthy();
        const derived = derivedColumnsForRow(store, row);
        const columns = [keyColumn, ...Object.keys(derived), 'data'];
        sqlite.prepare(`INSERT INTO ${store} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
          .run(key!, ...Object.values(derived), JSON.stringify(row));
      }
    }
    const legacy = await captureDatabaseSnapshot(db, 1);
    const fixtureJson = JSON.stringify(legacy, null, 2);
    const exportedV1 = parseBackupPayload(fixtureJson);
    expect(Object.keys(exportedV1.stores)).toHaveLength(16);
    if (process.env.ACTIONS_PACK_DEVICE_FIXTURE === '1') {
      const parent = resolve('dist', 'pack-device');
      await mkdir(parent, { recursive: true });
      const directory = await mkdtemp(resolve(parent, 'upgrade-'));
      await writeFile(resolve(directory, 'legacy-backup.json'), fixtureJson, 'utf8');
      sqlite.prepare('VACUUM INTO ?').run(resolve(directory, 'legacy-v1.db'));
      console.info(`Synthetic Android upgrade fixture: ${directory}`);
    }
    await migrateDatabase(adapter);
    await migrateDatabase(adapter);
    expect(sqlite.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
    expect(sqlite.prepare('PRAGMA user_version').get()?.user_version).toBe(2);
    expect((await captureDatabaseSnapshot(db)).stores).toEqual({ ...exportedV1.stores, dimensions: [], goalObservations: [], routines: [] });

    const target = await openCurrentDatabase();
    await importBackupPayload(target.db, exportedV1);
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual((await captureDatabaseSnapshot(db)).stores);
  });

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

  it('preserves a populated legacy plan and backup when recovery-copy creation fails', async () => {
    const { sqlite, adapter, db } = openDatabase();
    seedV1(sqlite);
    await db.withExclusiveTransactionAsync(async transaction => {
      for (let index = 0; index < 100; index++) {
        await goalsRepository.write(transaction, { id: `goal-${index}`, title: `Goal ${index}`, domain: 'strategy', status: 'active' });
      }
      for (let index = 0; index < 1000; index++) {
        const id = `action-${index}`;
        await habitsRepository.write(transaction, { ...action, id, status: index % 2 ? 'active' : 'archived' });
        await occurrencesRepository.write(transaction, createOccurrenceRecord({
          habitId: id, scheduledFor: '2026-03-08', status: index % 2 ? 'completed' : 'excused',
        }));
      }
    });
    const original = (await captureDatabaseSnapshot(db, 1)).stores;
    await expect(migrateDatabase(adapter, async () => { throw new Error('Recovery copy failed'); })).rejects.toThrow('Recovery copy failed');
    expect(sqlite.prepare('PRAGMA user_version').get()?.user_version).toBe(1);
    expect((await captureDatabaseSnapshot(db, 1)).stores).toEqual(original);
    await migrateDatabase(adapter);
    expect((await captureDatabaseSnapshot(db)).stores).toEqual({ ...original, dimensions: [], goalObservations: [], routines: [] });
    expect(sqlite.prepare('PRAGMA integrity_check').get()?.integrity_check).toBe('ok');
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
    writeSnapshot.mockRejectedValueOnce(new Error('Disk full'));
    await expect(importBackupPayload(target.db, current)).rejects.toThrow('Could not save a recovery copy');
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual(before);

    target.sqlite.exec(`
      CREATE TRIGGER fail_dimension_insert BEFORE INSERT ON dimensions
      BEGIN SELECT RAISE(ABORT, 'Simulated write failure'); END;
    `);
    await expect(importBackupPayload(target.db, current)).rejects.toThrow('Simulated write failure');
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual(before);

    target.sqlite.exec('DROP TRIGGER fail_dimension_insert');
    await importBackupPayload(target.db, current);
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual(current.stores);
    const recoveries = (await listDatabaseSnapshots()).filter(file => file.name.startsWith('pre-restore-'));
    expect(recoveries).toHaveLength(3);
    const saved = await Promise.all(recoveries.map(file => readDatabaseSnapshot(file.uri)));
    expect(saved.filter(snapshot => JSON.stringify(snapshot?.stores) === JSON.stringify(before))).toHaveLength(2);

    const wrongKey = { ...current, stores: { ...current.stores, goals: [{ key: 'other', data: '{"id":"legacy"}' }] } };
    await expect(importBackupPayload(target.db, wrongKey)).rejects.toThrow('Invalid backup');
    expect((await captureDatabaseSnapshot(target.db)).stores).toEqual(current.stores);
  });

  it('keeps concurrent local funnel writes, legacy events and one app-open event per day', async () => {
    const { db } = await openCurrentDatabase();
    const date = localDateStr();
    await settingsRepository.write(db, {
      id: 'productFunnelLog', key: 'productFunnelLog',
      value: [
        { event: 'onboarding_finished', date, at: new Date().toISOString() },
        { event: 'app_opened_day', date, at: new Date().toISOString() },
      ],
    });
    await Promise.all([
      ...Array.from({ length: 325 }, () => logFunnelEvent('habit_completed')),
      logAppOpenedToday(),
      logAppOpenedToday(),
    ]);
    expect(await summarizeFunnelLog()).toMatchObject({ totalEvents: 327, completions: 325, activeDays: 1, onboardingCompleted: true });
    await settingsRepository.remove(db, 'productFunnelLog');
    await Promise.all([logAppOpenedToday(), logAppOpenedToday()]);
    expect(await summarizeFunnelLog()).toMatchObject({ totalEvents: 326, completions: 325 });
  });
});

describe('planning commands with SQLite', () => {
  it('removes a practice only from its own topic and recomputes the last practice from supported backups', async () => {
    const { db } = await openCurrentDatabase();
    await learningsRepository.write(db, { id: 'topic', title: 'Study', topic: 'Study', status: 'active', practiceCount: 1 });
    await learningsRepository.write(db, { id: 'other', title: 'Other', topic: 'Other', status: 'active', practiceCount: 0 });
    await logsRepository.write(db, {
      id: 'learning_practice_topic_1767254400000_legacy', date: '2026-01-01', type: 'learning_practice', axis: 'knowledge', learningId: 'topic',
    });
    const first = await recordLearningPractice('topic');
    const second = await recordLearningPractice('topic');
    expect(await undoLearningPractice('other', first.logId)).toBe(false);
    expect(await undoLearningPractice('topic', second.logId)).toBe(true);
    expect(await undoLearningPractice('topic', second.logId)).toBe(false);
    expect(await learningsRepository.read(db, 'topic')).toMatchObject({ practiceCount: 2 });
    await deleteEvidenceLog(first.logId);
    expect(await learningsRepository.read(db, 'topic')).toMatchObject({ practiceCount: 1, lastPracticedAt: new Date(1767254400000).toISOString() });
    expect(await learningsRepository.read(db, 'other')).toMatchObject({ practiceCount: 0 });
    expect((await captureDatabaseSnapshot(db)).stores.logs).toHaveLength(1);
  });
  it('erases all stores atomically, keeps the database version and requires explicit restore', async () => {
    const { db, sqlite, adapter } = await openCurrentDatabase();
    const goal = { id: 'goal', title: 'Plan', domain: '', status: 'active' } as const;
    await goalsRepository.write(db, goal);
    await habitsRepository.write(db, action);
    await setGoalAction(goal.id, action.id, true);
    await routinesRepository.write(db, { id: 'routine', title: 'Morning', actionIds: [action.id], status: 'active' });
    const backup = await captureDatabaseSnapshot(db);
    sqlite.exec("CREATE TRIGGER fail_erase BEFORE DELETE ON routines BEGIN SELECT RAISE(ABORT, 'Erase failed'); END;");
    await expect(eraseSavedData(db)).rejects.toThrow('Erase failed');
    expect((await captureDatabaseSnapshot(db)).stores).toEqual(backup.stores);
    sqlite.exec('DROP TRIGGER fail_erase');
    await eraseSavedData(db);
    await migrateDatabase(adapter);
    expect(Object.values((await captureDatabaseSnapshot(db)).stores).every(rows => rows.length === 0)).toBe(true);
    expect(sqlite.prepare('PRAGMA user_version').get()?.user_version).toBe(2);
    await importBackupPayload(db, backup);
    expect((await captureDatabaseSnapshot(db)).stores).toEqual(backup.stores);
  });

  it('undoes a bulk pause without overwriting unrelated edits or later status changes', async () => {
    const { db } = await openCurrentDatabase();
    const second = { ...action, id: 'second' };
    await habitsRepository.write(db, action);
    await habitsRepository.write(db, second);
    const pause = () => setActionsStatus([action.id, second.id, action.id], 'paused', '2026-12-22');
    const changes = await pause();
    expect(changes).toHaveLength(2);
    const paused = await habitsRepository.read(db, second.id);
    await habitsRepository.write(db, { ...paused!, name: 'Edited title' });
    expect(await undoActionStatusChanges(changes)).toBe(true);
    expect(await habitsRepository.read(db, second.id)).toMatchObject({ status: 'active', name: 'Edited title' });
    const later = await pause();
    await setActionStatus(second.id, 'archived', '2026-12-23');
    expect(await undoActionStatusChanges(later)).toBe(false);
    expect(await habitsRepository.read(db, action.id)).toMatchObject({ status: 'paused' });
    expect(await habitsRepository.read(db, second.id)).toMatchObject({ status: 'archived' });
  });
  it('recovers onboarding drafts and atomically retries routine setup without duplicates', async () => {
    const { db, sqlite } = await openCurrentDatabase();
    const draft = { goal: '', why: '', routine: 'Morning plan', mode: 'routine', action: 'Read', repeat: true, reminder: false } as const;
    await saveOnboardingDraft(draft);
    expect(await loadOnboardingDraft()).toEqual(draft);
    sqlite.exec("CREATE TRIGGER fail_onboarding BEFORE INSERT ON appMeta WHEN NEW.key = 'onboarded' BEGIN SELECT RAISE(ABORT, 'Setup failed'); END;");
    await expect(commitOnboarding(draft)).rejects.toThrow('Setup failed');
    expect(await habitsRepository.readAll(db)).toEqual([]);
    expect(await routinesRepository.readAll(db)).toEqual([]);
    expect(await loadOnboardingDraft()).toEqual(draft);
    sqlite.exec('DROP TRIGGER fail_onboarding');
    await commitOnboarding(draft);
    await commitOnboarding({ ...draft, action: 'Duplicate' });
    await saveOnboardingDraft(draft);
    expect((await habitsRepository.readAll(db)).map(item => item.name)).toEqual(['Read']);
    expect(await routinesRepository.readAll(db)).toMatchObject([{ title: 'Morning plan', actionIds: ['onboarding_action'] }]);
    expect(await goalsRepository.readAll(db)).toEqual([]);
    expect(await settingsRepository.read(db, 'onboardingDraft')).toBeNull();
    expect(await settingsRepository.read(db, 'remindersEnabled')).toBeNull();
    expect(await settingsRepository.read(db, 'workspacePreferences')).toMatchObject({ value: { version: 1, pinVitality: false } });
  });

  it('commits a standalone action with the chosen reminder and Vitality pin', async () => {
    const { db } = await openCurrentDatabase();
    await commitOnboarding({ goal: '', why: '', action: 'Study', mode: 'action', repeat: true,
      reminder: true, reminderTime: '19:30', pinVitality: true });
    expect(await goalsRepository.readAll(db)).toEqual([]);
    expect(await routinesRepository.readAll(db)).toEqual([]);
    expect(await habitsRepository.read(db, 'onboarding_action')).toMatchObject({ name: 'Study', reminderEnabled: true, reminderTime: '19:30' });
    expect(await settingsRepository.read(db, 'workspacePreferences')).toMatchObject({ value: { version: 1, pinVitality: true } });
  });

  it('schedules routine grouping separately and restores optional steps without duplicating actions', async () => {
    const { db } = await openCurrentDatabase();
    const first = { id: 'first', title: 'Morning', actionIds: ['a', 'b'], optionalActionIds: ['b'], frequency: { type: 'custom' as const, days: [1] }, status: 'active' as const };
    const second = { id: 'second', title: 'Evening', actionIds: ['b', 'c'], status: 'active' as const };
    for (const routine of [first, second]) await routinesRepository.write(db, routine);
    const snapshot = await captureDatabaseSnapshot(db);
    await routinesRepository.remove(db, first.id);
    await importBackupPayload(db, snapshot);
    const routines = await routinesRepository.readAll(db);
    const rows = ['a', 'b', 'c', 'd'].map(id => ({ id }));
    const monday = groupRoutineActions(rows, routines, '2026-03-09');
    expect(monday.groups.map(group => group.actions.map(item => item.id))).toEqual([['a', 'b'], ['c']]);
    expect(monday.groups[0]?.routine.optionalActionIds).toEqual(['b']);
    expect(monday.remaining.map(item => item.id)).toEqual(['d']);
    const tuesday = groupRoutineActions(rows, routines, '2026-03-10');
    expect(tuesday.groups.map(group => group.actions.map(item => item.id))).toEqual([['b', 'c']]);
    expect(tuesday.remaining.map(item => item.id)).toEqual(['a', 'd']);
    expect(await occurrencesRepository.readAll(db)).toEqual([]);
  });

  it('undoes a move atomically, preserves a pre-existing destination and respects a later check-in', async () => {
    const { db } = await openCurrentDatabase();
    const today = localDateStr();
    const tomorrow = addDays(today, 1);
    const source = createOccurrenceRecord({ habitId: action.id, scheduledFor: today, status: 'expected' });
    const destination = createOccurrenceRecord({ habitId: action.id, scheduledFor: tomorrow, status: 'expected' });
    await habitsRepository.write(db, action);
    await occurrencesRepository.write(db, source);
    const move = () => changePlannedActions([source.id], { moveTo: tomorrow });
    const changes = await move();
    expect(await move()).toEqual([]);
    expect(await occurrencesRepository.read(db, destination.id)).toMatchObject({ reason: 'rescheduled' });
    const recovered = latestScheduleUndo(await occurrencesRepository.readAll(db), today);
    expect(recovered).toEqual(changes);
    expect(await undoPlannedActions(recovered)).toBe(true);
    expect(latestScheduleUndo(await occurrencesRepository.readAll(db), today)).toEqual([]);
    expect(await undoPlannedActions(changes)).toBe(false);
    expect(await occurrencesRepository.read(db, source.id)).toEqual(source);
    expect(await occurrencesRepository.read(db, destination.id)).toBeNull();
    await occurrencesRepository.write(db, destination);
    expect(await undoPlannedActions(await move())).toBe(true);
    expect(await occurrencesRepository.read(db, destination.id)).toEqual(destination);
    const later = await move();
    await completeHabitCheckIn(action, destination.id, 'full');
    expect(await undoPlannedActions(later)).toBe(false);
    expect(await occurrencesRepository.read(db, destination.id)).toMatchObject({ status: 'completed' });
    expect(await occurrencesRepository.read(db, source.id)).toMatchObject({ reason: 'parked' });
  });

  it('skips only the current open check-in and restores it on Undo', async () => {
    const { db } = await openCurrentDatabase();
    const today = localDateStr();
    const yesterday = addDays(today, -1);
    const prior = createOccurrenceRecord({ habitId: action.id, scheduledFor: yesterday, status: 'unknown' });
    const current = createOccurrenceRecord({ habitId: action.id, scheduledFor: today, status: 'expected' });
    await habitsRepository.write(db, action);
    await occurrencesRepository.write(db, prior);
    await occurrencesRepository.write(db, current);

    await expect(changePlannedActions([current.id], 'skip', { todayOnly: yesterday })).rejects.toThrow('The date changed');
    const changes = await changePlannedActions([prior.id, current.id, current.id], 'skip', { todayOnly: today });
    expect(changes).toHaveLength(1);
    expect(await occurrencesRepository.read(db, prior.id)).toEqual(prior);
    expect(await occurrencesRepository.read(db, current.id)).toMatchObject({ status: 'missed', reason: 'skipped' });
    expect(await completeHabitCheckIn(action, current.id, 'full')).toBeNull();
    expect(await undoPlannedActions(changes)).toBe(true);
    expect(await occurrencesRepository.read(db, current.id)).toEqual(current);
  });

  it('keeps the entire Today plan when moving a group conflicts with a recorded destination', async () => {
    const { db } = await openCurrentDatabase();
    const today = localDateStr();
    const tomorrow = addDays(today, 1);
    const second = { ...action, id: 'second-action' };
    const firstSource = createOccurrenceRecord({ habitId: action.id, scheduledFor: today, status: 'expected' });
    const secondSource = createOccurrenceRecord({ habitId: second.id, scheduledFor: today, status: 'expected' });
    const firstDestination = createOccurrenceRecord({ habitId: action.id, scheduledFor: tomorrow, status: 'expected' });
    const conflict = createOccurrenceRecord({ habitId: second.id, scheduledFor: tomorrow, status: 'completed' });
    await habitsRepository.write(db, action);
    await habitsRepository.write(db, second);
    await occurrencesRepository.write(db, firstSource);
    await occurrencesRepository.write(db, secondSource);
    await occurrencesRepository.write(db, conflict);

    await expect(changePlannedActions([firstSource.id, secondSource.id], { moveTo: tomorrow }, { todayOnly: today }))
      .rejects.toThrow('already a recorded check-in');
    expect(await occurrencesRepository.read(db, firstSource.id)).toEqual(firstSource);
    expect(await occurrencesRepository.read(db, secondSource.id)).toEqual(secondSource);
    expect(await occurrencesRepository.read(db, firstDestination.id)).toBeNull();
    expect(await occurrencesRepository.read(db, conflict.id)).toEqual(conflict);
  });

  it('moves a one-off check-in to a chosen date while honoring both legacy rest settings', async () => {
    const { db } = await openCurrentDatabase();
    const today = localDateStr();
    const future = addDays(today, 9);
    const oneOff = { ...action, oneOffDate: today };
    const source = createOccurrenceRecord({ habitId: action.id, scheduledFor: today, status: 'expected' });
    const moved = createOccurrenceRecord({ habitId: action.id, scheduledFor: future, status: 'expected', reason: 'rescheduled' });
    await habitsRepository.write(db, oneOff);
    await occurrencesRepository.write(db, source);
    const move = () => changePlannedActions([source.id], { moveTo: future });

    await expect(changePlannedActions([source.id], { moveTo: today })).rejects.toThrow('Choose a future date');
    await settingsRepository.write(db, { id: 'restDay', key: 'restDay', value: future });
    await expect(move()).rejects.toThrow('Choose a day without planned rest');
    await settingsRepository.remove(db, 'restDay');
    await settingsRepository.write(db, { id: `restDay:${future}`, key: `restDay:${future}`, value: 'true' });
    await expect(move()).rejects.toThrow('Choose a day without planned rest');
    await settingsRepository.remove(db, `restDay:${future}`);
    expect(await occurrencesRepository.readAll(db)).toEqual([source]);

    const change = await move();
    expect(await habitsRepository.read(db, action.id)).toEqual(oneOff);
    expect((await syncAndSettleHabitOccurrences(future)).occurrences.filter(item => item.scheduledFor === future)).toEqual([moved]);
    expect(await undoPlannedActions(change)).toBe(true);
    expect(await occurrencesRepository.readAll(db)).toEqual([source]);
  });

  it('reviews unopened days from the saved local creation date and prospective revisions', async () => {
    const { db } = await openCurrentDatabase();
    await habitsRepository.write(db, {
      ...action, createdAt: '2026-03-07T23:30:00Z', createdLocalDate: '2026-03-08',
      scheduleRevisions: [
        { effectiveOn: '2026-03-08', frequency: { type: 'daily' } },
        { effectiveOn: '2026-03-11', frequency: { type: 'custom', days: [4] } },
      ],
    });
    await setActionRestDay('2026-03-09', true);
    expect(await loadPlanReview(undefined, '2026-03-11')).toMatchObject({ planned: 2, unrecorded: 2, excused: 1 });
    expect(await occurrencesRepository.readAll(db)).toEqual([]);
    const { occurrences } = await syncAndSettleHabitOccurrences('2026-03-12');
    expect(occurrences.map(item => item.scheduledFor).sort()).toEqual(['2026-03-08', '2026-03-10', '2026-03-12']);
  });

  it('counts a shared workout once and follows corrections and unlinking by source ID', async () => {
    const { db, sqlite } = await openCurrentDatabase();
    const first = { id: 'first', title: 'Build strength', domain: '', status: 'active' } as const;
    const second = { ...first, id: 'second' };
    await goalsRepository.write(db, first);
    await goalsRepository.write(db, second);
    const input = { date: '2026-03-09', title: 'Leg day', notes: '', durationMinutes: 15, isBenchmarkAttempt: false, exercises: [{ name: 'Squat', sets: 2, reps: 8, weight: 40 }] };
    const workout = await saveWorkoutEntry(input);
    await setGoalWorkout(first.id, workout.id, true);
    await setGoalWorkout(first.id, workout.id, true);
    await setGoalWorkout(second.id, workout.id, true);
    expect(await countWorkoutEvidence('2026-03-09')).toBe(1);
    expect(await countWorkoutEvidence('2026-03-08')).toBe(0);
    expect(await loadPlanReview(first, '2026-03-09')).toMatchObject({ planned: 0, completed: 0 });
    await updateWorkoutEntry(workout.id, { ...input, title: 'Squats' });
    for (const goal of [first, second]) {
      expect(await recentGoalWorkouts(goal.id)).toMatchObject([{ record: { id: workout.id, title: 'Squats' }, source: 'Train' }]);
    }
    await setGoalWorkout(first.id, workout.id, false);
    expect(sqlite.prepare('SELECT sourceId FROM relations').get()?.sourceId).toBe(second.id);
    expect(await countWorkoutEvidence('2026-03-09')).toBe(1);
    expect(sqlite.prepare('SELECT COUNT(*) AS total FROM facts').get()?.total).toBe(1);
  });

  it('maps both legacy dimensions and preserves historical attribution through reclassification, rename, archive and restore', async () => {
    const { db, adapter, sqlite } = openDatabase();
    sqlite.exec(SCHEMA_V1 + 'PRAGMA user_version = 1');
    vi.mocked(getDatabase).mockResolvedValue(db);
    const legacyAction = { ...action, secondaryDomain: 'strategy', primaryShare: 75 };
    const goal = { id: 'legacy-goal', title: 'Plan', domain: 'strategy', secondaryDomain: 'social', status: 'active' } as const;
    const dated = (date: string) => createOccurrenceRecord({ habitId: action.id, scheduledFor: date, status: 'expected' });
    const legacyOccurrence = {
      ...dated('2026-03-06'), status: 'completed' as const,
      attribution: { primary: 'body', secondary: 'strategy', primaryShare: 60 },
    };
    const firstCheckIn = dated('2026-03-07');
    const secondCheckIn = dated('2026-03-08');
    await goalsRepository.write(db, goal);
    await habitsRepository.write(db, legacyAction);
    await occurrencesRepository.write(db, legacyOccurrence);
    await occurrencesRepository.write(db, firstCheckIn);
    await occurrencesRepository.write(db, secondCheckIn);
    await migrateDatabase(adapter);

    expect(dimensionIdsFor(legacyAction)).toEqual(['knowledge', 'strategy']);
    expect(dimensionIdsFor(goal)).toEqual(['strategy', 'social']);
    expect(await loadDimensions()).toEqual(expect.arrayContaining([
      { id: 'knowledge', label: 'Intellect' }, { id: 'strategy', label: 'Clarity' },
      { id: 'social', label: 'Connection', archived: true },
    ]));
    expect((await loadReviewDimensions()).find(item => item.id === 'strategy')).toMatchObject({ goals: [goal], actions: [legacyAction] });
    await completeHabitCheckIn(legacyAction, firstCheckIn.id, 'full');

    const custom = { id: 'custom', label: 'Time outside & creative practice' };
    const classified = { ...legacyAction, dimensionIds: [custom.id] };
    await dimensionsRepository.write(db, custom);
    await habitsRepository.write(db, classified);
    await completeHabitCheckIn(classified, secondCheckIn.id, 'full');
    const renamed = { ...custom, label: 'Outdoor practice' };
    await dimensionsRepository.write(db, renamed);
    expect((await loadReviewDimensions()).find(item => item.id === custom.id)).toMatchObject({ ...renamed, actions: [classified] });

    await dimensionsRepository.write(db, { ...renamed, archived: true });
    expect((await loadReviewDimensions()).some(item => item.id === custom.id)).toBe(false);
    expect(await habitsRepository.read(db, action.id)).toEqual(classified);
    const backup = await captureDatabaseSnapshot(db);
    const restored = await openCurrentDatabase();
    await importBackupPayload(restored.db, backup);
    expect(await dimensionsRepository.read(restored.db, custom.id)).toEqual({ ...renamed, archived: true });
    expect(await occurrencesRepository.read(restored.db, legacyOccurrence.id)).toEqual(legacyOccurrence);
    expect(await occurrencesRepository.read(restored.db, firstCheckIn.id)).toMatchObject({
      dimensionIds: ['knowledge', 'strategy'], attribution: { primary: 'knowledge', secondary: 'strategy', primaryShare: 75 },
    });
    expect(await occurrencesRepository.read(restored.db, secondCheckIn.id)).toMatchObject({ dimensionIds: [custom.id] });
    await dimensionsRepository.write(restored.db, { ...renamed, archived: false });
    expect((await loadReviewDimensions()).find(item => item.id === custom.id)?.actions).toEqual([classified]);
    const unclassified = { ...classified, dimensionIds: [] };
    await habitsRepository.write(restored.db, unclassified);
    expect(dimensionIdsFor(unclassified)).toEqual([]);
    expect((await loadReviewDimensions()).flatMap(item => item.actions)).toEqual([]);
    expect(await occurrencesRepository.read(restored.db, secondCheckIn.id)).toMatchObject({ dimensionIds: [custom.id] });
  });

  it('rolls back action creation on link failure and counts a shared action once', async () => {
    const { sqlite, db } = await openCurrentDatabase();
    const first = { id: 'first', title: 'First goal', domain: '', status: 'active' } as const;
    const second = { ...first, id: 'second' };
    await goalsRepository.write(db, first);
    await goalsRepository.write(db, second);
    sqlite.exec(`CREATE TRIGGER fail_link BEFORE INSERT ON relations BEGIN SELECT RAISE(ABORT, 'Link failed'); END;`);
    await expect(createGoalAction(first.id, 'shared', 'Walk', false)).rejects.toThrow('Link failed');
    expect(await habitsRepository.read(db, 'shared')).toBeNull();
    sqlite.exec('DROP TRIGGER fail_link');
    await createGoalAction(first.id, 'shared', 'Walk', false);
    await createGoalAction(first.id, 'shared', 'Walk', false);
    await setGoalAction(second.id, 'shared', true);
    await setGoalAction(second.id, 'shared', true);
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM relations').get()?.count).toBe(2);
    await occurrencesRepository.write(db, createOccurrenceRecord({ habitId: 'shared', scheduledFor: '2026-03-08', status: 'completed' }));
    for (const goal of [undefined, first, second]) {
      expect(await loadPlanReview(goal, '2026-03-08')).toMatchObject({ planned: 1, completed: 1 });
    }
    await setGoalAction(first.id, 'shared', false);
    expect(await linkedActions(first.id)).toEqual(new Set());
    expect(await linkedActions(second.id)).toEqual(new Set(['shared']));
    expect(await habitsRepository.read(db, 'shared')).not.toBeNull();
    const beforeDelete = (await captureDatabaseSnapshot(db)).stores;
    sqlite.exec(`CREATE TRIGGER fail_delete BEFORE DELETE ON habits BEGIN SELECT RAISE(ABORT, 'Delete failed'); END;`);
    await expect(deleteAction('shared')).rejects.toThrow('Delete failed');
    expect((await captureDatabaseSnapshot(db)).stores).toEqual(beforeDelete);
    sqlite.exec('DROP TRIGGER fail_delete');
    await deleteAction('shared');
    expect(await linkedActions(second.id)).toEqual(new Set());
    expect(await habitsRepository.read(db, 'shared')).toBeNull();
    expect(await occurrencesRepository.readAll(db)).toEqual([]);
  });

  it('keeps recorded history and separates pause, rest, skip, and unrecorded dates after resuming', async () => {
    const { db } = await openCurrentDatabase();
    await habitsRepository.write(db, { ...action, createdAt: '2026-03-05T12:00:00' });
    await syncAndSettleHabitOccurrences('2026-03-07');
    const first = createOccurrenceRecord({ habitId: action.id, scheduledFor: '2026-03-05', status: 'expected' });
    await changePlannedActions([first.id], 'skip');
    await setActionRestDay('2026-03-06', true);
    await setActionStatus(action.id, 'paused', '2026-03-07');
    await setActionStatus(action.id, 'paused', '2026-03-08');
    await setActionStatus(action.id, 'archived', '2026-03-08');
    await setActionStatus(action.id, 'active', '2026-03-10');
    const { occurrences } = await syncAndSettleHabitOccurrences('2026-03-11');
    expect(occurrences.map(({ scheduledFor, status, reason }) => [scheduledFor, status, reason]).sort()).toEqual([
      ['2026-03-05', 'missed', 'skipped'], ['2026-03-06', 'excused', 'rest_day'],
      ['2026-03-07', 'excused', 'action_inactive'], ['2026-03-10', 'expected', null], ['2026-03-11', 'expected', null],
    ]);
    expect(await loadPlanReview(undefined, '2026-03-10')).toEqual({
      planned: 2, completed: 0, partial: 0, unrecorded: 1, missed: 1, excused: 2,
    });
  });

  it('rolls back proof writes, handles replay, and undoes exactly the committed effects', async () => {
    const { db, sqlite } = await openCurrentDatabase();
    const pending = createOccurrenceRecord({ habitId: action.id, scheduledFor: '2026-03-08', status: 'expected' });
    await habitsRepository.write(db, action);
    await occurrencesRepository.write(db, pending);
    const book = { id: 'book', title: 'Novel', status: 'active', currentPage: 20, updatedAt: '2026-03-07T12:00:00Z' };
    await booksRepository.write(db, book);
    const proof = { kind: 'book_reading', bookId: book.id, bookTitle: book.title, value: 5, unit: 'pages', loggedAt: '2026-03-08T12:00:00Z' } as const;
    const before = (await captureDatabaseSnapshot(db)).stores;
    sqlite.exec(`CREATE TRIGGER fail_check_in BEFORE INSERT ON habitOccurrences BEGIN SELECT RAISE(ABORT, 'Check-in failed'); END;`);
    await expect(completeHabitCheckIn(action, pending.id, 'full', proof)).rejects.toThrow('Check-in failed');
    expect((await captureDatabaseSnapshot(db)).stores).toEqual(before);
    sqlite.exec('DROP TRIGGER fail_check_in');
    const change = await completeHabitCheckIn(action, pending.id, 'full', proof);
    expect(change).not.toBeNull();
    expect(await completeHabitCheckIn(action, pending.id, 'full', proof)).toBeNull();
    expect(await booksRepository.read(db, book.id)).toMatchObject({ currentPage: 25 });
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM logs').get()?.count).toBe(1);
    await undoHabitCheckIn(change!);
    expect(await undoHabitCheckIn(change!)).toBeNull();
    expect((await captureDatabaseSnapshot(db)).stores).toEqual(before);
  });

  it('rolls back quick-log artifacts and leaves a reopened check-in open after replay', async () => {
    const { db, sqlite } = await openCurrentDatabase();
    const pending = createOccurrenceRecord({ habitId: action.id, scheduledFor: '2026-03-08', status: 'expected' });
    await habitsRepository.write(db, action);
    await occurrencesRepository.write(db, pending);
    const save = () => recordQuickLogs([{ kind: 'walk', text: 'Walk', value: 15, unit: 'min', axis: 'body' }], 'intent', [{ habit: action, occurrenceId: pending.id }]);
    const before = (await captureDatabaseSnapshot(db)).stores;
    sqlite.exec(`CREATE TRIGGER fail_quick_log BEFORE INSERT ON habitOccurrences BEGIN SELECT RAISE(ABORT, 'Quick log failed'); END;`);
    await expect(save()).rejects.toThrow('Quick log failed');
    expect((await captureDatabaseSnapshot(db)).stores).toEqual(before);
    sqlite.exec('DROP TRIGGER fail_quick_log');
    await save();
    expect(await occurrencesRepository.read(db, pending.id)).toMatchObject({ status: 'completed', dimensionIds: ['knowledge'] });
    await reopenHabitCheckIn(pending.id);
    await save();
    expect(await occurrencesRepository.read(db, pending.id)).toMatchObject({ status: 'expected' });
    const after = (await captureDatabaseSnapshot(db)).stores;
    expect(after.logs).toHaveLength(1);
    expect(after.gymSessions).toHaveLength(1);
    expect(after.facts).toHaveLength(1);
  });

  it('accepts a reminder once and respects the saved schedule, pause, and legacy and dated rest keys', async () => {
    const { db } = await openCurrentDatabase();
    const date = '2026-03-08';
    const deliveredAt = new Date(`${date}T08:00:00`).getTime();
    const complete = () => completeReminderCheckIn(action.id, date, 'tiny', deliveredAt);
    await habitsRepository.write(db, { ...action, frequency: { type: 'weekly', days: [1] } });
    expect(await complete()).toBe(false);
    await habitsRepository.write(db, { ...action, tinyVersion: 'One page' });
    await settingsRepository.write(db, { id: 'restDay', key: 'restDay', value: date });
    expect(await complete()).toBe(false);
    await setActionRestDay(date, false);
    await settingsRepository.write(db, { id: `restDay:${date}`, key: `restDay:${date}`, value: true });
    expect(await complete()).toBe(false);
    await setActionRestDay(date, false);
    await setActionStatus(action.id, 'paused', date);
    expect(await complete()).toBe(false);
    expect(await occurrencesRepository.readAll(db)).toEqual([]);
    await setActionStatus(action.id, 'active', date);
    expect(await complete()).toBe(true);
    expect(await completeReminderCheckIn(action.id, date, 'full', deliveredAt)).toBe(false);
    expect(await occurrencesRepository.readAll(db)).toEqual([expect.objectContaining({
      scheduledFor: date, status: 'completed', completionVersion: 'tiny', completionVersionText: 'One page', dimensionIds: ['knowledge'],
    })]);
    const id = createOccurrenceRecord({ habitId: action.id, scheduledFor: date, status: 'expected' }).id;
    await reopenHabitCheckIn(id);
    expect(await complete()).toBe(false);
    expect(await occurrencesRepository.read(db, id)).toMatchObject({ status: 'expected' });
  });
});

it.runIf(process.env.ACTIONS_PACK_BENCHMARK === '1')('records synthetic host timings for small and year-long fixtures', async () => {
  for (const size of [{ goals: 5, actions: 20 }, { goals: 100, actions: 1000 }]) {
    const { db, sqlite } = await openCurrentDatabase();
    const date = '2026-12-23';
    const seedStarted = performance.now();
    await db.withExclusiveTransactionAsync(async transaction => {
      for (let index = 1; index <= size.goals; index++) {
        await goalsRepository.write(transaction, { id: `synthetic-goal-${index}`, title: 'Fixture goal', domain: '', status: 'active' });
      }
      for (let index = 1; index <= size.actions; index++) {
        await habitsRepository.write(transaction, { ...action, id: `synthetic-action-${index}`, createdLocalDate: '2025-12-24' });
      }
      await transaction.runAsync(`WITH RECURSIVE days(day, step) AS (
        SELECT ?, 1 UNION ALL SELECT date(day, '-1 day'), step + 1 FROM days WHERE step < 365
      ) INSERT INTO habitOccurrences (id, habitId, scheduledFor, status, data)
      SELECT 'occ_' || id || '_' || day, id, day, 'expected',
        json_object('id', 'occ_' || id || '_' || day, 'habitId', id, 'scheduledFor', day, 'status', 'expected')
      FROM habits CROSS JOIN days`, date);
    });
    const seedMs = Math.round(performance.now() - seedStarted);
    const checkIn = [];
    const review = [];
    for (let index = 1; index <= 10; index++) {
      const id = `synthetic-action-${index}`;
      const beforeCheckIn = performance.now();
      const result = await completeHabitCheckIn({ ...action, id }, `occ_${id}_${date}`, 'full');
      checkIn.push(performance.now() - beforeCheckIn);
      expect(result?.after.status).toBe('completed');
      const beforeReview = performance.now();
      const summary = await loadPlanReview(undefined, date);
      review.push(performance.now() - beforeReview);
      expect(summary).toMatchObject({ planned: size.actions * 7, completed: index });
    }
    const percentiles = (samples: number[]) => {
      samples.sort((a, b) => a - b);
      return { p50: Number(((samples[4]! + samples[5]!) / 2).toFixed(2)), p95: Number(samples[9]!.toFixed(2)) };
    };
    expect(sqlite.prepare('SELECT COUNT(*) AS count FROM habitOccurrences').get()?.count).toBe(size.actions * 365);
    console.info(JSON.stringify({ fixture: size, occurrences: size.actions * 365, attempts: 10, failures: 0, seedMs,
      checkInMs: percentiles(checkIn), reviewMs: percentiles(review) }));
  }
}, 60_000);
