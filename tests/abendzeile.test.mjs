// Abendzeile im Tagesabschluss (P94, web/js/ui/abendzeile.js): sammeln, zusammenzählen, Text für Zettel und Karte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { merke, kurz, saetze, ARTEN } from '../web/js/ui/abendzeile.js';

test('Abendzeile: gleiche Art wird zusammengezählt, Reihenfolge fest', () => {
  const l = [];
  merke(l, { art: 'post', name: 'Möwe' });
  merke(l, { art: 'stammgast', name: 'Albatros' });
  merke(l, { art: 'post', name: 'Kranich' });
  merke(l, { art: 'kuendigung', platz: 'A3' });
  merke(l, { art: 'unbekannt', name: 'x' });
  merke(l, null);
  assert.deepEqual(l.map((x) => x.art), ['kuendigung', 'stammgast', 'post']);
  assert.equal(l.find((x) => x.art === 'post').n, 2);
  assert.deepEqual(ARTEN.filter((a) => l.some((x) => x.art === a)), l.map((x) => x.art));
});

test('Abendzeile: gleicher Platz oder gleicher Stammgast zählt nur einmal, Post zweimal schon', () => {
  const l = [];
  merke(l, { art: 'abschied', platz: 'B2' });
  merke(l, { art: 'abschied', platz: 'B2' });
  merke(l, { art: 'stammgast', name: 'Möwe' });
  merke(l, { art: 'stammgast', name: 'Möwe' });
  merke(l, { art: 'post', name: 'Möwe' });
  merke(l, { art: 'post', name: 'Möwe' });
  assert.deepEqual(l.map((x) => [x.art, x.n]), [['abschied', 1], ['stammgast', 1], ['post', 2]]);
});

test('Abendzeile: Kurzfassung für den Zettel', () => {
  assert.equal(kurz([]), '');
  assert.equal(kurz(undefined), '');
  const l = [];
  merke(l, { art: 'post', name: 'Möwe' });
  assert.equal(kurz(l), '1 Brief');
  merke(l, { art: 'post', name: 'Kranich' });
  merke(l, { art: 'stammgast', name: 'Albatros' });
  merke(l, { art: 'anfrage', name: 'Seeschwalbe' });
  assert.equal(kurz(l), 'Anfrage Dauerplatz, neuer Stammgast, 2 Briefe');
  merke(l, { art: 'kuendigung', platz: 'A1' });
  merke(l, { art: 'kuendigung', platz: 'A2' });
  merke(l, { art: 'umbau', platz: 'C1' });
  assert.equal(kurz(l), '2 Kündigungen, Dauerlieger weg, Anfrage Dauerplatz, neuer Stammgast, 2 Briefe');
  assert.ok(kurz(l).length < 90, 'passt auf zwei Zeilen am Handy');
});

test('Abendzeile: Sätze für die Karte, Pinnwand nur bei Post und Stammgast', () => {
  const l = [];
  merke(l, { art: 'post', name: 'Möwe' });
  merke(l, { art: 'anfrage', name: 'Seeschwalbe' });
  const s = saetze(l, 'anklicken');
  assert.deepEqual(s.map((x) => [x.art, x.pinnwand]), [['anfrage', false], ['post', true]]);
  assert.equal(s[0].text, '„Seeschwalbe“ fragt nach einem Dauerplatz (freie Box anklicken)');
  assert.equal(s[1].text, 'Post von „Möwe“ an der Pinnwand');
  // Viele: Namen gekürzt, Rest gezählt
  const v = [];
  for (const n of ['A', 'B', 'C', 'D', 'E']) merke(v, { art: 'stammgast', name: n });
  for (const p of ['A1', 'A2', 'A3', 'A4']) merke(v, { art: 'kuendigung', platz: p });
  const t = saetze(v).map((x) => x.text);
  assert.equal(t[0], 'Nicht umgelegt: Dauerlieger von A1, A2, A3 und 1 weiteren kündigen zum Saisonende');
  assert.equal(t[1], '„A“, „B“, „C“ und 2 weitere werden Stammgäste');
  // Ohne Namen kein "undefined"
  const o = [];
  merke(o, { art: 'post' });
  merke(o, { art: 'stammgast' });
  for (const x of saetze(o)) assert.ok(!/undefined|null/.test(x.text), x.text);
});
