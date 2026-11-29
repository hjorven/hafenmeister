// Herausforderungen mit Seed (P42, F21, data/herausforderungen.js, docs/herausforderungen.md): Sonderregeln
// beim Gründen, fest im Spielstand, wirken in den Spielregeln, reisen im Hafen-Code mit, Erfolge sind markiert.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState, deserialize, serialize } from '../web/js/state.js';
import { echterHafen, RULES } from './regeln.mjs';
import {
  REGELN, regelnSauber, regelnVon, regelAn, regelnSetzen, regelnMaske, regelnAusMaske, regelModifikator, istHerausforderung, herausforderungState,
} from '../web/js/data/herausforderungen.js';
import { codeVonStand, codeLesen, codeAus, hafenAusStand } from '../web/js/data/hafencode.js';
import { pruefen, erfolgeState } from '../web/js/features/erfolge-daten.js';

const mit = (regeln, seed = 11) => { const s = createState({ seed }); regelnSetzen(s, regeln); return s; };

test('Regeln: nur bekannte, ohne doppelte, feste Reihenfolge; fremde Daten schaden nicht', () => {
  assert.deepEqual(regelnSauber(['doppelt', 'segler', 'segler', 'gibtsnicht', 7, null, '__proto__']), ['segler', 'doppelt']);
  assert.deepEqual(regelnSauber('segler'), []);
  for (const kaputt of [null, 3, 'x', [], { regeln: 'segler' }, { regeln: [{}] }]) {
    const s = createState();
    s.modules.herausforderung = kaputt;
    assert.deepEqual(regelnVon(s), []);
    assert.equal(istHerausforderung(s), false);
    herausforderungState(s);
    assert.equal('herausforderung' in s.modules, false, 'kaputtes Modul fällt weg');
  }
  assert.equal(regelnVon(undefined).length, 0);
  // Bitmaske für den Code
  for (let m = 0; m < 2 ** REGELN.length; m++) assert.equal(regelnMaske(regelnAusMaske(m)), m);
  assert.equal(regelnAusMaske(2 ** REGELN.length), null, 'unbekanntes Bit');
  assert.equal(regelnAusMaske(-1), null);
});

test('Nur Segler: keine Motorboote als Gäste, auch in Stufe 1 kommen Boote (Ruderer, Paddler)', () => {
  const ctx = echterHafen();
  for (const stufe of [1, 2, 3, 4, 5, 6]) {
    const s = mit(['segler']);
    if (stufe > 1) sim.applyTestStage(s, ctx, stufe);
    const typen = sim.eligibleTypes(s, ctx);
    assert.ok(typen.length > 0, `Stufe ${stufe}: es kommt noch jemand`);
    assert.ok(typen.every((t) => !t.motor), `Stufe ${stufe}: kein Motorboot`);
    const normal = createState({ seed: 11 });
    if (stufe > 1) sim.applyTestStage(normal, ctx, stufe);
    assert.ok(sim.eligibleTypes(normal, ctx).some((t) => t.motor), 'ohne Regel gibt es Motorboote');
    for (let i = 0; i < 200; i++) {
      const b = sim.rollBoat(s, ctx);
      if (b) assert.equal(b.motor, false, `${b.typeId} hat Motor`);
    }
  }
  // Eine Woche spielen: Gäste kommen, keiner mit Motor
  const ctx2 = echterHafen();
  const s = mit(['segler'], 5);
  const typen = new Set();
  for (let d = 0; d < 7; d++) for (const e of sim.runDay(s, ctx2)) if (e.type === 'arrived' || e.type === 'boatArrived') typen.add(s.boats[e.boatId]?.typeId);
  for (const b of Object.values(s.boats)) if (!b.stationed) assert.equal(b.motor, false, b.typeId);
  assert.ok(s.guests + Object.keys(s.boats).length > 0, 'es kamen Gäste');
});

