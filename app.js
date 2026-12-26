import * as db from './db.js';
import { addMonths, DEFAULT_GROUPS, findWarranty, parseAmount, parseReceipt } from './parse.js';
import { readText, stopOcr } from './ocr.js';

const $ = (id) => document.getElementById(id);
const euro = new Intl.NumberFormat('fi-FI', { style: 'currency', currency: 'EUR' });
const COLORS = [
  '#d1434b', '#e0702b', '#e0a800', '#7fa62a', '#2f9e5b', '#148a93', '#2f9fd8', '#2f74d0',
  '#3b4cc0', '#6b5bd2', '#9b4fc4', '#c2478f', '#f08fb0', '#a8782a', '#6b7785', '#2b3440',
];
const ICONS = [
  '🛒', '🍎', '🍽️', '🍕', '☕', '🍺', '🚗', '🔧', '⛽', '🅿️', '🚌', '✈️',
  '🏠', '🔨', '🛋️', '🌱', '🏡', '👕', '👟', '💇', '💻', '📱', '🎧', '🎮',
  '💊', '🏥', '🦷', '🏋️', '⚽', '🎣', '🚲', '🎬', '📚', '🎓', '👶', '🧸',
  '🐶', '🐱', '🎁', '🎉', '💼', '🏢', '💡', '🔥', '📦', '💳', '💰', '🧾', '📄', '⭐', '❤️',
];
const FALLBACK = 'muut'; // tätä ryhmää ei voi poistaa

const receipts = new Map();
let groups = [];
let filter = null;
let openId = null;
let progress = 0;
const closedGroups = new Set();

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  // Popover nousee myös avoimen dialogin päälle.
  t.hidePopover?.();
  t.showPopover?.();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidePopover?.(), 5000);
}

const save = (r) => db.putReceipt(r).catch(() => toast('Tallennus epäonnistui. Onko puhelimen muisti täynnä?'));
const groupOf = (r) => groups.find((g) => g.id === r.group) ?? groups.find((g) => g.id === FALLBACK);
const label = (g) => g.icon ? `${g.icon} ${g.name}` : g.name;
const formatDate = (iso) => iso ? iso.split('-').reverse().map(Number).join('.') : 'Ei päivää';

/* ---------- Lista ---------- */

const thumbUrls = new Map();
function thumbUrl(r) {
  if (!thumbUrls.has(r.id)) thumbUrls.set(r.id, URL.createObjectURL(r.thumb));
  return thumbUrls.get(r.id);
}
function forgetThumb(id) {
  if (thumbUrls.has(id)) URL.revokeObjectURL(thumbUrls.get(id));
  thumbUrls.delete(id);
}

const WARRANTIES = '#takuut'; // suodatin, ei oikea ryhmä
const SOON_DAYS = 60;
const today = () => new Date().toLocaleDateString('sv-SE');
// Kokonaisia päiviä takuun loppuun; negatiivinen, jos takuu on päättynyt.
const daysLeft = (r) => Math.round((Date.parse(r.warranty) - Date.parse(today())) / 864e5);
const endsSoon = (r) => Boolean(r.warranty) && daysLeft(r) >= 0 && daysLeft(r) <= SOON_DAYS;

function warrantyText(r) {
  const n = daysLeft(r);
  const end = formatDate(r.warranty);
  if (n < 0) return `Takuu päättyi ${end}`;
  if (n > SOON_DAYS) return `Takuu ${end} asti`;
  return `Takuu päättyy ${n === 0 ? 'tänään' : n === 1 ? 'huomenna' : `${n} päivän päästä`} (${end})`;
}

function snippet(r, query) {
  if (r.status === 'pending') return ['Luetaan tekstiä…'];
  const text = r.text.replace(/\s+/g, ' ');
  if (!text) return r.status === 'error' ? ['Tekstin luku ei onnistunut'] : [];
  const at = query ? text.toLowerCase().indexOf(query) : -1;
  if (at < 0) return [text.slice(0, 160)];
  const start = Math.max(0, at - 24);
  return [
    (start ? '…' : '') + text.slice(start, at),
    el('mark', { textContent: text.slice(at, at + query.length) }),
    text.slice(at + query.length, at + 140),
  ];
}

