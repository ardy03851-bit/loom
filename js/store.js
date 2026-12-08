/* Persistence. IndexedDB where available, localStorage as a fallback.
   Models live on the device only — nothing is uploaded anywhere. */

const DB_NAME = 'loom';
const DB_VERSION = 1;
const MODELS = 'models';
const META = 'meta';

let dbPromise = null;
let useFallback = false;

function open() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    let req;
    try {
      req = indexedDB.open(DB_NAME, DB_VERSION);
    } catch (e) {
      useFallback = true;
      resolve(null);
      return;
    }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MODELS)) db.createObjectStore(MODELS, { keyPath: 'id' });
      if (!db.objectStoreNames.contains(META)) db.createObjectStore(META);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      useFallback = true;
      resolve(null);
    };
  });
  return dbPromise;
}

function tx(store, mode, fn) {
  return open().then((db) => {
    if (!db) return null;
    return new Promise((resolve, reject) => {
      const t = db.transaction(store, mode);
      const os = t.objectStore(store);
      let result;
      try {
        result = fn(os);
      } catch (e) {
        reject(e);
        return;
      }
      t.oncomplete = () => resolve(result && result.__req ? result.__req.result : result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  });
}

function lsGet(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch (e) {
    return fallback;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    return false;
  }
}

export async function loadModels() {
  const db = await open();
  if (!db) return lsGet('loom.models', []);
  const list = await tx(MODELS, 'readonly', (os) => {
    const r = os.getAll();
    return { __req: r };
  });
  return (list || []).sort((a, b) => (a.created || 0) - (b.created || 0));
}

export async function saveModel(rec) {
  const db = await open();
  if (!db) {
    const list = lsGet('loom.models', []).filter((m) => m.id !== rec.id);
    list.push(rec);
    if (!lsSet('loom.models', list)) throw new Error('Storage full. Try a smaller model or fewer examples.');
    return rec;
  }
  try {
    await tx(MODELS, 'readwrite', (os) => {
      os.put(rec);
      return null;
    });
    return rec;
  } catch (e) {
    throw new Error('Could not save: device storage may be full.');
  }
}

export async function removeModel(id) {
  const db = await open();
  if (!db) {
    lsSet('loom.models', lsGet('loom.models', []).filter((m) => m.id !== id));
    return;
  }
  await tx(MODELS, 'readwrite', (os) => {
    os.delete(id);
    return null;
  });
}

export async function loadSettings() {
  const db = await open();
  if (!db) return lsGet('loom.settings', null);
  const v = await tx(META, 'readonly', (os) => ({ __req: os.get('settings') }));
  return v || null;
}

export async function saveSettings(s) {
  const db = await open();
  if (!db) {
    lsSet('loom.settings', s);
    return;
  }
  await tx(META, 'readwrite', (os) => {
    os.put(s, 'settings');
    return null;
  });
}

export function newId() {
  return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}
