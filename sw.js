// Kasvata SHELL-versiota aina, kun sovelluksen tiedostoja muutetaan:
// muuten puhelimet jäävät käyttämään vanhaa versiota.
const SHELL = 'kuitit-v3';
const OCR = 'kuitit-ocr-v1'; // iso (~8 Mt), oma versionsa ettei sitä ladata turhaan

const SHELL_FILES = [
  './', 'index.html', 'style.css', 'app.js', 'db.js', 'ocr.js', 'parse.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];
const OCR_FILES = [
  'ocr/tesseract.min.js', 'ocr/worker.min.js',
  'ocr/tesseract-core-simd-lstm.wasm.js', 'ocr/fin.traineddata.gz',
];

async function addMissing(name, files) {
  const cache = await caches.open(name);
  for (const f of files) if (!(await cache.match(f))) await cache.add(f);
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    await cache.addAll(SHELL_FILES.map((f) => new Request(f, { cache: 'reload' })));
    // Tekstintunnistuksen puuttuminen ei saa estää asennusta; se haetaan tarvittaessa.
    await addMissing(OCR, OCR_FILES).catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith('kuitit-') && k !== SHELL && k !== OCR) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    if (res.ok && url.pathname.includes('/ocr/')) {
      const copy = res.clone();
      e.waitUntil(caches.open(OCR).then((c) => c.put(e.request, copy)).catch(() => {}));
    }
    return res;
  })());
});
