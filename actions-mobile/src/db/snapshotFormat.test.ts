import { describe, expect, it } from 'vitest';
import { isDatabaseSnapshot, keyColumnForStore } from './snapshotFormat';

describe('database snapshot format', () => {
  it('accepts a versioned snapshot with known stores', () => {
    expect(isDatabaseSnapshot({
      schemaVersion: 1,
      createdAt: '2026-12-12T10:00:00.000Z',
      stores: { habits: [{ key: 'walk', data: '{"id":"walk"}' }] },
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
});