function renderItem(r, query) {
  return el('button', { className: 'item', onclick: () => openDetail(r.id) },
    el('img', { src: thumbUrl(r), alt: '' }),
    el('div', {},
      el('div', { className: 'line' },
        el('span', { textContent: r.store || 'Nimetön kuitti' }),
        el('span', { textContent: r.total == null ? '–' : euro.format(r.total) })),
      el('div', { className: 'date', textContent: formatDate(r.date) + (r.note ? ` · ${r.note}` : '') }),
      ...(r.warranty ? [el('div', { className: `warranty${endsSoon(r) ? ' soon' : ''}`, textContent: warrantyText(r) })] : []),
      el('div', { className: 'snippet' }, ...snippet(r, query))));
}

function render() {
  const query = $('search').value.trim().toLowerCase().replace(/\s+/g, ' ');
  const all = [...receipts.values()].sort((a, b) =>
    (b.date ?? '').localeCompare(a.date ?? '') || b.created - a.created);

  const used = groups.filter((g) => all.some((r) => groupOf(r) === g));
  const byEnd = (a, b) => a.warranty.localeCompare(b.warranty);
  const guaranteed = all.filter((r) => r.warranty);
  if (filter && !(filter === WARRANTIES ? guaranteed.length : used.some((g) => g.id === filter))) filter = null;
  const chip = (id, name) => {
    const b = el('button', { textContent: name, onclick: () => { filter = id; render(); } });
    b.setAttribute('aria-pressed', filter === id);
    return b;
  };
  const scroll = $('chips').scrollLeft;
  $('chips').replaceChildren(...(used.length ? [chip(null, 'Kaikki'), ...(guaranteed.length ? [chip(WARRANTIES, '🛡️ Takuut')] : []), ...used.map((g) => chip(g.id, label(g)))] : []));
  $('chips').scrollLeft = scroll;

  const hits = all.filter((r) => !query
    || `${r.store} ${r.note} ${r.text}`.toLowerCase().replace(/\s+/g, ' ').includes(query));
  const section = (g, mine) => {
    if (!mine.length) return [];
    const box = el('details', { className: 'group', open: Boolean(query) || !closedGroups.has(g.id) },
      el('summary', {
        onclick: () => { if (!query) closedGroups[box.open ? 'add' : 'delete'](g.id); },
      }, badge(g), el('span', { textContent: g.name }),
      el('span', { className: 'count', textContent: mine.length })),
      el('div', { className: 'rows' }, ...mine.map((r) => renderItem(r, query))));
    return [box];
  };
  const withEnd = hits.filter((r) => r.warranty).sort(byEnd);
  const sections = filter === WARRANTIES
    ? [
      ...section({ id: '#voimassa', name: 'Takuu voimassa', icon: '✅', color: '#2f9e5b' }, withEnd.filter((r) => daysLeft(r) >= 0)),
      ...section({ id: '#paattyneet', name: 'Takuu päättynyt', icon: '⌛', color: '#6b7785' }, withEnd.filter((r) => daysLeft(r) < 0)),
    ]
    : [
      ...(filter || query ? [] : section({ id: '#pian', name: 'Takuu päättyy pian', icon: '⏰', color: '#d1434b' }, withEnd.filter(endsSoon))),
      ...used.filter((g) => !filter || g.id === filter).flatMap((g) => section(g, hits.filter((r) => groupOf(r) === g))),
    ];

  if (!sections.length) {
    sections.push(all.length
      ? el('div', { className: 'empty' }, el('b', { textContent: 'Ei osumia' }), 'Kokeile toista hakusanaa tai ryhmää.')
      : el('div', { className: 'empty' }, el('b', { textContent: 'Ei vielä kuitteja' }),
        'Kuvaa ensimmäinen kuitti. Kauppa, päivä, summa ja ryhmä täytetään puolestasi.'));
  }
  $('list').replaceChildren(...sections);
}

/* ---------- Kuvan lisäys ---------- */

