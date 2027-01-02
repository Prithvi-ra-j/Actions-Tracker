import { useSyncExternalStore } from 'react';
import { getDatabaseContext, subscribeToDatabaseChanges } from '../db/sqlite';

export function useDatabaseContext() {
  return useSyncExternalStore(subscribeToDatabaseChanges, getDatabaseContext);
}
