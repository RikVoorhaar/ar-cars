/**
 * Unfinished drawings, kept in the browser's database. A drawing is not worth an error message, so
 * without a database (a private window) they are just not kept.
 */
const NAME = 'drawings';
const STORE = 'drafts';

let database: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      // iOS closes databases of apps that were in the background for a while.
      request.result.onclose = () => (database = null);
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((e: unknown) => {
    database = null;
    throw e;
  }));
}

async function run<T>(
  mode: IDBTransactionMode,
  act: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T>((resolve, reject) => {
      const request = act(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.error('Drafts are not available', e);
    database = null;
    return undefined;
  }
}

/** Pixels are kept as they are: writing them as a picture would take too long after each stroke. */
export const saveDraft = (key: string, image: ImageData) =>
  run('readwrite', (store) => store.put(image.data.buffer, key));

export async function loadDraft(key: string): Promise<Uint8ClampedArray | null> {
  const buffer = await run<unknown>('readonly', (store) => store.get(key));
  return buffer instanceof ArrayBuffer ? new Uint8ClampedArray(buffer) : null;
}

export const dropDraft = (key: string) => run('readwrite', (store) => store.delete(key));

export async function draftKeys(): Promise<string[]> {
  return ((await run('readonly', (store) => store.getAllKeys())) ?? []).map(String);
}