async function scaled(img, max, quality) {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = el('canvas', { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', quality));
  c.width = c.height = 0; // iOS vapauttaa canvas-muistin vasta näin
  if (!blob) throw new Error('Kuvan käsittely epäonnistui');
  return blob;
}

function takeFiles(input) {
  const files = [...input.files];
  input.value = '';
  return addFiles(files);
}

let adding = false;
async function addFiles(files) {
  picking = false;
  adding = true;
  let last;
  for (const file of files) {
    const url = URL.createObjectURL(file);
    try {
      const img = el('img', { src: url });
      await img.decode();
      const r = {
        id: crypto.randomUUID(), created: Date.now(), status: 'pending',
        store: '', date: null, total: null, group: FALLBACK, warranty: null, note: '', text: '',
        touched: {}, thumb: await scaled(img, 320, 0.7),
      };
      await db.addReceipt(r, await scaled(img, 2200, 0.82));
      receipts.set(r.id, r);
      last = r;
      render();
    } catch (e) {
      console.error(e);
      toast(e?.name === 'QuotaExceededError' ? 'Puhelimen muisti on täynnä.' : 'Kuvaa ei voitu lisätä.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  adding = false;
  if (last && files.length === 1) openDetail(last.id);
  if (last) {
    navigator.storage?.persist?.().catch(() => {});
    runQueue();
  }
}

/* ---------- Kamera tietokoneella ---------- */

// Puhelimessa ja tabletissa painike avaa laitteen oman kameran, joka tarkentaa
// paremmin. Tietokoneella se avaisi vain tiedostovalinnan, joten siellä käytetään tätä.
$('camera').addEventListener('click', (e) => {
  if (matchMedia('(pointer: coarse)').matches || !navigator.mediaDevices?.getUserMedia) return;
  e.preventDefault();
  openCamera();
});

async function openCamera() {
  const view = $('cameraView');
  $('shoot').disabled = true;
  view.showModal();
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 2560 }, height: { ideal: 1440 } },
    });
    if (!view.open || $('video').srcObject) { // peruttiin lupakyselyn aikana
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    $('video').srcObject = stream;
  } catch (e) {
    console.error(e);
    if (!view.open) return;
    view.close();
    toast(e.name === 'NotAllowedError' ? 'Kameran käyttö on estetty. Salli se selaimen asetuksista tai valitse kuva tiedostoista.'
      : e.name === 'NotFoundError' ? 'Laitteesta ei löytynyt kameraa. Valitse kuva tiedostoista.'
        : 'Kamera ei avautunut. Onko se käytössä toisessa ohjelmassa?');
  }
}
$('video').addEventListener('loadeddata', () => { $('shoot').disabled = false; });
$('closeCamera').onclick = () => $('cameraView').close();
$('cameraView').addEventListener('close', () => {
  $('video').srcObject?.getTracks().forEach((t) => t.stop());
  $('video').srcObject = null;
});
$('shoot').onclick = async () => {
  $('shoot').disabled = true; // ei kahta kuvaa tuplapainalluksesta
  const v = $('video');
  const c = el('canvas', { width: v.videoWidth, height: v.videoHeight });
  c.getContext('2d').drawImage(v, 0, 0);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.92));
  $('cameraView').close();
  if (blob) addFiles([blob]);
  else toast('Kuvan otto ei onnistunut.');
};

/* ---------- Tekstin luku ---------- */

let running = false;
async function runQueue() {
  if (running) return;
  running = true;
  try {
    let r;
    while ((r = [...receipts.values()].find((x) => x.status === 'pending'))) await readOne(r);
    await stopOcr().catch(() => {});
  } finally {
    running = false;
  }
  if ([...receipts.values()].some((x) => x.status === 'pending')) runQueue();
}

// Jos käyttäjä on itse valinnut saman kaupan kuitille ryhmän, käytetään viimeisintä valintaa.
function learnedGroup(r) {
  const store = r.store.trim().toLowerCase();
  if (!store) return undefined;
  return [...receipts.values()]
    .filter((x) => x !== r && x.touched.group && x.store.trim().toLowerCase() === store)
    .sort((a, b) => b.created - a.created)[0]?.group;
}