test('Doppelte Ankünfte: doppelt so viele erwartete Boote, mehr Gäste in einer Woche', () => {
  const ctx = echterHafen();
  const a = createState({ seed: 3 });
  const b = mit(['doppelt'], 3);
  assert.equal(sim.arrivalRate(b, ctx), sim.arrivalRate(a, ctx) * 2);
  assert.equal(regelModifikator(b).arrivalFactor, 2);
  let na = 0, nb = 0;
  for (let d = 0; d < 6; d++) {
    sim.runDay(a, ctx); sim.runDay(b, ctx);
  }
  na = a.guests + a.stats.turnedAway; nb = b.guests + b.stats.turnedAway;
  assert.ok(nb > na * 1.4, `doppelt ${nb} gegen ${na}`);
});

test('Ohne Hafenbüro: lässt sich in keiner Stufe bauen, Geld bleibt', () => {
  const ctx = echterHafen();
  const s = mit(['ohneBuero']);
  sim.applyTestStage(s, ctx, 6);
  s.money = 1e7;
  const r = sim.upgradeOffice(s, ctx);
  assert.deepEqual(r, { ok: false, reason: 'herausforderung' });
  assert.equal(s.office, 0);
  assert.equal(s.money, 1e7);
  const n = createState(); sim.applyTestStage(n, ctx, 6); n.money = 1e7;
  assert.equal(sim.upgradeOffice(n, ctx).ok, true, 'ohne Regel geht es');
  assert.equal(regelModifikator(s), null, 'wirkt nicht auf die Boote');
  // Ausbaustufen gehen weiter ohne Büro (kein Stufenziel verlangt es)
  const t = mit(['ohneBuero']);
  sim.applyTestStage(t, ctx, 2);
  t.guests = 1e5; t.stageGuests = 1e5; t.money = 1e9; t.ratings = Array(50).fill(5);
  delete t.testmodus;
  assert.equal(sim.advanceStage(t, ctx).ok, true);
});

test('Spielstand: Regeln bleiben nach Speichern und Laden, alte Stände sind normale Häfen', () => {
  const s = mit(['segler', 'doppelt']);
  const g = deserialize(serialize(s));
  assert.deepEqual(regelnVon(g), ['segler', 'doppelt']);
  assert.equal(regelAn(g, 'ohneBuero'), false);
  const alt = deserialize(serialize(createState()));
  assert.equal(istHerausforderung(alt), false);
});

test('Hafen-Code trägt die Herausforderung: gleiche Welt, gleiche Regeln', () => {
  const s = mit(['ohneBuero', 'doppelt'], 99);
  s.modules.gelaende = { nr: 3, seed: 42 };
  const code = codeVonStand(s);
  const r = codeLesen(code);
  assert.equal(r.ok, true, r.text);
  assert.deepEqual(r.hafen.regeln, ['ohneBuero', 'doppelt']);
  assert.equal(codeAus(r.hafen), code);
  assert.deepEqual(codeLesen(codeVonStand(createState())).hafen.regeln, []);
  // Präpariert: Teil "Regeln" gesetzt, aber leer
  const h = hafenAusStand(s);
  const leer = codeAus({ ...h, regeln: [] });
  assert.equal(codeLesen(leer).hafen.regeln.length, 0);
});

test('Erfolge in einem Hafen mit Sonderregeln sind als Herausforderung markiert', () => {
  const s = mit(['segler']);
  s.money = 1e6;
  s.stats.totalIncome = 1e6;
  const neu = pruefen(s, {});
  assert.ok(neu.length > 0, 'mindestens ein Erfolg');
  const m = erfolgeState(s);
  for (const e of neu) assert.deepEqual(m.erreicht[e.id].h, ['segler']);
  const n = createState();
  n.money = 1e6; n.stats.totalIncome = 1e6;
  for (const e of pruefen(n, {})) assert.equal(erfolgeState(n).erreicht[e.id].h, undefined);
  assert.ok(RULES.maxStage >= 6);
});
