const DB = 'frame-photography-studio';
function open() {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('drafts');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(new Error('草稿資料庫正被其他分頁使用，請關閉舊的工作室分頁後重試。'));
  });
}
export async function readDraft() {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction('drafts').objectStore('drafts').get('current');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}
// Read and compare within the same write transaction. Older v1 records use their timestamp.
export function stamp(draft) {
  return draft?.stamp ?? draft?.savedAt ?? null;
}
export async function writeDraft(value, expected) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('drafts', 'readwrite');
      const store = tx.objectStore('drafts'),
        current = store.get('current');
      let conflict = false;
      current.onsuccess = () => {
        if (stamp(current.result) !== expected) {
          conflict = true;
          tx.abort();
          return;
        }
        store.put(value, 'current');
      };
      tx.oncomplete = () => resolve(value.stamp);
      tx.onabort = () =>
        reject(
          conflict
            ? new Error('另一分頁已儲存較新版本。請先匯出這一頁的備份，再重新整理。')
            : tx.error || new Error('儲存中斷'),
        );
    });
  } finally {
    db.close();
  }
}
