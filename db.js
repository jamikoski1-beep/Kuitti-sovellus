// Tallennus puhelimen IndexedDB-kantaan. Kuvat ovat omassa taulussaan,
// jotta listan avaaminen ei lataa kaikkia täysikokoisia kuvia muistiin.
let dbPromise;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('kuitit', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('receipts', { keyPath: 'id' });
      req.result.createObjectStore('images');
      req.result.createObjectStore('meta');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => { dbPromise = undefined; reject(req.error); };
  });
  return dbPromise;
}

async function tx(stores, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    const req = fn(t);
    t.oncomplete = () => resolve(req?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

export const allReceipts = () => tx(['receipts'], 'readonly', (t) => t.objectStore('receipts').getAll());
export const putReceipt = (r) => tx(['receipts'], 'readwrite', (t) => t.objectStore('receipts').put(r));
export const getImage = (id) => tx(['images'], 'readonly', (t) => t.objectStore('images').get(id));
export const addReceipt = (r, image) => tx(['receipts', 'images'], 'readwrite', (t) => {
  t.objectStore('receipts').put(r);
  t.objectStore('images').put(image, r.id);
});
export const deleteReceipt = (id) => tx(['receipts', 'images'], 'readwrite', (t) => {
  t.objectStore('receipts').delete(id);
  t.objectStore('images').delete(id);
});
export const getMeta = (key) => tx(['meta'], 'readonly', (t) => t.objectStore('meta').get(key));
export const setMeta = (key, value) => tx(['meta'], 'readwrite', (t) => t.objectStore('meta').put(value, key));
