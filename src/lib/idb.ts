import { openDB, type IDBPDatabase } from 'idb';

export type OfflineDraft = {
  key: string;
  churchId: string;
  values: Record<string, unknown>;
  updatedAt: number;
  synced: boolean;
};

const DB_NAME = 'sistem-gereja-offline';
const STORE = 'drafts';
let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB tidak tersedia'));
  }
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveOfflineDraft(draft: OfflineDraft): Promise<void> {
  const db = await getDb();
  await db.put(STORE, draft);
}

export async function getOfflineDraft(key: string): Promise<OfflineDraft | undefined> {
  const db = await getDb();
  return db.get(STORE, key) as Promise<OfflineDraft | undefined>;
}

export async function listOfflineDrafts(): Promise<OfflineDraft[]> {
  const db = await getDb();
  return (await db.getAll(STORE)) as OfflineDraft[];
}

export async function deleteOfflineDraft(key: string): Promise<void> {
  const db = await getDb();
  await db.delete(STORE, key);
}
