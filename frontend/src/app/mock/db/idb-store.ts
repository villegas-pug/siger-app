// Almacén clave-valor sobre IndexedDB nativo (sin dependencias). Guarda colecciones JSON y blobs de anexos.

const DB_NAME = 'siger-mock';
const DB_VERSION = 1;
const STORES = ['collections', 'blobs'] as const;
type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase | null> | null = null;

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null);
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) return resolve(undefined);
        try {
          const t = db.transaction(store, mode);
          const r = fn(t.objectStore(store));
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => resolve(undefined);
        } catch {
          resolve(undefined);
        }
      }),
  );
}

export const idbStore = {
  get<T>(store: StoreName, key: string): Promise<T | undefined> {
    return tx<T>(store, 'readonly', (s) => s.get(key) as IDBRequest<T>);
  },
  set(store: StoreName, key: string, value: unknown): Promise<unknown> {
    return tx(store, 'readwrite', (s) => s.put(value, key));
  },
  del(store: StoreName, key: string): Promise<unknown> {
    return tx(store, 'readwrite', (s) => s.delete(key));
  },
  clear(store: StoreName): Promise<unknown> {
    return tx(store, 'readwrite', (s) => s.clear());
  },
  keys(store: StoreName): Promise<IDBValidKey[] | undefined> {
    return tx(store, 'readonly', (s) => s.getAllKeys());
  },
};
