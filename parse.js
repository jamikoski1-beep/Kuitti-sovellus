// Poimii kuitin tekstistä kaupan, päivän, summan ja ehdottaa ryhmää.

export const DEFAULT_GROUPS = [
  { id: 'ruoka', name: 'Ruokakauppa', color: '#2f9e5b', icon: '🛒' },
  { id: 'ravintola', name: 'Ravintolat', color: '#e0702b', icon: '🍽️' },
  { id: 'liikenne', name: 'Auto ja liikenne', color: '#2f74d0', icon: '🚗' },
  { id: 'koti', name: 'Koti ja remontti', color: '#a8782a', icon: '🔨' },
  { id: 'vaatteet', name: 'Vaatteet', color: '#c2478f', icon: '👕' },
  { id: 'elektroniikka', name: 'Elektroniikka', color: '#6b5bd2', icon: '💻' },
  { id: 'terveys', name: 'Terveys', color: '#d1434b', icon: '💊' },
  { id: 'muut', name: 'Muut', color: '#6b7785', icon: '📄' },
];

// [tunniste, siisti nimi, ryhmä]. Järjestys ratkaisee: ABC ennen S-ryhmää jne.
const STORES = [
  [/\babc\b/i, 'ABC', 'liikenne'],
  [/\bneste\b/i, 'Neste', 'liikenne'],
  [/\bst1\b/i, 'St1', 'liikenne'],
  [/\bshell\b/i, 'Shell', 'liikenne'],
  [/\bteboil\b/i, 'Teboil', 'liikenne'],
  [/\bseo\b/i, 'SEO', 'liikenne'],
  [/\bvr\b|vr-yhtym/i, 'VR', 'liikenne'],
  [/\bhsl\b/i, 'HSL', 'liikenne'],
  [/\bmotonet\b/i, 'Motonet', 'liikenne'],
  [/\bmekonomen\b/i, 'Mekonomen', 'liikenne'],
  [/\bautodoc\b/i, 'AUTODOC', 'liikenne'],
  [/\beuromaster\b/i, 'Euromaster', 'liikenne'],
  [/\bvianor\b/i, 'Vianor', 'liikenne'],
  [/\bmusti ja mirri\b/i, 'Musti ja Mirri', 'muut'],
  [/k-?\s?rauta/i, 'K-Rauta', 'koti'],
  [/k-?\s?city\s?market/i, 'K-Citymarket', 'ruoka'],
  [/k-?\s?super\s?market/i, 'K-Supermarket', 'ruoka'],
  [/k-?\s?market/i, 'K-Market', 'ruoka'],
  [/s-?\s?market/i, 'S-market', 'ruoka'],
  [/\bprisma\b/i, 'Prisma', 'ruoka'],
  [/\blidl\b/i, 'Lidl', 'ruoka'],
  [/\balepa\b/i, 'Alepa', 'ruoka'],
  [/\bsale\b/i, 'Sale', 'ruoka'],
  [/\bm-?market\b/i, 'M-Market', 'ruoka'],
  [/\bhesburger\b/i, 'Hesburger', 'ravintola'],
  [/\bmcdonald/i, "McDonald's", 'ravintola'],
  [/\bburger king\b/i, 'Burger King', 'ravintola'],
  [/\bsubway\b/i, 'Subway', 'ravintola'],
  [/\bkotipizza\b/i, 'Kotipizza', 'ravintola'],
  [/\brax\b/i, 'Rax', 'ravintola'],
  [/\bikea\b/i, 'IKEA', 'koti'],
  [/\bbauhaus\b/i, 'Bauhaus', 'koti'],
  [/\bstark\b/i, 'STARK', 'koti'],
  [/\bjysk\b/i, 'JYSK', 'koti'],
  [/\bbiltema\b/i, 'Biltema', 'koti'],
  [/\bclas ohlson\b/i, 'Clas Ohlson', 'koti'],
  [/\bh\s?&\s?m\b/i, 'H&M', 'vaatteet'],
  [/\bdressmann\b/i, 'Dressmann', 'vaatteet'],
  [/\bkappahl\b/i, 'KappAhl', 'vaatteet'],
  [/\blindex\b/i, 'Lindex', 'vaatteet'],
  [/\bxxl\b/i, 'XXL', 'vaatteet'],
  [/\bstadium\b/i, 'Stadium', 'vaatteet'],
  [/\bgigantti\b/i, 'Gigantti', 'elektroniikka'],
  [/\bverkkokauppa\.com\b/i, 'Verkkokauppa.com', 'elektroniikka'],
  [/\bpower\b/i, 'Power', 'elektroniikka'],
  [/\bterveystalo\b/i, 'Terveystalo', 'terveys'],
  [/\bmehil[aä]inen\b/i, 'Mehiläinen', 'terveys'],
  [/\btokmanni\b/i, 'Tokmanni', 'muut'],
  [/\bpuuilo\b/i, 'Puuilo', 'koti'],
  [/\balko\b/i, 'Alko', 'muut'],
];

