import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanText, findDate, findTotal, parseAmount, parseReceipt } from '../parse.js';

const today = new Date(2026, 11, 26);

test('ruokakaupan kuitti', () => {
  const r = parseReceipt(`K-Supermarket Kamppi
Urho Kekkosen katu 1
12.12.2026 klo 17.45
MAITO 1 L          1,25
2 x 3,50 JUUSTO    7,00
VÄLISUMMA          8,25
YHTEENSÄ           8,25
KÄTEINEN          50,00
TAKAISIN          41,75
ALV 14% yhteensä   7,24 1,01 8,25`, today);
  assert.deepEqual(r, { store: 'K-Supermarket', date: '2026-12-12', total: 8.25, group: 'ruoka' });
});

test('tuntematon kauppa ryhmitellään sanojen mukaan', () => {
  const r = parseReceipt('KUITTI\nKeskustan Apteekki\n1.2.26\nSumma 1 234,50 EUR', today);
  assert.deepEqual(r, { store: 'Keskustan Apteekki', date: '2026-02-01', total: 1234.5, group: 'terveys' });
});

test('summa voi olla seuraavalla rivillä', () => {
  assert.equal(findTotal(['Yhteensä', '45,90 €', 'Kiitos']), 45.9);
});

test('ilman summariviä valitaan suurin, ei päivää eikä käteistä', () => {
  assert.equal(findTotal(['15.12.2026 klo 23.59', 'Kahvi 3,20', 'Pulla 4,10', 'Käteinen 20,00']), 4.1);
});

test('päivä: tulevat ja mahdottomat hylätään', () => {
  assert.equal(findDate('31.2.2026 5.5.2027 3/4/2026', today), '2026-04-03');
  assert.equal(findDate('2026-05-06', today), '2026-05-06');
  assert.equal(findDate('ei päivää 12,50', today), null);
});

test('tyhjä teksti', () => {
  assert.deepEqual(parseReceipt('', today), { store: '', date: null, total: null, group: 'muut' });
});

test('käyttäjän summa', () => {
  assert.equal(parseAmount('1 234,50 €'), 1234.5);
  assert.equal(parseAmount('12'), 12);
  assert.equal(parseAmount('abc'), null);
  assert.equal(parseAmount(''), null);
});

test('taustasta arvattu teksti jätetään pois', () => {
  assert.equal(cleanText([{ text: 'n N A Why2 i\n', confidence: 17 }]), '');
  assert.equal(cleanText([
    { text: 'NNN\n', confidence: 46 },
    { text: 'NESTE OULU\n\n', confidence: 96 },
    { text: '03.11.2026 9812\n', confidence: 0 },
    { text: 'YHTEENSÄ  58,74\n', confidence: 96 },
  ]), 'NESTE OULU\n03.11.2026 9812\nYHTEENSÄ  58,74');
});