async function readOne(r) {
  progress = 0;
  showStatus();
  try {
    const text = await readText(await db.getImage(r.id), (p) => {
      progress = p;
      if (openId === r.id) showStatus();
    });
    const found = parseReceipt(text);
    // Käyttäjän itse muuttamiin kenttiin ei kosketa.
    if (!r.touched.text) r.text = text;
    for (const key of ['store', 'date', 'total']) {
      if (!r.touched[key]) r[key] = found[key];
    }
    if (!r.touched.group) r.group = learnedGroup(r) ?? found.group;
    if (!r.touched.warranty) r.warranty = findWarranty(r.text, r.date);
    if (!groups.some((g) => g.id === r.group)) r.group = FALLBACK;
    r.status = 'done';
  } catch (e) {
    console.error(e);
    r.status = 'error';
  }
  if (receipts.get(r.id) !== r) return; // poistettiin kesken luvun
  await save(r);
  render();
  if (openId === r.id) fillDetail();
}

/* ---------- Yksittäinen kuitti ---------- */

let photoUrl;
let photoBlob;
function showTab(text) {
  $('tabText').setAttribute('aria-pressed', text);
  $('tabImage').setAttribute('aria-pressed', !text);
  $('paneText').hidden = !text;
  $('paneImage').hidden = text;
}

function showStatus() {
  const r = receipts.get(openId);
  if (!r) return;
  $('status').textContent = r.status === 'pending' ? `Luetaan tekstiä… ${Math.round(progress * 100)} %`
    : r.status === 'error' ? 'Tekstin luku ei onnistunut. Yritä uudelleen Teksti-välilehdeltä.'
      : r.text ? 'Tarkista tiedot. Muutokset tallentuvat heti.'
        : 'Kuvasta ei löytynyt tekstiä. Täytä tiedot itse tai kuvaa uudelleen paremmassa valossa.';
  $('reread').disabled = r.status === 'pending';
}

function fillDetail() {
  const r = receipts.get(openId);
  const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
  set('fStore', r.store);
  set('fTotal', r.total == null ? '' : r.total.toFixed(2).replace('.', ','));
  set('fDate', r.date ?? '');
  set('fWarranty', r.warranty ?? '');
  set('fNote', r.note);
  set('fText', r.text);
  $('fGroup').replaceChildren(...groups.map((g) => el('option', { value: g.id, textContent: label(g) })));
  $('fGroup').value = groupOf(r).id;
  showStatus();
}

async function openDetail(id) {
  openId = id;
  showTab(false);
  $('paneImage').classList.remove('zoomed');
  $('photo').src = thumbUrl(receipts.get(id));
  fillDetail();
  $('detail').showModal();
  document.activeElement?.blur();
  const image = await db.getImage(id).catch(() => null);
  if (openId !== id || !image) return;
  photoUrl = URL.createObjectURL(image);
  $('photo').src = photoUrl;
  photoBlob = image;
  $('shareBtn').disabled = false;
}

$('detail').addEventListener('close', () => {
  openId = null;
  $('photo').removeAttribute('src');
  if (photoUrl) URL.revokeObjectURL(photoUrl);
  photoUrl = photoBlob = undefined;
  $('shareBtn').disabled = true;
  render();
});

function bind(id, key, read = (v) => v) {
  $(id).addEventListener('input', () => {
    const r = receipts.get(openId);
    if (!r) return;
    r[key] = read($(id).value);
    r.touched[key] = true;
    save(r);
  });
}
bind('fStore', 'store');
bind('fTotal', 'total', parseAmount);
bind('fDate', 'date', (v) => v || null);
bind('fWarranty', 'warranty', (v) => v || null);
// Tekstistä luettu takuuaika lasketaan ostopäivästä, joten se seuraa päivän korjausta.
$('fDate').addEventListener('input', () => {
  const r = receipts.get(openId);
  if (!r || r.touched.warranty) return;
  r.warranty = findWarranty(r.text, r.date);
  $('fWarranty').value = r.warranty ?? '';
  save(r);
});
$('warrantyQuick').addEventListener('click', (e) => {
  const months = e.target.dataset?.months;
  const r = receipts.get(openId);
  if (!r || months === undefined) return;
  if (months !== '0' && !r.date) {
    toast('Täytä ensin kuitin päivä.');
    return;
  }
  r.warranty = months === '0' ? null : addMonths(r.date, Number(months));
  r.touched.warranty = true;
  $('fWarranty').value = r.warranty ?? '';
  save(r);
});
bind('fGroup', 'group');
bind('fNote', 'note');
bind('fText', 'text');
$('fTotal').addEventListener('change', () => {
  if ($('fTotal').value.trim() && parseAmount($('fTotal').value) == null) toast('Kirjoita summa muodossa 12,50.');
});

