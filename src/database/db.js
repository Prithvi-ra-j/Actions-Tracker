/**
 * IndexedDB database layer.
 *
 * Works in both environments:
 *   Browser (dev)   → standard IndexedDB
 *   Android (prod)  → Android WebView IndexedDB, stored in the app's
 *                     private data directory — persistent, offline, private.
 *
 * Core object stores:
 *   goals       — goal target checkbox states, keyed by "gi-ti"
 *   milestones  — milestone task checkbox states, keyed by "m-mi-ti"
 *   settings    — arbitrary key/value pairs
 */

import { APP_VERSION, SCHEMA_VERSION } from '../version.js';

const DB_NAME = 'actions-tracker';
const DB_VERSION = 14;

/** @type {IDBDatabase|null} */
let _db = null;

function isRemovedIntegrationFact(fact) {
  const sourceIdentifiers = [
    fact?.source?.type,
    fact?.source?.integrationId,
    fact?.source?.connectorId,
    fact?.integrationId,
    fact?.connectorId,
    fact?.provider,
    fact?.meta?.integrationId,
    fact?.meta?.source,
    fact?.meta?.provider,
  ];

  return sourceIdentifiers.some(identifier => {
    if (typeof identifier !== 'string') return false;
    const normalized = identifier.toLowerCase().replace(/[^a-z0-9]/g, '');
    return normalized.includes('healthconnect') || normalized.includes('nutrilift');
  });
}

// ─── Initialization ────────────────────────────────────────────────────────────

/**
 * Opens (or creates) the IndexedDB database.
 * Safe to call multiple times — returns the existing connection on subsequent calls.
 * @returns {Promise<IDBDatabase>}
 */