const KEYWORDS = [
  ['terveys', /apteekki|hammasl|lääkär|resepti\b/i],
  ['liikenne', /bensiini|diesel|\b9[58]\s?e(5|10)\b|pysäköi|parking|\btaksi\b|\btaxi\b|katsastus|autopesu|varaosa|autotarvik|\bauton?osa|rengas|renkaat|jarrupala|moottoriöljy|\bautohuolto/i],
  ['elektroniikka', /\bpuhelin\b|\bkannettava\b|\btabletti\b|kuulokkeet|\bhdmi\b|\busb\b/i],
  ['vaatteet', /\bt-paita\b|\bfarkut\b|\bkengät\b|\bhousut\b|\btakki\b/i],
  ['ravintola', /ravintola|pizzeria|kahvila|\bcaf[eé]\b|\bgrilli\b|lounas|\bbaari\b/i],
  ['ruoka', /\bmaito\b|\bleipä\b|\bbanaani|\bjuusto\b|elintarvik/i],
];

const AMOUNT = /(?<![\d.,])(\d{1,3}(?:[ .]\d{3})+|\d+)\s?[.,]\s?(\d{2})(?![\d]|[.,:]\d)/g;
const DATE_ISO = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g;
const DATE_FI = /(?<!\d)(\d{1,2})\s?[.\/-]\s?(\d{1,2})\s?[.\/-]\s?(20\d{2}|\d{2})(?!\d)/g;

const TOTAL_LINES = [
  /yhteens[aä]|loppusumma|maksettava/i,
  /\bsumma\b|\btotal\b/i,
  /pankkikortti|korttimaksu|veloitus|\bdebit\b|\bcredit\b|\bvisa\b|mastercard/i,
];
const NOT_TOTAL = /\balv\b|vero|v[aä]lisumma|alennu|s[aä][aä]st|bonus|takaisin|k[aä]teinen/i;

const amounts = (line) => [...line.replace(DATE_ISO, ' ').replace(DATE_FI, ' ')
  .replace(/\bklo\s*\d{1,2}[.:]\d{2}/gi, ' ').matchAll(AMOUNT)]
  .map((m) => Number(`${m[1].replace(/[ .]/g, '')}.${m[2]}`));

// Jättää pois rivit, jotka tunnistus on arvannut kuvan taustasta. Epävarma rivi
// säilyy, jos siinä on päivä tai hinta. Yksittäinen rivi ei ole kuitti.
export function cleanText(lines) {
  const kept = lines
    .map((l) => ({ text: l.text.trimEnd(), confidence: l.confidence }))
    .filter((l) => l.text.trim() && (l.confidence >= 60 || findDate(l.text) || amounts(l.text).length));
  return kept.length < 2 ? '' : kept.map((l) => l.text).join('\n');
}

