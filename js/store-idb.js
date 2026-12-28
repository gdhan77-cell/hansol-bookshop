// 원본 HTML 캐시 전용 IndexedDB. 사용자가 [캐시 저장]을 눌렀을 때만 기록된다.
const DB = "hansol-bookshop";
const STORE = "originals";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run(mode, action) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

/** record: { id, html, name, size, sha } */
export const saveOriginal = (record) => run("readwrite", (s) => s.put(record));
export const loadOriginals = () => run("readonly", (s) => s.getAll());
export const deleteOriginal = (id) => run("readwrite", (s) => s.delete(id));