$('closeDetail').onclick = () => $('detail').close();
$('tabImage').onclick = () => showTab(false);
$('tabText').onclick = () => showTab(true);
$('zoom').onclick = (e) => {
  const pane = $('paneImage');
  const img = $('photo');
  // Napautettu kohta kuvassa (0–1); kuva on ruudussa keskitettynä (object-fit: contain).
  const box = img.getBoundingClientRect();
  const k = Math.min(box.width / img.naturalWidth, box.height / img.naturalHeight);
  const at = (pos, start, size, natural) => e.detail === 0 ? 0.5 // näppäimistö tai VoiceOver
    : Math.min(1, Math.max(0, (pos - start - (size - natural * k) / 2) / (natural * k)));
  const x = at(e.clientX, box.left, box.width, img.naturalWidth);
  const y = at(e.clientY, box.top, box.height, img.naturalHeight);
  if (!pane.classList.toggle('zoomed')) return;
  pane.scrollLeft = x * img.offsetWidth - pane.clientWidth / 2;
  pane.scrollTop = y * img.offsetHeight - pane.clientHeight / 2;
};
$('copyText').onclick = () => navigator.clipboard.writeText($('fText').value)
  .then(() => toast('Teksti kopioitu'), () => toast('Kopiointi ei onnistunut'));
$('reread').onclick = () => {
  const r = receipts.get(openId);
  if (r.touched.text && !confirm('Tekstiin tekemäsi muutokset korvataan. Jatketaanko?')) return;
  r.touched.text = false;
  r.status = 'pending';
  save(r);
  showStatus();
  runQueue();
};
$('shareBtn').onclick = () => {
  const r = receipts.get(openId);
  const name = [r.store || 'Kuitti', r.date].filter(Boolean).join(' ').replace(/[\\/:*?"<>|]/g, '-');
  shareFile(new File([photoBlob], `${name}.jpg`, { type: 'image/jpeg' }));
};
$('deleteBtn').onclick = async () => {
  const id = openId;
  if (!confirm('Poistetaanko kuitti pysyvästi?')) return;
  try {
    await db.deleteReceipt(id);
    receipts.delete(id);
    forgetThumb(id);
    $('detail').close();
  } catch {
    toast('Poisto ei onnistunut.');
  }
};

/* ---------- Ryhmät ---------- */

// Ennen ikoneita tallennetut ryhmät
const withIcon = (g) => ({ ...g, icon: g.icon ?? DEFAULT_GROUPS.find((x) => x.id === g.id)?.icon ?? '' });
const saveGroups = () => db.setMeta('groups', groups).catch(() => toast('Tallennus epäonnistui.'));
function groupsChanged() {
  saveGroups();
  renderGroups();
  render();
}

function badge(g) {
  const b = el('span', { className: g.icon ? 'badge' : 'badge plainColor', textContent: g.icon ?? '' });
  b.setAttribute('aria-hidden', 'true');
  b.style.setProperty('--c', g.color);
  return b;
}

function renderGroups() {
  $('groupList').replaceChildren(...groups.map((g) => el('li', {},
    el('button', { className: 'groupRow', onclick: () => editGroup(g) },
      badge(g), el('span', { textContent: g.name }), el('span', { textContent: 'Muokkaa' })))));
}

let editing; // muokattava ryhmä, uudella ryhmällä null
let draft;
function editGroup(g) {
  editing = g;
  draft = g ? { ...g } : { id: crypto.randomUUID(), name: '', color: COLORS[groups.length % COLORS.length], icon: '' };
  $('gName').value = draft.name;
  $('deleteGroup').hidden = !g || g.id === FALLBACK;
  renderDraft();
  $('groupEdit').showModal();
  if (g) document.activeElement?.blur(); // ei nosteta näppäimistöä, kun vaihdetaan vain väriä
  else $('gName').focus();
}

function renderDraft() {
  const pick = (value, key, props) => {
    const b = el('button', { ...props, onclick: () => {
      draft[key] = value;
      renderDraft();
      (key === 'icon' ? $('gIcons') : $('gColors')).querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    } });
    b.setAttribute('aria-pressed', draft[key] === value);
    return b;
  };
  $('gBadge').replaceChildren(badge(draft));
  $('gPreview').textContent = draft.name || 'Uusi ryhmä';
  $('gColors').replaceChildren(...COLORS.map((c, i) => {
    const b = pick(c, 'color', { ariaLabel: `Väri ${i + 1}` });
    b.style.setProperty('--c', c);
    return b;
  }));
  $('gCustom').value = draft.color;
  $('gIcons').replaceChildren(pick('', 'icon', { className: 'none', textContent: 'Ei' }),
    ...ICONS.map((i) => pick(i, 'icon', { textContent: i })));
}

$('gName').addEventListener('input', () => {
  draft.name = $('gName').value.trim();
  $('gPreview').textContent = draft.name || 'Uusi ryhmä';
});
$('gName').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('saveGroup').click(); });
$('gCustom').addEventListener('input', () => { draft.color = $('gCustom').value; renderDraft(); });
$('cancelGroup').onclick = () => $('groupEdit').close();
$('saveGroup').onclick = () => {
  if (!draft.name) {
    toast('Kirjoita ryhmälle nimi.');
    $('gName').focus();
    return;
  }
  if (groups.some((g) => g !== editing && g.name.toLowerCase() === draft.name.toLowerCase())) {
    toast('Samanniminen ryhmä on jo olemassa.');
    return;
  }
  if (editing) Object.assign(editing, draft);
  else groups.splice(-1, 0, draft);
  groupsChanged();
  $('groupEdit').close();
};
$('deleteGroup').onclick = async () => {
  const g = editing;
  const mine = [...receipts.values()].filter((r) => r.group === g.id);
  const target = groups.find((x) => x.id === FALLBACK).name;
  const info = mine.length ? ` Sen kuitit (${mine.length}) siirtyvät ryhmään ${target}.` : '';
  if (!confirm(`Poistetaanko ryhmä ${g.name}?${info}`)) return;
  for (const r of mine) { r.group = FALLBACK; await save(r); }
  groups = groups.filter((x) => x !== g);
  groupsChanged();
  $('groupEdit').close();
};
$('addGroup').onclick = () => editGroup(null);
$('openSettings').onclick = () => { renderGroups(); $('settings').showModal(); };
$('closeSettings').onclick = () => $('settings').close();