export function initDB() {
  if (_db) return Promise.resolve(_db);

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(new Error(`IndexedDB open failed: ${request.error?.message ?? 'unknown'}`));
    };

    request.onsuccess = () => {
      _db = request.result;

      // Log errors that occur after the initial open
      _db.onerror = (ev) => {
        console.error('[DB] Unhandled IDB error:', ev.target?.error);
      };

      resolve(_db);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      if (!db.objectStoreNames.contains('goals')) {
        db.createObjectStore('goals', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('milestones')) {
        db.createObjectStore('milestones', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }

      // Phase 1: New Stores
      if (!db.objectStoreNames.contains('logs')) {
        const logsStore = db.createObjectStore('logs', { keyPath: 'id' });
        logsStore.createIndex('date', 'date', { unique: false });
        logsStore.createIndex('axis', 'axis', { unique: false });
      }
      if (!db.objectStoreNames.contains('axis_config')) {
        db.createObjectStore('axis_config', { keyPath: 'axis' });
      }
      if (!db.objectStoreNames.contains('books')) {
        db.createObjectStore('books', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('gymSessions')) {
        const gymSessionsStore = db.createObjectStore('gymSessions', { keyPath: 'id' });
        gymSessionsStore.createIndex('date', 'date', { unique: false });
      } else {
        const gymSessionsStore = event.target.transaction.objectStore('gymSessions');
        if (!gymSessionsStore.indexNames.contains('date')) {
          gymSessionsStore.createIndex('date', 'date', { unique: false });
        }
      }
      if (!db.objectStoreNames.contains('foodEntries')) {
        const foodEntriesStore = db.createObjectStore('foodEntries', { keyPath: 'id' });
        foodEntriesStore.createIndex('date', 'date', { unique: false });
      }
      if (!db.objectStoreNames.contains('workoutPlans')) {
        db.createObjectStore('workoutPlans', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('questBoard')) {
        db.createObjectStore('questBoard', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('statSnapshots')) {
        const ss = db.createObjectStore('statSnapshots', { keyPath: 'id' });
        ss.createIndex('date', 'date', { unique: false });
      }

      // v1.1: Fact/Event Ledger (§30 Facts, §31 Event Ledger)
      if (!db.objectStoreNames.contains('facts')) {
        const factsStore = db.createObjectStore('facts', { keyPath: 'id' });
        factsStore.createIndex('objectId',  'objectId',  { unique: false });
        factsStore.createIndex('type',      'type',      { unique: false });
        factsStore.createIndex('localDate', 'localDate', { unique: false });
      }

      // v1.1: Life Object Model (§26 Life Object Model)
      if (!db.objectStoreNames.contains('lifeObjects')) {
        const loStore = db.createObjectStore('lifeObjects', { keyPath: 'id' });
        loStore.createIndex('type',   'type',   { unique: false });
        loStore.createIndex('status', 'status', { unique: false });
      }

      // v2.1: Self Model (§3–§6 Self/Current/Desired/Gap Models)
      // Singleton store — one record keyed 'primary' per user.
      if (!db.objectStoreNames.contains('selfModel')) {
        db.createObjectStore('selfModel', { keyPath: 'id' });
      }

      // v2.2: Phase 11 Telemetry (Anomalies & Reviews)
      if (!db.objectStoreNames.contains('telemetry')) {
        const telStore = db.createObjectStore('telemetry', { keyPath: 'id' });
        telStore.createIndex('date', 'date', { unique: false });
        telStore.createIndex('type', 'type', { unique: false });
      }

      // ── DB v8 — Architecture Phase 1 ─────────────────────────────────────────
      // All stores below are new in v8. Each is guarded by !contains so they are
      // safe to add even if a future migration runs onupgradeneeded again.

      // §12 Habit / HabitOccurrence model
      if (!db.objectStoreNames.contains('habits')) {
        const habitsStore = db.createObjectStore('habits', { keyPath: 'id' });
        habitsStore.createIndex('domain', 'domain', { unique: false });
        habitsStore.createIndex('status', 'status', { unique: false });
      }
      if (!db.objectStoreNames.contains('habitOccurrences')) {
        const occStore = db.createObjectStore('habitOccurrences', { keyPath: 'id' });
        occStore.createIndex('habitId',      'habitId',      { unique: false });
        occStore.createIndex('scheduledFor', 'scheduledFor', { unique: false });
        occStore.createIndex('status',       'status',       { unique: false });
      }

      // §14 Learning entity (books are sources; learnings are the assets)
      if (!db.objectStoreNames.contains('learnings')) {
        const learnStore = db.createObjectStore('learnings', { keyPath: 'id' });
        learnStore.createIndex('sourceId',   'sourceId',   { unique: false });
        learnStore.createIndex('sourceType', 'sourceType', { unique: false });
      }

      // §11 Evidence model (derived signals from facts, with supporting fact IDs)
      if (!db.objectStoreNames.contains('evidence')) {
        const evidStore = db.createObjectStore('evidence', { keyPath: 'id' });
        evidStore.createIndex('domain',    'domain',    { unique: false });
        evidStore.createIndex('createdAt', 'createdAt', { unique: false });
      }

      // §58 Relation model (cross-entity links without duplicating objects)
      if (!db.objectStoreNames.contains('relations')) {
        const relStore = db.createObjectStore('relations', { keyPath: 'id' });
        relStore.createIndex('fromId', 'fromId', { unique: false });
        relStore.createIndex('toId',   'toId',   { unique: false });
      }

      // §28 Memory model (working / episodic / semantic)
      if (!db.objectStoreNames.contains('memories')) {
        const memStore = db.createObjectStore('memories', { keyPath: 'id' });
        memStore.createIndex('status', 'status', { unique: false });
        memStore.createIndex('type',   'type',   { unique: false });
      }

      // §32 Monthly audit records
      if (!db.objectStoreNames.contains('audits')) {
        const auditStore = db.createObjectStore('audits', { keyPath: 'id' });
        auditStore.createIndex('periodStart', 'periodStart', { unique: false });
      }

      // Phase 13: Scheduled Analysis (§33)
      if (!db.objectStoreNames.contains('insights')) {
        db.createObjectStore('insights', { keyPath: 'id' });
      }

      // Workstream 1: app metadata + migration tracking
      if (!db.objectStoreNames.contains('appMeta')) {
        db.createObjectStore('appMeta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('migrationRegistry')) {
        db.createObjectStore('migrationRegistry', { keyPath: 'version' });
      }

      // DB v12 — idempotency ledger
      if (!db.objectStoreNames.contains('proposalExecutions')) {
        const proposalStore = db.createObjectStore('proposalExecutions', { keyPath: 'idempotencyKey' });
        proposalStore.createIndex('proposalId', 'proposalId', { unique: false });
      }

      // DB v11 — Jarvis persistent conversations
      if (!db.objectStoreNames.contains('jarvisConversations')) {
        const conversationsStore = db.createObjectStore('jarvisConversations', { keyPath: 'id' });
        conversationsStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }

      // DB v10 — Architecture Phase 2 (New Entities)
      if (!db.objectStoreNames.contains('decisions')) {
        const decStore = db.createObjectStore('decisions', { keyPath: 'id' });
        decStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('experiments')) {
        const expStore = db.createObjectStore('experiments', { keyPath: 'id' });
        expStore.createIndex('domain', 'domain', { unique: false });
        expStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains('creativeWorks')) {
        db.createObjectStore('creativeWorks', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('observations')) {
        db.createObjectStore('observations', { keyPath: 'id' });
      }
      
      // Step 3: Routine Engine Config
      if (!db.objectStoreNames.contains('routineConfig')) {
        db.createObjectStore('routineConfig', { keyPath: 'id' });
      }

      if (event.oldVersion < 13) {
        for (const storeName of ['syncState', 'nutriLiftProjections']) {
          if (db.objectStoreNames.contains(storeName)) db.deleteObjectStore(storeName);
        }

        if (db.objectStoreNames.contains('facts')) {
          const facts = event.target.transaction.objectStore('facts');
          const cursorRequest = facts.openCursor();
          cursorRequest.onsuccess = () => {
            const cursor = cursorRequest.result;
            if (!cursor) return;
            if (isRemovedIntegrationFact(cursor.value)) cursor.delete();
            cursor.continue();
          };
        }
      }

      // §44 Compound indexes on facts for common access patterns.
      // The facts store already exists from an earlier version, so we access it
      // via the upgrade transaction rather than createObjectStore.
      if (db.objectStoreNames.contains('facts')) {
        const factsInTx = event.target.transaction.objectStore('facts');
        // (type, localDate) — used by domain engines fetching facts by type in a date window
        if (!factsInTx.indexNames.contains('type_localDate')) {
          factsInTx.createIndex('type_localDate', ['type', 'localDate'], { unique: false });
        }
        // (objectId, type, localDate) — used when fetching a specific object's fact history
        if (!factsInTx.indexNames.contains('objectId_type_localDate')) {
          factsInTx.createIndex('objectId_type_localDate', ['objectId', 'type', 'localDate'], { unique: false });
        }
      }
    };
  });
}

/**
 * Returns the open database connection.
 * Throws if initDB() has not been called and resolved yet.
 */
export function getDB() {
  if (!_db) {
    throw new Error('Database is not initialised. Await initDB() before calling getDB().');
  }
  return _db;
}

export function closeDB() {
  if (!_db) return;
  _db.close();
  _db = null;
}

// ─── Low-level IDB helpers ─────────────────────────────────────────────────────
// Repository modules use these instead of duplicating transaction boilerplate.

/**
 * Retrieves a single record by key from an object store.
 * Returns null if not found.
 * @param {string} storeName
 * @param {IDBValidKey} key
 * @returns {Promise<any|null>}
 */
export function dbGet(storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result ?? null);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Inserts or updates a record in an object store.
 * @param {string} storeName
 * @param {object} value  Must contain the store's keyPath field.
 * @returns {Promise<IDBValidKey>}
 */
export function dbPut(storeName, value) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).put(value);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Inserts a record without replacing an existing key.
 * @param {string} storeName
 * @param {object} value Must contain the store's keyPath field.
 * @returns {Promise<IDBValidKey>}
 */
export function dbAdd(storeName, value) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeName, 'readwrite');
    const request = tx.objectStore(storeName).add(value);
    let key;
    request.onsuccess = () => { key = request.result; };
    request.onerror = (event) => {
      if (request.error?.name === 'ConstraintError') {
        event.preventDefault();
        event.stopPropagation();
      }
      reject(request.error || new Error('Database insert request failed.'));
    };
    tx.oncomplete = () => resolve(key);
    tx.onerror = () => reject(tx.error || request.error);
    tx.onabort = () => reject(tx.error || request.error || new Error('Database insert transaction aborted.'));
  });
}

