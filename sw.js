// Kasvata SHELL-versiota aina, kun sovelluksen tiedostoja muutetaan:
// muuten puhelimet jäävät käyttämään vanhaa versiota.
const SHELL = 'kuitit-v9';
const OCR = 'kuitit-ocr-v1'; // iso (~8 Mt), oma versionsa ettei sitä ladata turhaan
const THEMES = 'kuitit-teemat-v1'; // isot taustakuvat (~3 Mt)

const SHELL_FILES = [
  './', 'index.html', 'style.css', 'app.js', 'db.js', 'ocr.js', 'parse.js',
  'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'themes/metsa-pieni.webp', 'themes/auringonlasku-pieni.webp', 'themes/tahtitaivas-pieni.webp',
  'themes/vuoret-pieni.webp', 'themes/revontulet-pieni.webp', 'themes/meri-pieni.webp',
  'themes/talvi-pieni.webp', 'themes/kukkaniitty-pieni.webp',
  'themes/jarvi-pieni.webp', 'themes/sumu-pieni.webp', 'themes/sade-pieni.webp',
  'themes/syksy-pieni.webp', 'themes/nummi-pieni.webp', 'themes/majakka-pieni.webp',
  'themes/kirsikka-pieni.webp', 'themes/lintu-pieni.webp', 'themes/kissa-pieni.webp',
  'themes/meduusat-pieni.webp', 'themes/kaupunki-pieni.webp', 'themes/avaruus-pieni.webp',
];
const OCR_FILES = [
  'ocr/tesseract.min.js', 'ocr/worker.min.js',
  'ocr/tesseract-core-simd-lstm.wasm.js', 'ocr/fin.traineddata.gz',
];
const THEME_FILES = [
  'themes/metsa.webp', 'themes/auringonlasku.webp', 'themes/tahtitaivas.webp', 'themes/vuoret.webp',
  'themes/revontulet.webp', 'themes/meri.webp', 'themes/talvi.webp', 'themes/kukkaniitty.webp',
  'themes/jarvi.webp', 'themes/sumu.webp', 'themes/sade.webp', 'themes/syksy.webp',
  'themes/nummi.webp', 'themes/majakka.webp', 'themes/kirsikka.webp', 'themes/lintu.webp',
  'themes/kissa.webp', 'themes/meduusat.webp', 'themes/kaupunki.webp', 'themes/avaruus.webp',
];

async function addMissing(name, files) {
  const cache = await caches.open(name);
  for (const f of files) if (!(await cache.match(f))) await cache.add(f);
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    try {
      await cache.addAll(SHELL_FILES.map((f) => new Request(f, { cache: 'reload' })));
    } catch (err) {
      await caches.delete(SHELL); // vanha versio jää käyttöön, yritetään myöhemmin uudelleen
      throw err;
    }
    // Tekstintunnistuksen puuttuminen ei saa estää asennusta; se haetaan tarvittaessa.
    await addMissing(OCR, OCR_FILES).catch(() => {});
    await addMissing(THEMES, THEME_FILES).catch(() => {});
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    for (const k of keys) {
      if (k.startsWith('kuitit-') && ![SHELL, OCR, THEMES].includes(k)) await caches.delete(k);
    }
    await self.clients.claim();
    // Versiot 1–4 eivät osaa itse latautua uudelleen päivityksen jälkeen.
    if (keys.some((k) => /^kuitit-v[1-4]$/.test(k))) {
      // Ei odoteta: sivun lataus odottaisi vuorostaan tämän käsittelijän valmistumista.
      for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url).catch(() => {});
    }
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const hit = await caches.match(e.request, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(e.request);
    const store = url.pathname.includes('/ocr/') ? OCR : url.pathname.includes('/themes/') ? THEMES : null;
    if (res.ok && store) {
      const copy = res.clone();
      e.waitUntil(caches.open(store).then((c) => c.put(e.request, copy)).catch(() => {}));
    }
    return res;
  })());
});
