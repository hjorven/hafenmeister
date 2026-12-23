// Wochenhafen (P42, F42, data/wochenhafen.js, docs/wochenhafen.md): fester Hafen je Kalenderwoche, 30 Spieltage,
// danach ein festes Ergebnis für die Ergebniskarte.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState, deserialize, serialize } from '../web/js/state.js';
import { echterHafen } from './regeln.mjs';
import {
  WOCHE_TAGE, WOCHEN_REGELN, isoWoche, wochenWelt, wochenhafenVon, wochenhafenSetzen, wocheAbschliessen, kennzahlen, wochenTag,
} from '../web/js/data/wochenhafen.js';
import { codeAus, codeLesen, weltSetzen } from '../web/js/data/hafencode.js';
import { regelnSetzen, regelnVon } from '../web/js/data/herausforderungen.js';
import { REVIERE } from '../web/js/data/regions.js';

test('ISO-Kalenderwoche stimmt auch an Jahresgrenzen', () => {
  const faelle = [
    ['2026-11-28', 2026, 48], ['2026-01-01', 2026, 1], ['2027-01-01', 2026, 53], ['2024-12-30', 2025, 1],
    ['2021-01-03', 2020, 53], ['2026-06-15', 2026, 25], ['2026-12-31', 2026, 53], ['2028-01-02', 2027, 52],
  ];
  for (const [iso, jahr, woche] of faelle) {
    const [y, m, d] = iso.split('-').map(Number);
    assert.deepEqual(isoWoche(new Date(y, m - 1, d, 12)), { jahr, woche }, iso);
  }
});

test('Gleiche Woche, gleicher Hafen; andere Woche, anderer Hafen; alles gültig für den Hafen-Code', () => {
  const a = wochenWelt(2026, 48);
  assert.deepEqual(wochenWelt(2026, 48), a, 'auf jedem Gerät gleich');
  const seeds = new Set();
  for (let w = 1; w <= 53; w++) {
    const h = wochenWelt(2026, w);
    seeds.add(h.seed);
    assert.equal(h.revier, 'ostsee');
    assert.ok((REVIERE.ostsee.kuesten ?? [h.form]).includes(h.form) || REVIERE.ostsee.kuesten == null);
    assert.ok(h.stegbild >= 1 && h.stegbild <= 12);
    assert.deepEqual(h.regeln, WOCHEN_REGELN[w % WOCHEN_REGELN.length]);
    const r = codeLesen(codeAus({ ...h, stufe: 1, ausbau: null, deko: [] }));
    assert.equal(r.ok, true, `KW ${w}: ${r.text}`);
    assert.equal(r.hafen.seed, h.seed);
  }
  assert.ok(seeds.size >= 50, 'jede Woche ein anderer Startwert');
  assert.notDeepEqual(wochenWelt(2027, 48), a, 'nächstes Jahr ein anderer Hafen');
  for (const [j, w] of [[2026, 0], [2026, 54], [1999, 10], [2026, 1.5], ['2026', 4]]) assert.throws(() => wochenWelt(j, w));
});

test('30 Spieltage: Ergebnis erst nach dem letzten Tag, nur einmal, übersteht Speichern und Laden', () => {
  const ctx = echterHafen();
  const w = wochenWelt(2026, 49);
  const s = weltSetzen(createState({ seed: w.seed }), w);
  regelnSetzen(s, w.regeln);
  wochenhafenSetzen(s, 2026, 49);
  assert.deepEqual(regelnVon(s), ['segler']);
  let ende = null;
  for (let d = 0; d < WOCHE_TAGE + 2; d++) {
    for (const e of sim.runDay(s, ctx)) {
      if (e.type !== 'dayEnd') continue;
      const r = wocheAbschliessen(s, e.day, sim.reputation(s));
      if (r) { assert.equal(ende, null, 'nur einmal'); ende = { r, tag: e.day }; }
    }
    if (s.day <= WOCHE_TAGE) assert.equal(wochenhafenVon(s).ergebnis, null, `vor Tag ${WOCHE_TAGE} kein Ergebnis`);
  }
  assert.equal(ende.tag, WOCHE_TAGE);
  assert.equal(ende.r.tag, WOCHE_TAGE);
  assert.ok(ende.r.einnahmen > 0, 'es wurde etwas verdient');
  assert.ok(ende.r.gaeste > 0);
  const fest = { ...wochenhafenVon(s).ergebnis };
  // Weiterspielen ändert das Ergebnis nicht
  sim.runDay(s, ctx);
  assert.equal(wocheAbschliessen(s, s.day - 1, 5), null);
  assert.deepEqual(wochenhafenVon(s).ergebnis, fest);
  const g = deserialize(serialize(s));
  assert.deepEqual(wochenhafenVon(g).ergebnis, fest);
  assert.equal(wochenTag(g), WOCHE_TAGE);
});

test('Wochenhafen ist für alle gleich: Einführung immer aus (Welle 1, kreativ C6)', () => {
  const s = createState({ seed: 1 });
  s.modules = { einstieg: { fertig: false, erledigt: [] } };
  wochenhafenSetzen(s, 2026, 24);
  assert.deepEqual(s.modules.einstieg, { fertig: true, erledigt: [] });
});

test('Präparierte Wochenhafen-Daten fallen weg oder werden begrenzt', () => {
  const s = createState();
  for (const kaputt of [null, 'x', [], { jahr: 2026 }, { jahr: 2026, woche: 60 }, { jahr: '2026', woche: 3 }]) {
    s.modules.wochenhafen = kaputt;
    assert.equal(wochenhafenVon(s), null);
  }
  s.modules.wochenhafen = { jahr: 2026, woche: 5, ergebnis: { einnahmen: 'viel', gaeste: -4, ruf: 99, stufe: 1e9, tag: NaN } };
  const w = wochenhafenVon(s);
  assert.equal(w.ergebnis.einnahmen, 0);
  assert.equal(w.ergebnis.gaeste, 0);
  assert.equal(w.ergebnis.ruf, 5);
  assert.equal(w.ergebnis.stufe, 20);
  assert.equal(w.ergebnis.tag, 0);
  assert.equal(kennzahlen(null).stufe, 1);
});