/**
 * Deletes a record from an object store by key.
 * @param {string} storeName
 * @param {IDBValidKey} key
 * @returns {Promise<void>}
 */
export function dbDelete(storeName, key) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeName, 'readwrite');
    const req = tx.objectStore(storeName).delete(key);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

/**
 * Executes a sequence of writes across multiple stores in a single atomic transaction.
 * @param {string[]} storeNames
 * @param {(tx: IDBTransaction) => void} sequenceFn
 * @returns {Promise<void>}
 */
export function writeSequence(storeNames, sequenceFn) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeNames, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
    
    try {
      sequenceFn(tx);
    } catch (err) {
      tx.abort();
      reject(err);
    }
  });
}

/**
 * Returns all records in an object store.
 * @param {string} storeName
 * @returns {Promise<any[]>}
 */
export function dbGetAll(storeName) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Returns all records whose key falls within [lowerKey, upperKey] (inclusive).
 * Works for string keys in lexicographic order — perfect for "YYYY-MM-DD" dates.
 * @param {string} storeName
 * @param {IDBValidKey} lowerKey
 * @param {IDBValidKey} upperKey
 * @returns {Promise<any[]>}
 */
export function dbGetRange(storeName, lowerKey, upperKey) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeName, 'readonly');
    const range = IDBKeyRange.bound(lowerKey, upperKey);
    const req = tx.objectStore(storeName).getAll(range);
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Returns all records from an index matching a specific key.
 * @param {string} storeName
 * @param {string} indexName
 * @param {any} key
 * @returns {Promise<any[]>}
 */
