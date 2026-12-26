// Varmistaa, että käyttäjän tiedot säilyvät päivityksessä: jokainen julkaistu versio
// täytetään tiedoilla, päivitetään työkansion versioon ja verrataan tallennettu sisältö.
// Aja aina ennen julkaisua: npm run test:paivitys  (vaatii Playwrightin ja git-historian)
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const root = new URL('..', import.meta.url).pathname;
const git = (...a) => execFileSync('git', ['-C', root, ...a], { maxBuffer: 1e9 });
const versionOf = (sw) => Number(/kuitit-v(\d+)/.exec(sw)[1]);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/json', '.webp': 'image/webp', '.png': 'image/png' };

// Viimeinen commit jokaisesta julkaistusta versiosta
const commits = new Map();
for (const c of git('log', '--reverse', '--format=%h', '--', 'sw.js').toString().trim().split('\n')) {
  commits.set(versionOf(git('show', `${c}:sw.js`).toString()), c);
}
const current = versionOf(readFileSync(join(root, 'sw.js'), 'utf8'));

const dump = (page) => page.evaluate(async () => {
  const hash = async (b) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))].join('');
  const db = await new Promise((res, rej) => { const q = indexedDB.open('kuitit'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const all = (s, m) => new Promise((res) => { const q = db.transaction(s).objectStore(s)[m](); q.onsuccess = () => res(q.result); });
  const out = { receipts: await all('receipts', 'getAll'), images: {}, groups: (await all('meta', 'getAll'))[0], bg: localStorage.getItem('bg') };
  for (const r of out.receipts) r.thumb = await hash(r.thumb);
  const [keys, blobs] = [await all('images', 'getAllKeys'), await all('images', 'getAll')];
  for (let i = 0; i < keys.length; i++) out.images[keys[i]] = await hash(blobs[i]);
  db.close();
  return out;
});

const fill = (page) => page.evaluate(async () => {
  const jpeg = (n) => { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const x = c.getContext('2d'); x.fillStyle = `hsl(${n * 90} 80% 50%)`; x.fillRect(0, 0, 60, 80); return new Promise((r) => c.toBlob(r, 'image/jpeg')); };
  const db = await new Promise((res) => { const q = indexedDB.open('kuitit'); q.onsuccess = () => res(q.result); });
  const items = [];
  for (let i = 0; i < 3; i++) {
    items.push([{ id: `k${i}`, created: 1000 + i, status: 'done', store: `Kauppa ${i}`, date: `2026-0${i + 1}-10`, total: 10.5 + i, group: i === 2 ? 'oma' : 'ruoka', note: `muistiinpano ${i}`, text: `KAUPPA ${i}\nTAKUU 24 KK`, touched: { note: true, store: true }, thumb: await jpeg(i) }, await jpeg(i + 5)]);
  }
  const t = db.transaction(['receipts', 'images', 'meta'], 'readwrite');
  for (const [r, img] of items) { t.objectStore('receipts').put(r); t.objectStore('images').put(img, r.id); }
  t.objectStore('meta').put([{ id: 'ruoka', name: 'Ruoat', color: '#112233' }, { id: 'oma', name: 'Oma ryhmä', color: '#445566' }, { id: 'muut', name: 'Muut', color: '#6b7785' }], 'groups');
  await new Promise((res) => { t.oncomplete = res; });
  db.close();
  localStorage.setItem('bg', 'sininen');
});

const work = mkdtempSync(join(tmpdir(), 'kuitit-'));
const browser = await chromium.launch();

async function check(from, { broken = false } = {}) {
  const name = `versio ${from} -> ${current}${broken ? ' (päivitys katkeaa)' : ''}`;
  const dir = join(work, `${from}${broken}`);
  execFileSync('sh', ['-c', 'mkdir -p "$1" && git -C "$2" archive "$3" | tar x -C "$1"', '-', dir, root, commits.get(from)]);
  let blocked = null;
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(dir, path.endsWith('/') ? `${path}index.html` : path);
    if (path === blocked || !existsSync(file)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(readFileSync(file));
  });
  await new Promise((r) => server.listen(0, r));
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForSelector('.empty');
    await fill(page);
    await page.reload();
    await page.waitForSelector('.item');
    const before = await dump(page);
    assert.equal(before.receipts.length, 3);

    rmSync(dir, { recursive: true });
    cpSync(root, dir, { recursive: true, filter: (f) => !f.includes('/.git') });
    if (broken) blocked = '/style.css';
    const versions = () => page.evaluate(async () => (await caches.keys()).filter((k) => /^kuitit-v\d+$/.test(k)));
    await page.reload();
    if (broken) await page.waitForTimeout(3000);
    else {
      for (let i = 0; i < 60; i++) {
        const v = await versions().catch(() => []);
        if (v.length === 1 && v[0] === `kuitit-v${current}`) break;
        await page.waitForTimeout(250);
      }
      assert.deepEqual(await versions(), [`kuitit-v${current}`], 'uusi versio ei tullut käyttöön');
    }
    await page.waitForTimeout(700); // mahdollinen automaattinen uudelleenlataus
    await page.reload();
    await page.waitForSelector('.item');
    assert.deepEqual(await dump(page), before);
    // Ryhmän otsikko: kaikki kuitit myös näkyvät
    const text = await page.innerText('#list');
    for (const s of ['Ruoat', 'Oma ryhmä', 'Kauppa 0', 'Kauppa 1', 'Kauppa 2', 'muistiinpano 2']) assert.ok(text.includes(s), `puuttuu: ${s}`);
    assert.deepEqual(errors, []);
    console.log(`ok   ${name}`);
  } catch (e) {
    process.exitCode = 1;
    console.log(`VIKA ${name}: ${e.message}`);
  } finally {
    await context.close();
    server.close();
  }
}

try {
  const old = [...commits.keys()].filter((v) => v < current);
  const jobs = [...old.map((v) => [v]), [Math.max(...old), { broken: true }]];
  await Promise.all([0, 1, 2, 3].map(async () => { while (jobs.length) await check(...jobs.shift()); }));
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
