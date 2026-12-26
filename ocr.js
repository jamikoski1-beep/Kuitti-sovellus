// Tekstintunnistus puhelimessa (Tesseract, suomi). Kuvaa ei lähetetä minnekään.
import { cleanText } from './parse.js';

const base = new URL('ocr/', import.meta.url).href;
let workerPromise;
let onProgress = () => {};

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => { s.remove(); reject(new Error('Tekstintunnistusta ei voitu ladata')); };
    document.head.append(s);
  });
}

async function createWorker() {
  if (!window.Tesseract) await loadScript(`${base}tesseract.min.js`);
  let fail;
  const failed = new Promise((_, reject) => { fail = reject; });
  const worker = await Promise.race([failed, window.Tesseract.createWorker('fin', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: `${base}tesseract-core-simd-lstm.wasm.js`,
    langPath: base.replace(/\/$/, ''),
    workerBlobURL: false, // tavallinen worker, jotta service worker palvelee sitä myös offline-tilassa
    cacheMethod: 'none', // service worker hoitaa välimuistin
    logger: (m) => { if (m.status === 'recognizing text') onProgress(m.progress); },
    errorHandler: (e) => fail(new Error(String(e))),
  })]);
  failed.catch(() => {});
  await worker.setParameters({
    tessedit_pageseg_mode: '6', // yksi tekstilohko: pitää tuotteen ja hinnan samalla rivillä
    preserve_interword_spaces: '1',
  });
  return worker;
}

export async function readText(blob, progress = () => {}) {
  workerPromise ??= createWorker().catch((e) => { workerPromise = undefined; throw e; });
  const worker = await workerPromise;
  onProgress = progress;
  // rotateAuto suoristaa vinon kuvan; blocks antaa rivien varmuudet.
  const { data } = await worker.recognize(blob, { rotateAuto: true }, { text: false, blocks: true });
  return cleanText((data.blocks ?? []).flatMap((b) => b.paragraphs).flatMap((p) => p.lines));
}

// Vapauttaa muistin, kun jono on tyhjä.
export async function stopOcr() {
  const p = workerPromise;
  workerPromise = undefined;
  if (p) await (await p).terminate();
}
