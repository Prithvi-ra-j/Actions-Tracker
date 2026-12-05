// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { closeDB, exportDatabase, getDB, importDatabase, initDB } from '../../src/database/db.js';
import { getAllFacts } from '../../src/database/factsRepository.js';
import { getAllLogs } from '../../src/database/logsRepository.js';

const DATABASE_NAME = 'actions-tracker';

function deleteDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DATABASE_NAME);
    request.onsuccess = resolve;
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Database deletion was blocked.'));
  });
}

async function createVersionElevenDatabase() {
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 11);
    request.onupgradeneeded = () => {
      const database = request.result;
      const logs = database.createObjectStore('logs', { keyPath: 'id' });
      logs.createIndex('date', 'date', { unique: false });
      logs.createIndex('axis', 'axis', { unique: false });
      const facts = database.createObjectStore('facts', { keyPath: 'id' });
      facts.createIndex('objectId', 'objectId', { unique: false });
      facts.createIndex('type', 'type', { unique: false });
      facts.createIndex('localDate', 'localDate', { unique: false });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction(['logs', 'facts'], 'readwrite');
      transaction.objectStore('logs').put({ id: 'legacy-log', axis: 'body', date: '2025-01-01', type: 'manual_evidence' });
      transaction.objectStore('facts').put({ id: 'legacy-fact', type: 'habit_completion', localDate: '2025-01-01' });
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

async function createVersionTwelveDatabase() {
  await new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 12);
    request.onupgradeneeded = () => {
      const database = request.result;
      database.createObjectStore('facts', { keyPath: 'id' });
      database.createObjectStore('gymSessions', { keyPath: 'id' });
      database.createObjectStore('syncState', { keyPath: 'connectorId' });
      database.createObjectStore('nutriLiftProjections', { keyPath: 'id' });
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction(
        ['facts', 'gymSessions', 'syncState', 'nutriLiftProjections'],
        'readwrite',
      );
      const facts = transaction.objectStore('facts');
      facts.put({ id: 'health-fact', source: { type: 'integration', integrationId: 'health_connect' }, occurredAt: '2025-01-01T00:00:00.000Z' });
      facts.put({ id: 'jarvis-fact', source: { type: 'integration', integrationId: 'jarvis_conversational' }, occurredAt: '2025-01-02T00:00:00.000Z' });
      facts.put({ id: 'nutrition-fact', source: { type: 'integration', integrationId: 'nutrilift' }, occurredAt: '2025-01-03T00:00:00.000Z' });
      facts.put({ id: 'manual-fact', source: { type: 'manual' }, occurredAt: '2025-01-04T00:00:00.000Z' });
      transaction.objectStore('syncState').put({ connectorId: 'health_connect', cursor: 'old-cursor' });
      transaction.objectStore('nutriLiftProjections').put({ id: 'projection-1', value: { calories: 500 } });
      transaction.oncomplete = () => {
        database.close();
        resolve();
      };
      transaction.onerror = () => reject(transaction.error);
    };
  });
}

describe('IndexedDB schema upgrade', () => {
  afterEach(async () => {
    closeDB();
    await deleteDatabase();
  });

  it('preserves existing records and adds current stores/indexes when opening v11 data', async () => {
    closeDB();
    await deleteDatabase();
    await createVersionElevenDatabase();

    await initDB();

    expect(getDB().version).toBe(14);
    expect(await getAllLogs()).toEqual([
      { id: 'legacy-log', axis: 'body', date: '2025-01-01', type: 'manual_evidence' },
    ]);
    expect(await getAllFacts()).toEqual([
      { id: 'legacy-fact', type: 'habit_completion', localDate: '2025-01-01' },
    ]);
    expect(getDB().objectStoreNames.contains('proposalExecutions')).toBe(true);
    expect(getDB().transaction('facts', 'readonly').objectStore('facts').indexNames.contains('type_localDate')).toBe(true);
    expect(getDB().objectStoreNames.contains('foodEntries')).toBe(true);
    expect(getDB().objectStoreNames.contains('workoutPlans')).toBe(true);
    expect(getDB().transaction('foodEntries', 'readonly').objectStore('foodEntries').indexNames.contains('date')).toBe(true);
    expect(getDB().transaction('gymSessions', 'readonly').objectStore('gymSessions').indexNames.contains('date')).toBe(true);
  });

  it('removes connector stores and imported integration facts when upgrading v12 data', async () => {
    closeDB();
    await deleteDatabase();
    await createVersionTwelveDatabase();

    await initDB();

    expect(getDB().version).toBe(14);
    expect(getDB().objectStoreNames.contains('syncState')).toBe(false);
    expect(getDB().objectStoreNames.contains('nutriLiftProjections')).toBe(false);
    expect(await getAllFacts()).toEqual([
      { id: 'jarvis-fact', source: { type: 'integration', integrationId: 'jarvis_conversational' }, occurredAt: '2025-01-02T00:00:00.000Z' },
      { id: 'manual-fact', source: { type: 'manual' }, occurredAt: '2025-01-04T00:00:00.000Z' },
    ]);

    const backup = JSON.parse(await exportDatabase());
    expect(backup).not.toHaveProperty('syncState');
    expect(backup).not.toHaveProperty('nutriLiftProjections');
    expect(backup).toHaveProperty('foodEntries');
    expect(backup).toHaveProperty('workoutPlans');

    const importResult = await importDatabase(JSON.stringify({
      facts: [
        { id: 'restored-health-fact', source: { type: 'integration', integrationId: 'health_connect' }, occurredAt: '2025-01-01T00:00:00.000Z' },
        { id: 'restored-jarvis-fact', source: { type: 'integration', integrationId: 'jarvis_conversational' }, occurredAt: '2025-01-02T00:00:00.000Z' },
        { id: 'restored-manual-fact', source: { type: 'manual' }, occurredAt: '2025-01-03T00:00:00.000Z' },
      ],
      syncState: [{ connectorId: 'health_connect' }],
      nutriLiftProjections: [{ id: 'projection-2' }],
    }));
    expect(importResult.counts.facts).toBe(2);
    expect(await getAllFacts()).toEqual([
      { id: 'restored-jarvis-fact', source: { type: 'integration', integrationId: 'jarvis_conversational' }, occurredAt: '2025-01-02T00:00:00.000Z' },
      { id: 'restored-manual-fact', source: { type: 'manual' }, occurredAt: '2025-01-03T00:00:00.000Z' },
    ]);
  });
});