export function findTotal(lines) {
  for (const re of TOTAL_LINES) {
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i]) || NOT_TOTAL.test(lines[i])) continue;
      const here = amounts(lines[i]);
      if (here.length) return here.at(-1);
      // Summa on joskus tulostettu isolla omalle rivilleen.
      const next = lines[i + 1] ?? '';
      if (!/\p{L}{4,}/u.test(next) && amounts(next).length) return amounts(next).at(-1);
    }
  }
  const rest = lines.filter((l) => !NOT_TOTAL.test(l)).flatMap(amounts);
  return rest.length ? Math.max(...rest) : null;
}

// future: hyväksytään myös tulevat päivät (takuun päättyminen)
export function findDate(text, today = new Date(), future = false) {
  const found = [
    ...[...text.matchAll(DATE_ISO)].map((m) => [m.index, m[1], m[2], m[3]]),
    ...[...text.matchAll(DATE_FI)].map((m) => [m.index, m[3], m[2], m[1]]),
  ].sort((a, b) => a[0] - b[0]);
  const limit = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
  for (const [, ys, ms, ds] of found) {
    const y = ys.length === 2 ? 2000 + Number(ys) : Number(ys);
    const m = Number(ms);
    const d = Number(ds);
    const date = new Date(y, m - 1, d);
    const real = date.getMonth() === m - 1 && date.getDate() === d;
    if (real && y >= 2000 && (future || date <= limit)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

export function addMonths(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const last = new Date(y, m - 1 + months + 1, 0); // kohdekuun viimeinen päivä
  const day = Math.min(d, last.getDate());
  return `${last.getFullYear()}-${String(last.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// Takuun päättymispäivä kuitin tekstistä: "Takuu 24 kk", "2 vuoden takuu",
// "Takuu voimassa 1.2.2028 asti". Kesto lasketaan ostopäivästä.
const WARRANTY = /takuu|warranty/i;
const DURATION = /(?<![\d.,])(\d{1,3})\s?-?\s?(kk|kuukau\p{L}*|months?|v|vuo\p{L}*|years?)(?!\p{L})/iu;

export function findWarranty(text, bought) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!WARRANTY.test(lines[i]) || /ei\s+(ole\s+)?takuuta/i.test(lines[i])) continue;
    // Kesto on joskus otsikon alla omalla rivillään.
    for (const line of [lines[i], lines[i + 1] ?? '']) {
      const end = findDate(line, undefined, true);
      if (end && (!bought || end > bought)) return end;
      const m = DURATION.exec(line);
      if (!m || !bought) continue;
      const months = Number(m[1]) * (/^[vy]/i.test(m[2]) ? 12 : 1);
      if (months > 0 && months <= 360) return addMonths(bought, months);
    }
  }
  return null;
}

export function parseReceipt(text, today) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const head = lines.slice(0, 6).join('\n');
  const known = STORES.find(([re]) => re.test(head));
  const firstName = lines.slice(0, 6).find((l) => {
    const letters = (l.match(/\p{L}/gu) ?? []).length;
    return letters >= 3 && letters / l.length > 0.6 && !/^(kuitti|asiakkaan|tervetuloa)/i.test(l);
  });
  const group = known?.[2]
    ?? KEYWORDS.find(([, re]) => re.test(head))?.[0]
    ?? KEYWORDS.find(([, re]) => re.test(text))?.[0]
    ?? 'muut';
  const date = findDate(text, today);
  return {
    store: known?.[1] ?? firstName ?? '',
    date,
    total: findTotal(lines),
    group,
    warranty: findWarranty(text, date),
  };
}

// Käyttäjän kirjoittama summa: "1 234,50 €" -> 1234.5, tyhjä tai virheellinen -> null
export function parseAmount(s) {
  const clean = s.replace(/[\s€]/g, '').replace(',', '.');
  return /^-?\d+(\.\d{1,2})?$/.test(clean) ? Number(clean) : null;
}