export function dbGetAllByIndex(storeName, indexName, key) {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(storeName, 'readonly');
    const index = tx.objectStore(storeName).index(indexName);
    const req = index.getAll(key);
    req.onsuccess = () => resolve(req.result ?? []);
    req.onerror = () => reject(req.error);
  });
}

/**
 * Clears every user-data store in the current database.
 *
 * This operation is intentionally destructive.
 */
export function clearAllDatabaseData() {
  return new Promise((resolve, reject) => {
    const tx = getDB().transaction(ALL_STORES, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Database reset transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('Database reset transaction aborted.'));

    for (const storeName of ALL_STORES) {
      tx.objectStore(storeName).clear();
    }
  });
}

// ─── Data Safety ─────────────────────────────────────────────────────────────

// All stores included in export/import — add new stores here as they are created.
const ALL_STORES = [
  'goals', 'milestones', 'settings',
  'logs', 'axis_config', 'books', 'gymSessions', 'foodEntries', 'workoutPlans',
  'questBoard', 'statSnapshots',
  'facts', 'lifeObjects',             // v1.1
  'selfModel',                        // v2.1
  'telemetry',                        // v2.2 (Phase 11)
  'appMeta',                          // Workstream 1
  'migrationRegistry',                // Workstream 1
  // DB v8 — Architecture Phase 1
  'habits', 'habitOccurrences',       // §12 Habit / HabitOccurrence
  'learnings',                        // §14 Learning entity
  'evidence',                         // §11 Evidence model
  'relations',                        // §58 Cross-entity relations
  'memories',                         // §28 Memory model
  'audits',                           // §32 Monthly audits
  'insights',                         // Phase 13 insights
  // DB v10 — Architecture Phase 2
  'decisions', 'experiments', 'creativeWorks', 'observations',
  'jarvisConversations',
  'proposalExecutions',
  // Step 3 — Routine Engine
  'routineConfig'
];

/**
 * Exports all stores to a JSON string with a _meta envelope.
 * The _meta field carries export timestamp, app version, and schema version
 * so imports can validate compatibility before overwriting data.
 * @returns {Promise<string>} JSON string
 */
export async function exportDatabase() {
  const data = {};
  for (const store of ALL_STORES) {
    data[store] = await dbGetAll(store);
  }
  return JSON.stringify({
    _meta: {
      exportedAt:    new Date().toISOString(),
      appVersion:    APP_VERSION,
      schemaVersion: SCHEMA_VERSION,
      stores:        ALL_STORES,
    },
    ...data,
  });
}

/**
 * Imports all stores from a JSON string produced by exportDatabase().
 *
 * Safety protocol (§4.6/§4.7):
 *   1. Parse — fail loudly if JSON is malformed.
 *   2. Validate _meta — reject if schemaVersion > current SCHEMA_VERSION
 *      (a future build's export cannot be safely loaded into an older schema).
 *   3. Dry-run count — count records per store from the parsed data without
 *      touching the live DB. This is the "pre-flight" check.
 *   4. Destructive write — only if all stores pass validation, open a single
 *      readwrite transaction, clear each store, and bulk-write the records.
 *      If the transaction fails, the error is thrown with full detail.
 *
 * Throws a descriptive Error on any validation failure so the caller
 * (SettingsTab) can show an actionable message instead of a silent failure.
 *
 * @param {string} jsonString
 * @returns {Promise<{ counts: { [store]: number } }>} Record counts written per store
 */
