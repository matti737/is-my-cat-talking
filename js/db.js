// IndexedDB storage for clips. Everything stays on the phone.
// Clip: { id, createdAt (ms), sampleRate, durationMs, audio (Blob, WAV),
//         need (string|null), greeting (bool), next (string|null), labeledAt (ms|null) }
const DB_NAME = 'is-my-cat-talking';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('clips')) {
          const s = db.createObjectStore('clips', { keyPath: 'id' });
          s.createIndex('createdAt', 'createdAt');
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('clips', mode);
    const result = fn(tx.objectStore('clips'));
    tx.oncomplete = () => resolve(result && 'result' in result ? result.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
  });
}

export function newClipId() {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

export const putClip = (clip) => run('readwrite', (s) => s.put(clip));
export const getClip = (id) => run('readonly', (s) => s.get(id));
export const deleteClip = (id) => run('readwrite', (s) => s.delete(id));
export const hasClip = async (id) => (await run('readonly', (s) => s.count(id))) > 0;

/** All clips, newest first. */
export async function allClips() {
  const list = await run('readonly', (s) => s.getAll());
  return list.sort((a, b) => b.createdAt - a.createdAt);
}
