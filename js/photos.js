// IndexedDB for what is too big for localStorage: contact photos, and the
// safety copies taken before an import or an erase.

const DB_NAME = 'racine-files';
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('photos');
        request.result.createObjectStore('snapshots');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

async function run(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const result = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(result?.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function put(id, dataUrl) {
  return run('photos', 'readwrite', (s) => s.put(dataUrl, id));
}

export function remove(id) {
  return run('photos', 'readwrite', (s) => s.delete(id));
}

/** id → data-URL for the ids that have a stored photo. */
export async function getMany(ids) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const out = new Map();
    const tx = db.transaction('photos', 'readonly');
    const store = tx.objectStore('photos');
    for (const id of ids) {
      const request = store.get(id);
      request.onsuccess = () => {
        if (typeof request.result === 'string') out.set(id, request.result);
      };
    }
    tx.oncomplete = () => resolve(out);
    tx.onerror = () => reject(tx.error);
  });
}

export function saveSnapshot(name, backup) {
  return run('snapshots', 'readwrite', (s) => s.put({ saved_at: new Date().toISOString(), backup }, name));
}

export async function getSnapshot(name) {
  const row = await run('snapshots', 'readonly', (s) => s.get(name));
  return row?.backup ?? null;
}
