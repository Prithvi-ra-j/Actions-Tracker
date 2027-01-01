import { describe, expect, it } from 'vitest';
import { derivedColumnsForRow, isDatabaseSnapshot, keyColumnForStore, MAX_BACKUP_LENGTH, parseBackupPayload, summarizeBackupPayload } from './snapshotFormat';
import { LAUNCH_STORES, LEGACY_STORES } from './schema';

const legacyStores = Object.fromEntries(LEGACY_STORES.map(store => [store, []]));
const walk = { key: 'walk', data: '{"id":"walk","name":"Walk","status":"active"}' };

describe('database snapshot format', () => {
  it('accepts a versioned snapshot with known stores', () => {
    expect(isDatabaseSnapshot({
      schemaVersion: 1,
      createdAt: '2026-12-12T10:00:00.000Z',
      stores: { ...legacyStores, habits: [walk] },
    })).toBe(true);
  });

  it('still accepts legacy snapshots containing removed audits rows', () => {
    expect(isDatabaseSnapshot({
      schemaVersion: 1,
      createdAt: '2026-12-12T10:00:00.000Z',
      stores: {
        ...legacyStores,
        habits: [walk],
        audits: [{ key: 'a1', data: '{"id":"a1"}' }],
      },
    })).toBe(true);
  });

  it('rejects unknown stores and malformed rows', () => {
    expect(isDatabaseSnapshot({ schemaVersion: 1, createdAt: 'now', stores: { unknown: [] } })).toBe(false);
    expect(isDatabaseSnapshot({ schemaVersion: 1, createdAt: 'now', stores: { habits: [{ key: 4, data: '{}' }] } })).toBe(false);
    expect(isDatabaseSnapshot({ schemaVersion: 1, createdAt: 'now', stores: { habits: [{ key: 'x', data: '{' }] } })).toBe(false);
  });

  it('uses the correct primary key for every store type', () => {
    expect(keyColumnForStore('settings')).toBe('key');
    expect(keyColumnForStore('habits')).toBe('id');
  });

  it('parses and summarizes Settings export JSON identically for round-trip import', () => {
    const { axis_config, habitOccurrences, ...otherStores } = legacyStores;
    expect(axis_config).toEqual([]);
    expect(habitOccurrences).toEqual([]);
    const exported = JSON.stringify({
      ...otherStores,
      exportedAt: '2026-12-23T00:00:00.000Z',
      schemaVersion: 1,
      habits: [{ id: 'h1', name: 'Morning walk', domain: 'body', status: 'active' }],
      occurrences: [{ id: 'occ_1', habitId: 'h1', scheduledFor: '2026-12-22', status: 'completed' }],
      axisConfig: [{ key: 'body', enabled: true }],
      settings: [{ key: 'remindersEnabled', value: true }],
      gymSessions: [{ id: 'w1', date: '2026-12-22', axis: 'body' }],
    });
    const parsed = parseBackupPayload(exported);
    expect(isDatabaseSnapshot(parsed)).toBe(true);
    expect(summarizeBackupPayload(parsed)).toEqual({
      createdAt: '2026-12-23T00:00:00.000Z',
      habits: 1,
      checkIns: 1,
      workouts: 1,
      goals: 0,
      logs: 0,
      learnings: 0,
      settings: 1,
      total: 5,
    });
    expect(derivedColumnsForRow('habitOccurrences', { habitId: 'h1', scheduledFor: '2026-12-22', status: 'completed' })).toEqual({
      habitId: 'h1',
      scheduledFor: '2026-12-22',
      status: 'completed',
    });
  });

  it('rejects malformed import JSON clearly', () => {
    expect(() => parseBackupPayload('{bad json')).toThrow('Could not read JSON');
    expect(() => parseBackupPayload('{"hello":"world"}')).toThrow('does not look like an Actions backup');
  });

  it('round-trips v2 planning stores and rejects incomplete v2 backups', () => {
    const stores = {
      ...Object.fromEntries(LAUNCH_STORES.map(store => [store, []])),
      dimensions: [{ key: 'd1', data: '{"id":"d1","label":"Outdoors"}' }],
    };
    const snapshot = { schemaVersion: 2, createdAt: '2026-12-23T00:00:00.000Z', stores };
    expect(parseBackupPayload(JSON.stringify(snapshot))).toEqual(snapshot);
    expect(isDatabaseSnapshot({ ...snapshot, stores: { dimensions: stores.dimensions } })).toBe(false);
  });

  it('rejects mismatched primary keys and multiple rows with the same key', () => {
    const row = { key: 'a', data: '{"id":"a","title":"Walk","status":"active"}' };
    const backup = { schemaVersion: 1, createdAt: '2026-12-23T00:00:00.000Z' };
    expect(isDatabaseSnapshot({ ...backup, stores: { ...legacyStores, goals: [row, row] } })).toBe(false);
    expect(isDatabaseSnapshot({ ...backup, stores: { ...legacyStores, goals: [{ ...row, key: 'b' }] } })).toBe(false);
  });

  it('rejects future, oversized, and malformed relationship backups before import', () => {
    const backup = { schemaVersion: 1, createdAt: '2026-12-23T00:00:00Z', stores: legacyStores };
    expect(() => parseBackupPayload(JSON.stringify({ ...backup, schemaVersion: 99 }))).toThrow('snapshot is incomplete');
    expect(() => parseBackupPayload(' '.repeat(MAX_BACKUP_LENGTH + 1))).toThrow('too large');
    expect(() => parseBackupPayload(JSON.stringify({ ...backup, stores: {
      ...backup.stores, relations: [{ key: 'bad', data: '{"id":"bad","type":"goal_action","sourceId":"goal","targetId":null}' }],
    } }))).toThrow('invalid record');
  });

  it('rejects partial legacy snapshots and invalid nested workout data', () => {
    const backup = { schemaVersion: 1, createdAt: '2026-12-23T00:00:00Z' };
    expect(isDatabaseSnapshot({ ...backup, stores: { habits: [walk] } })).toBe(false);
    const workout = { id: 'w1', title: 'Leg day', date: '2026-12-22', exercises: [null] };
    expect(isDatabaseSnapshot({
      ...backup, stores: { ...legacyStores, gymSessions: [{ key: 'w1', data: JSON.stringify(workout) }] },
    })).toBe(false);
  });

  it('rejects malformed calibration while preserving supported legacy calibration values', () => {
    const key = 'calibration:body';
    const snapshot = (value: unknown) => ({
      schemaVersion: 1, createdAt: '2026-12-23T00:00:00Z',
      stores: { ...legacyStores, settings: [{ key, data: JSON.stringify({ key, value }) }] },
    });
    expect(() => parseBackupPayload(JSON.stringify(snapshot('broken calibration')))).toThrow('invalid record');
    expect(isDatabaseSnapshot(snapshot({ pauses: [null] }))).toBe(false);
    expect(isDatabaseSnapshot(snapshot(JSON.stringify({ since: '2026-12-23', pauses: [] })))).toBe(true);
  });

  it('accepts amount-free quick logs and rejects nonnumeric wellness amounts', () => {
    const backup = { schemaVersion: 1, createdAt: '2026-12-23T00:00:00Z' };
    const log = { id: 'sleep', type: 'sleep', date: '2026-12-22', title: 'Slept' };
    const snapshot = (amount: unknown) => ({
      ...backup, stores: { ...legacyStores, logs: [{ key: log.id, data: JSON.stringify({ ...log, amount }) }] },
    });
    expect(isDatabaseSnapshot(snapshot(null))).toBe(true);
    expect(isDatabaseSnapshot(snapshot('overnight'))).toBe(false);
  });
});