/* ---------- Taustaväri ---------- */

const BACKGROUNDS = [
  ['', 'Harmaa'], ['sininen', 'Sininen'], ['vihrea', 'Vihreä'], ['roosa', 'Roosa'],
  ['keltainen', 'Keltainen'], ['laventeli', 'Laventeli'], ['valkoinen', 'Valkoinen'],
  ['turkoosi', 'Turkoosi'], ['minttu', 'Minttu'], ['oranssi', 'Oranssi'],
  ['punainen', 'Punainen'], ['violetti', 'Violetti'], ['beige', 'Beige'],
  ['musta', 'Musta'], ['yonsininen', 'Yönsininen'], ['metsa', 'Tummanvihreä'], ['viini', 'Viininpuna'],
];
const THEMES = [
  ['teema-metsa', 'Metsä'], ['teema-meri', 'Meri'], ['teema-auringonlasku', 'Auringonlasku'],
  ['teema-tahtitaivas', 'Tähtitaivas'], ['teema-revontulet', 'Revontulet'], ['teema-vuoret', 'Vuoret'],
  ['teema-talvi', 'Talvi'], ['teema-kukkaniitty', 'Kukkaniitty'],
  ['teema-jarvi', 'Järvi'], ['teema-sumu', 'Sumu'], ['teema-sade', 'Sade'],
  ['teema-syksy', 'Syksy'], ['teema-nummi', 'Vihreät vuoret'], ['teema-majakka', 'Majakka'],
  ['teema-kirsikka', 'Kirsikankukka'], ['teema-lintu', 'Lintu'], ['teema-kissa', 'Kissa'],
  ['teema-meduusat', 'Meduusat'], ['teema-kaupunki', 'Kaupunki'], ['teema-avaruus', 'Avaruus'],
  ['teema-alppijarvi', 'Alppijärvi'], ['teema-vene', 'Vene'], ['teema-leppakerttu', 'Leppäkerttu'],
  ['teema-kevat', 'Kevät'], ['teema-silta', 'Silta'], ['teema-lumpeet', 'Lumpeet'],
  ['teema-sienet', 'Sienet'], ['teema-iltarusko', 'Iltarusko'], ['teema-pisarat', 'Pisarat'],
  ['teema-valopallot', 'Valopallot'], ['teema-rantakivet', 'Rantakivet'], ['teema-junarata', 'Junarata'],
  ['teema-pitkospuut', 'Pitkospuut'], ['teema-kahvi', 'Kahvi'], ['teema-rannikko', 'Rannikko'],
  ['teema-viljapelto', 'Viljapelto'],
];
const root = document.documentElement;

