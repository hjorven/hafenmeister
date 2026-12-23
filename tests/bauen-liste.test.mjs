// Bauliste (W2-15): Ordnung der Einträge, gebündelte Nachrüstungen je Steg, Rat nach Bootsgröße.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ordneListe, kurzName } from '../web/js/ui/bauen/liste.js';
import { waehleSchritt, leer, wegGroesse } from '../web/js/ui/bauen-rat.js';

const steg = (id, kosten, extra = {}) => ({ key: `steg:${id}`, art: 'steg', id, name: `Steg ${id}`, kosten, nutzen: [], ...extra });
const nr = (art, s, kosten, extra = {}) => ({ key: `nachruesten:${art}:${s}`, art: 'steg', nachruesten: art, steg: s, name: `${art} an Steg ${s}`, kosten, nutzen: [], ...extra });

test('Nachrüstungen eines Stegs stehen gebündelt hinter den neuen Stegen', () => {
  const liste = ordneListe([nr('licht', 'A', 90), steg('b', 200), nr('finger', 'A', 150), nr('wasser', 'B', 60), steg('d', 900, { gesperrt: 'ab Ausbaustufe 3' }), steg('c', 400)]);
  assert.deepEqual(liste.map((x) => x.gruppe ?? x.key), ['steg:b', 'steg:c', 'A', 'nachruesten:wasser:B', 'steg:d']);
  const a = liste[2];
  assert.equal(a.kosten, 90, 'Gruppe zeigt den günstigsten freien Preis');
  assert.deepEqual(a.eintraege.map((e) => e.key), ['nachruesten:licht:A', 'nachruesten:finger:A']);
});

test('Gruppe nur aus gesperrten Nachrüstungen steht am Ende', () => {
  const liste = ordneListe([nr('licht', 'C', 90, { gesperrt: 'ab Ausbaustufe 4' }), nr('finger', 'C', 50, { gesperrt: 'ab Ausbaustufe 4' }), steg('x', 999, { gesperrt: 'ab Ausbaustufe 4' }), steg('a', 100)]);
  assert.deepEqual(liste.map((x) => x.gruppe ?? x.key), ['steg:a', 'steg:x', 'C']);
  assert.equal(liste[2].alleGesperrt, true);
});

test('Jeder Eintrag kommt genau einmal vor', () => {
  const ein = [nr('licht', 'A', 90), nr('finger', 'A', 150), nr('wasser', 'A', 70, { gesperrt: 'x' }), nr('baggern', 'B', 300), steg('b', 200)];
  const aus = ordneListe(ein).flatMap((x) => (x.gruppe ? x.eintraege : [x]));
  assert.equal(aus.length, ein.length);
  assert.deepEqual(new Set(aus), new Set(ein));
});

test('Kurzname ohne Stegnamen', () => {
  assert.equal(kurzName('Wasserhähne an Hauptsteg C', 'C'), 'Wasserhähne');
  assert.equal(kurzName('Hauptsteg C ausbaggern', 'C'), 'Ausbaggern');
  assert.equal(kurzName('Doppelbox an Steg A zurückbauen', 'A'), 'Doppelbox zurückbauen');
});

test('Größe der Weggefahrenen: mindestens zwei, bei Gleichstand die größere', () => {
  assert.equal(wegGroesse({}), null);
  assert.equal(wegGroesse({ S: 1, M: 1 }), null);
  assert.equal(wegGroesse({ S: 2, M: 5 }), 'M');
  assert.equal(wegGroesse({ S: 3, M: 3 }), 'M');
});

test('Rat empfiehlt den Steg für die Größe, die wegfuhr (Welle 1, Stufe 2/3 B1)', () => {
  const haken = steg('haken', 124, { name: 'Haken an Steg A', plaetzeNeu: 2, plaetzeFuer: { S: 2, M: 0, L: 0, XL: 0, XXL: 0 } });
  const b = steg('b', 200, { name: 'Steg B', plaetzeNeu: 8, plaetzeFuer: { S: 8, M: 8, L: 0, XL: 0, XXL: 0 } });
  const r = waehleSchritt({ geld: 300, eintraege: [haken, b], bedarf: { ...leer(), weg: 8, wegGr: { S: 1, M: 7 } }, stufe: null });
  assert.equal(r.ziel, 'steg:b');
  assert.match(r.text, /7 M-Boote/);
  assert.match(r.text, /8 Plätze für M/);
  // Auch wenn der passende Steg noch nicht leistbar ist: er ist das Ziel, mit Sparhinweis
  const s = waehleSchritt({ geld: 150, eintraege: [haken, b], bedarf: { ...leer(), weg: 8, wegGr: { M: 8 } }, stufe: null });
  assert.equal(s.ziel, 'steg:b');
  assert.match(s.text, /Noch 50 € sparen/);
});

test('Ohne passende Größe bleibt der alte Rat (meiste Plätze)', () => {
  const a = steg('a', 100, { plaetzeNeu: 2, plaetzeFuer: { S: 2, M: 0, L: 0 } });
  const c = steg('c', 150, { plaetzeNeu: 4, plaetzeFuer: { S: 4, M: 0, L: 0 } });
  const r = waehleSchritt({ geld: 500, eintraege: [a, c], bedarf: { ...leer(), weg: 4, wegGr: { L: 4 } }, stufe: null });
  assert.equal(r.ziel, 'steg:c');
  assert.match(r.text, /Zuletzt 4 Boote weitergefahren/);
});
