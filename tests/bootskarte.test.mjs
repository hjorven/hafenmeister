// Bootskarte und Statuszeile (W2-21): Geld kurz am Handy, Frist der Leitstelle nur, wenn sie stimmt, Lohnzeile in zwei Teilen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geldKurz, sonderfallFrist, zahltText, zahltTeile } from '../web/js/ui/hud.js';
import { RULES } from '../web/js/data/rules.js';

test('geldKurz: unter einer Million voll, darüber kurz und abgerundet', () => {
  assert.equal(geldKurz(4800), '4.800 €');
  assert.equal(geldKurz(999999), '999.999 €');
  assert.equal(geldKurz(1000000), '1,0 Mio. €');
  assert.equal(geldKurz(1299999), '1,2 Mio. €');
  assert.equal(geldKurz(9999999), '9,9 Mio. €');
  assert.equal(geldKurz(12345678), '12 Mio. €');
  assert.equal(geldKurz(-2500000), '−2,5 Mio. €');
});

test('sonderfallFrist: 25 s nur, wenn Boote überhaupt selbst einfahren', () => {
  const rules = RULES;
  const sek = rules.office.special.selfEnterAfter;
  assert.ok(sek > 0, 'Leitstelle hat eine Frist');
  assert.equal(sonderfallFrist(rules), sek);
  // Einstellung "Nie" (ui/einstellungen.js) setzt queue.selfEnterAfter auf null: regeln/ankuenfte.js selfEnter bricht ab
  assert.equal(sonderfallFrist({ ...rules, queue: { ...rules.queue, selfEnterAfter: null } }), null);
  assert.equal(sonderfallFrist({ ...rules, office: { ...rules.office, special: {} } }), null);
  assert.equal(sonderfallFrist(null), null);
});

test('zahltTeile: Betrag und Trinkgeld getrennt, zahltText bleibt gleich', () => {
  assert.deepEqual(zahltTeile(8, null, false, 0, true), ['Zahlt beim Anlegen etwa 8 € für den kurzen Halt.', 'Holst du die Münze selbst, gibt es Trinkgeld dazu.']);
  assert.deepEqual(zahltTeile(60, 70, false, 3, false), ['Zahlt beim Anlegen etwa 180 € für 3 Nächte (je 60 €), am Wunschplatz 210 €.', '']);
  assert.equal(zahltText(12, null, false, 1, true), 'Zahlt beim Anlegen etwa 12 € für eine Nacht. Holst du die Münze selbst, gibt es Trinkgeld dazu.');
  assert.equal(zahltText(12, 12, true, 1, false), 'Zahlt beim Anlegen 12 € für eine Nacht.');
});