function setBackground(id) {
  if (id) root.dataset.bg = id;
  else delete root.dataset.bg;
  try { localStorage.setItem('bg', id); } catch { toast('Väriä ei voitu tallentaa.'); }
  renderBackgrounds();
}

// Puhelimen tilapalkki samanväriseksi kuin tausta.
function syncStatusBar() {
  const color = getComputedStyle(root).backgroundColor;
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.content = color; });
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncStatusBar);

function renderBackgrounds() {
  const current = root.dataset.bg ?? '';
  const option = ([id, name]) => {
    const swatch = el('span', { className: 'swatch' });
    // Oletusväri ei peri valittua väriä, joten sille on oma tunnus.
    swatch.dataset.bg = id || 'harmaa';
    const b = el('button', { onclick: () => {
      setBackground(id);
      $('settings').querySelector('[aria-pressed=true]').focus();
    } }, swatch, name);
    b.setAttribute('aria-pressed', id === current);
    return b;
  };
  $('themeList').replaceChildren(...THEMES.map(option));
  $('bgList').replaceChildren(...BACKGROUNDS.map(option));
  const nameIn = (list) => list.find(([id]) => id === current)?.[1] ?? '';
  $('themeNow').textContent = nameIn(THEMES);
  $('colorNow').textContent = nameIn(BACKGROUNDS);
  syncStatusBar();
}
renderBackgrounds();

/* ---------- Varmuuskopio ---------- */

