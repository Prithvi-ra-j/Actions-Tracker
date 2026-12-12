import { LAUNCH_STORES } from './schema';

export type SnapshotRow = { key: string; data: string };
export type DatabaseSnapshot = {
  schemaVersion: 1;
  createdAt: string;
  stores: Partial<Record<(typeof LAUNCH_STORES)[number], SnapshotRow[]>>;
};

const knownStores = new Set<string>(LAUNCH_STORES);

export function isDatabaseSnapshot(value: unknown): value is DatabaseSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<DatabaseSnapshot>;
  if (snapshot.schemaVersion !== 1 || typeof snapshot.createdAt !== 'string' || !snapshot.stores || typeof snapshot.stores !== 'object') return false;
  return Object.entries(snapshot.stores).every(([store, rows]) =>
    knownStores.has(store) &&
    Array.isArray(rows) &&
    rows.every(row => {
      if (!row || typeof row.key !== 'string' || typeof row.data !== 'string') return false;
      try {
        const record: unknown = JSON.parse(row.data);
        return !!record && typeof record === 'object';
      } catch {
        return false;
      }
    }),
  );
}

export function keyColumnForStore(store: string): 'id' | 'key' {
  return store === 'settings' || store === 'appMeta' || store === 'axis_config' ? 'key' : 'id';
}
