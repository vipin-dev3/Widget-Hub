import { openDB } from 'idb';

const DB_NAME = 'pocketvault-db';
const STORE_PREFIX = 'widget_';
const META_STORE = 'vault_meta';
const STORAGE_EVENT = 'pocketvault:storage-updated';

let dbPromise = null;
let writeQueue = Promise.resolve();

function getStoreName(widgetId) {
  return `${STORE_PREFIX}${widgetId}`;
}

function emitStorageUpdated(widgetId = null) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(STORAGE_EVENT, { detail: { widgetId, timestamp: Date.now() } })
    );
  }
}

export function subscribeToStorage(callback) {
  if (typeof window === 'undefined') return () => {};
  const handler = (event) => callback(event.detail);
  window.addEventListener(STORAGE_EVENT, handler);
  return () => window.removeEventListener(STORAGE_EVENT, handler);
}

/**
 * Opens the IndexedDB database and dynamically provisions isolated object stores
 * for any requested widget IDs so new widgets require zero schema boilerplate.
 */
async function ensureDatabase(requiredWidgetIds = []) {
  const requiredStores = [
    META_STORE,
    ...requiredWidgetIds.filter(Boolean).map(getStoreName),
  ];

  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'id' });
        }
        for (const storeName of requiredStores) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'id' });
          }
        }
      },
    });
  }

  let db = await dbPromise;
  const missingStores = requiredStores.filter(
    (storeName) => !db.objectStoreNames.contains(storeName)
  );

  if (missingStores.length > 0) {
    const nextVersion = db.version + 1;
    db.close();
    dbPromise = openDB(DB_NAME, nextVersion, {
      upgrade(upgradeDb) {
        if (!upgradeDb.objectStoreNames.contains(META_STORE)) {
          upgradeDb.createObjectStore(META_STORE, { keyPath: 'id' });
        }
        for (const storeName of missingStores) {
          if (!upgradeDb.objectStoreNames.contains(storeName)) {
            upgradeDb.createObjectStore(storeName, { keyPath: 'id' });
          }
        }
      },
    });
    db = await dbPromise;
  }

  return db;
}

function enqueue(task) {
  const run = writeQueue.then(task, task);
  writeQueue = run.catch(() => {});
  return run;
}

/**
 * Reads persisted state for a specific widget from its isolated IndexedDB store.
 */
export async function getWidgetState(widgetId, defaultValue = null) {
  return enqueue(async () => {
    const db = await ensureDatabase([widgetId]);
    const storeName = getStoreName(widgetId);
    const record = await db.get(storeName, 'state');
    if (!record) return defaultValue;
    return record.data ?? defaultValue;
  });
}

/**
 * Persists state for a specific widget into its isolated IndexedDB store.
 */
export async function setWidgetState(widgetId, data) {
  return enqueue(async () => {
    const db = await ensureDatabase([widgetId]);
    const storeName = getStoreName(widgetId);
    const payload = {
      id: 'state',
      data,
      updatedAt: Date.now(),
    };
    await db.put(storeName, payload);
    emitStorageUpdated(widgetId);
    return payload;
  });
}

/**
 * Clears all stored data for a single widget.
 */
export async function clearWidgetState(widgetId) {
  return enqueue(async () => {
    const db = await ensureDatabase([widgetId]);
    const storeName = getStoreName(widgetId);
    await db.clear(storeName);
    emitStorageUpdated(widgetId);
  });
}

/**
 * Persists a live summary status pushed by a widget via onUpdateSummary.
 */
export async function setWidgetSummary(widgetId, summary) {
  return enqueue(async () => {
    const db = await ensureDatabase();
    const record = (await db.get(META_STORE, 'summaries')) || {
      id: 'summaries',
      map: {},
    };
    const nextMap = {
      ...(record.map || {}),
      [widgetId]: summary,
    };
    await db.put(META_STORE, {
      id: 'summaries',
      map: nextMap,
      updatedAt: Date.now(),
    });
    emitStorageUpdated(widgetId);
    return nextMap;
  });
}

/**
 * Reads all pushed widget summary status lines from IndexedDB.
 */
export async function getAllWidgetSummaries() {
  return enqueue(async () => {
    const db = await ensureDatabase();
    const record = await db.get(META_STORE, 'summaries');
    return record?.map || {};
  });
}

/**
 * Exports all widget stores into a portable JSON object for backup & device migration.
 */
export async function exportAllData() {
  return enqueue(async () => {
    const db = await ensureDatabase();
    const widgets = {};
    const storeNames = Array.from(db.objectStoreNames).filter((name) =>
      name.startsWith(STORE_PREFIX)
    );

    for (const storeName of storeNames) {
      const widgetId = storeName.slice(STORE_PREFIX.length);
      const record = await db.get(storeName, 'state');
      if (record && record.data !== undefined) {
        widgets[widgetId] = record.data;
      }
    }

    return {
      app: 'PocketVault',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      widgets,
    };
  });
}

/**
 * Imports a previously exported JSON backup into isolated per-widget stores.
 */
export async function importAllData(backupPayload, { replaceExisting = true } = {}) {
  if (
    !backupPayload ||
    typeof backupPayload !== 'object' ||
    backupPayload.app !== 'PocketVault' ||
    !backupPayload.widgets ||
    typeof backupPayload.widgets !== 'object'
  ) {
    throw new Error('Invalid PocketVault backup file format.');
  }

  const widgetEntries = Object.entries(backupPayload.widgets);
  const widgetIds = widgetEntries.map(([id]) => id);

  return enqueue(async () => {
    const db = await ensureDatabase(widgetIds);

    if (replaceExisting) {
      const existingStores = Array.from(db.objectStoreNames).filter((name) =>
        name.startsWith(STORE_PREFIX)
      );
      for (const storeName of existingStores) {
        await db.clear(storeName);
      }
    }

    for (const [widgetId, data] of widgetEntries) {
      const storeName = getStoreName(widgetId);
      await db.put(storeName, {
        id: 'state',
        data,
        updatedAt: Date.now(),
      });
    }

    await db.put(META_STORE, {
      id: 'lastImport',
      importedAt: Date.now(),
      widgetCount: widgetEntries.length,
    });

    emitStorageUpdated(null);
    return { importedWidgets: widgetIds };
  });
}

/**
 * Returns approximate storage usage across all widget stores for editorial telemetry.
 */
export async function getStorageStats() {
  const snapshot = await exportAllData();
  const serialized = JSON.stringify(snapshot);
  const bytes = new Blob([serialized]).size;

  let quota = null;
  let usage = null;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      quota = estimate.quota ?? null;
      usage = estimate.usage ?? null;
    } catch {
      // Ignore storage estimate restrictions
    }
  }

  return {
    widgetCount: Object.keys(snapshot.widgets).length,
    payloadBytes: bytes,
    quota,
    usage,
  };
}