export async function importDatabase(jsonString) {
  // ─── 1. Parse — fail loudly ─────────────────────────────────────────────
  let parsed;
  try {
    parsed = JSON.parse(jsonString);
  } catch (e) {
    throw new Error(`[Import] JSON parse failed: ${e.message}`, { cause: e });
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('[Import] Backup file is not a JSON object. Aborting.');
  }

  // ─── 2. Validate _meta ────────────────────────────────────────────
  const meta = parsed._meta;
  if (meta) {
    const exportedSchema = meta.schemaVersion ?? 1;
    if (exportedSchema > SCHEMA_VERSION) {
      throw new Error(
        `[Import] Schema version mismatch: backup was made with schema v${exportedSchema}, ` +
        `but this build only understands schema v${SCHEMA_VERSION}. ` +
        `Update the app before importing this backup.`
      );
    }
    // Log the source version for debugging, but don't block on it
    console.log(
      `[Import] Importing backup from app v${meta.appVersion ?? 'unknown'} ` +
      `(schema v${exportedSchema}), exported at ${meta.exportedAt ?? 'unknown'}`
    );
  } else {
    // No _meta: this is a pre-v1.5 export. Accept it but warn.
    console.warn('[Import] Backup has no _meta envelope — treating as legacy schema v1. Proceeding.');
  }

  // Strip _meta — it's informational, not a store
  const { _meta: _ignored, ...data } = parsed;
  if (Array.isArray(data.facts)) {
    data.facts = data.facts.filter(fact => !isRemovedIntegrationFact(fact));
  }

  // ─── 3. Dry-run count ────────────────────────────────────────────
  // Only import stores that currently exist in the DB schema.
  // Unknown stores from future versions are silently skipped — logged, not thrown.
  const storesToImport = ALL_STORES.filter(s => s in data);
  const skippedInExport = ALL_STORES.filter(s => !(s in data));
  if (skippedInExport.length > 0) {
    console.warn(`[Import] Stores not found in backup (will be left empty): ${skippedInExport.join(', ')}`);
  }

  // Count records in each store from the parsed data (pure in-memory, no DB touch)
  const dryCounts = {};
  for (const store of storesToImport) {
    const records = data[store];
    if (!Array.isArray(records)) {
      throw new Error(
        `[Import] Store "${store}" in backup is not an array (got ${typeof records}). ` +
        `Backup may be corrupt. Aborting before any data was changed.`
      );
    }
    const objectStore = getDB().transaction(store, 'readonly').objectStore(store);
    const keyPath = objectStore.keyPath;
    records.forEach((record, index) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        throw new Error(`[Import] Store "${store}" record ${index} is not an object. Aborting before any data was changed.`);
      }
      if (typeof keyPath === 'string') {
        const key = record[keyPath];
        if (key === undefined || key === null) {
          throw new Error(`[Import] Store "${store}" record ${index} is missing primary key "${keyPath}". Aborting before any data was changed.`);
        }
        try {
          indexedDB.cmp(key, key);
        } catch {
          throw new Error(`[Import] Store "${store}" record ${index} has an invalid primary key "${keyPath}". Aborting before any data was changed.`);
        }
      }
    });
    dryCounts[store] = records.length;
  }

  console.log('[Import] Dry-run counts:', dryCounts);

  // ─── 4. Destructive write ─────────────────────────────────────────
  // All validations passed. Now open the transaction and write.
  await new Promise((resolve, reject) => {
    const tx = getDB().transaction(storesToImport, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror   = () => reject(new Error(`[Import] Transaction failed: ${tx.error?.message ?? 'unknown error'}`));
    tx.onabort   = () => reject(new Error(`[Import] Transaction aborted: ${tx.error?.message ?? 'unknown reason'}`));

    storesToImport.forEach(store => {
      const os = tx.objectStore(store);
      os.clear(); // Exact mirror — wipe then repopulate
      data[store].forEach(item => os.put(item));
    });
  });

  return { counts: dryCounts };
}
