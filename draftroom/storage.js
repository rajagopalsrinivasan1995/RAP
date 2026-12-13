let database;

function connect() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open('draftroom-workspace', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('workspace');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return database;
}

export async function readValue(key) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const request = db.transaction('workspace', 'readonly').objectStore('workspace').get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function saveValues(values) {
  const db = await connect();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('workspace', 'readwrite');
    const store = transaction.objectStore('workspace');
    transaction.oncomplete = resolve;
    transaction.onabort = () => reject(transaction.error);
    try {
      for (const [key, value] of Object.entries(values)) store.put(value, key);
    } catch (error) {
      reject(error);
      transaction.abort();
    }
  });
}