const toDataUrl = (blob) => new Promise((resolve, reject) => {
  const f = new FileReader();
  f.onload = () => resolve(f.result);
  f.onerror = () => reject(f.error);
  f.readAsDataURL(blob);
});
function fromDataUrl(s) {
  const m = /^data:image\/jpeg;base64,(.+)$/.exec(s);
  if (!m) throw new Error('Virheellinen kuva');
  return new Blob([Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
}

let backupFile;
$('makeBackup').onclick = async () => {
  $('makeBackup').disabled = true;
  $('saveBackup').hidden = true;
  try {
    const parts = [`{"app":"kuitit","version":1,"groups":${JSON.stringify(groups)},"receipts":[`];
    let n = 0;
    for (const r of receipts.values()) {
      const image = await toDataUrl(await db.getImage(r.id));
      const thumb = await toDataUrl(r.thumb);
      // Blobina, jotta koko kopio ei ole yhtenä merkkijonona muistissa.
      parts.push(new Blob([(n ? ',' : '') + JSON.stringify({ ...r, thumb, image })]));
      $('backupStatus').textContent = `Kootaan ${++n} / ${receipts.size}…`;
    }
    parts.push(']}');
    const day = new Date().toLocaleDateString('sv-SE');
    backupFile = new File(parts, `kuitit-${day}.json`, { type: 'application/json' });
    $('backupStatus').textContent = `Kopio valmis: ${n} kuittia, ${(backupFile.size / 1e6).toLocaleString('fi-FI', { maximumFractionDigits: 1 })} Mt.`;
    $('saveBackup').hidden = false;
  } catch (e) {
    console.error(e);
    $('backupStatus').textContent = 'Varmuuskopion teko ei onnistunut.';
  } finally {
    $('makeBackup').disabled = false;
  }
};

// Oma painallus, koska iOS sallii jakovalikon vain heti napautuksen jälkeen.
$('saveBackup').onclick = () => shareFile(backupFile);

async function shareFile(file) {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (e) {
      if (e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(file);
  el('a', { href: url, download: file.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

$('restore').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  picking = false;
  if (!file) return;
  let added = 0;
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'kuitit' || data.version !== 1) throw new Error('Väärä tiedosto');
    for (const g of data.groups) {
      const clean = withIcon({
        id: String(g.id), name: String(g.name),
        color: /^#[0-9a-f]{6}$/i.test(g.color) ? g.color : COLORS[0],
        ...(g.icon === undefined ? {} : { icon: String(g.icon) }),
      });
      const mine = groups.find((x) => x.id === clean.id);
      const original = DEFAULT_GROUPS.find((x) => x.id === clean.id);
      if (!mine) groups.splice(-1, 0, clean);
      // Oma muokkaus palautetaan, jos ryhmään ei ole koskettu tässä laitteessa.
      else if (original && ['name', 'color', 'icon'].every((k) => mine[k] === original[k])) Object.assign(mine, clean);
    }
    await saveGroups();
    for (const { image, thumb, ...r } of data.receipts) {
      if (receipts.has(r.id)) continue; // jo puhelimessa: ei ylikirjoiteta
      const full = { ...r, thumb: fromDataUrl(thumb) };
      await db.addReceipt(full, fromDataUrl(image));
      receipts.set(full.id, full);
      added++;
    }
    $('backupStatus').textContent = `Palautettiin ${added} kuittia. Puhelimessa jo olleet jätettiin ennalleen.`;
  } catch (err) {
    console.error(err);
    $('backupStatus').textContent = `Palautus ei onnistunut. Valitse tämän sovelluksen tekemä kopio. Palautettuja kuitteja: ${added}.`;
  }
  renderGroups();
  render();
  runQueue();
};

/* ---------- Käynnistys ---------- */

$('search').addEventListener('input', render);
$('camera').onchange = (e) => takeFiles(e.target);
$('library').onchange = (e) => takeFiles(e.target);
$('installHint').hidden = !/iPhone|iPad/.test(navigator.userAgent) || navigator.standalone === true;

/* ---------- Päivitykset ---------- */

// Uusi versio otetaan käyttöön heti, mutta ei kesken kuvauksen tai muokkauksen.
let updateReady = false;
let picking = false; // kamera tai kuvavalinta auki
for (const id of ['camera', 'library', 'restore']) {
  $(id).addEventListener('click', () => { picking = true; });
  $(id).addEventListener('cancel', () => { picking = false; applyUpdate(); });
}
function applyUpdate() {
  if (updateReady && !picking && !adding && !document.querySelector('dialog[open]')) location.reload();
}
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('close', () => {
  if (d.id === 'cameraView') picking = false;
  setTimeout(applyUpdate, 500);
}));

if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  const hadVersion = Boolean(sw.controller);
  sw.addEventListener('controllerchange', () => {
    if (!hadVersion) return; // ensimmäinen asennus
    updateReady = true;
    applyUpdate();
  });
  sw.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    // iOS jättää sovelluksen taustalle, joten päivitys tarkistetaan myös palatessa.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(console.error);
}
globalThis.caches?.keys().then((keys) => {
  const n = keys.map((k) => /^kuitit-v(\d+)$/.exec(k)?.[1]).filter(Boolean).map(Number);
  if (n.length) $('version').textContent = `Versio ${Math.max(...n)}`;
}).catch(() => {});

try {
  groups = ((await db.getMeta('groups')) ?? DEFAULT_GROUPS).map(withIcon);
  for (const r of await db.allReceipts()) {
    // Ennen takuita tallennetut kuitit
    if (r.warranty === undefined) r.warranty = findWarranty(r.text, r.date);
    receipts.set(r.id, r);
  }
  render();
  runQueue(); // jatkaa lukua, jos sovellus suljettiin kesken
} catch (e) {
  console.error(e);
  $('list').replaceChildren(el('div', { className: 'empty' },
    el('b', { textContent: 'Kuitteja ei voitu avata' }), 'Sulje sovellus ja avaa se uudelleen. Yksityisen selauksen tilassa tallennus ei toimi.'));
}
