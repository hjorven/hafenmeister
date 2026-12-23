// P69 "Bedienung großer Häfen": Stegschilder und Rundgang über die Zeiger am Bildrand.
// Reine Rechnungen aus ui/stegschilder.js und ui/hafenzeichen.js, dazu echte Hafendaten und Regeln.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../web/js/state.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import * as sim from '../web/js/sim.js';
import { stegKurz, stegeZusammenfassen, freiJeSteg, breiteFuer } from '../web/js/ui/stegschilder.js';
import { rundgangReihe, naechstesImRundgang } from '../web/js/ui/hafenzeichen.js';

const rules = sim.rulesFromEconomy(ECONOMY);
const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules });

test('Kurzname: Kai heißt Kai, sonst das Kürzel', () => {
  assert.equal(stegKurz('K'), 'Kai');
  assert.equal(stegKurz('B'), 'B');
  assert.equal(stegKurz('CS'), 'CS');
});

test('Stege zusammenfassen: Linien eines Stegs werden eins, Wurzel am Ufer (kleinstes y)', () => {
  const r = stegeZusammenfassen([
    { steg: 'B', punkte: [[-55, 2], [-55, 84]] },
    { steg: 'B', punkte: [[-74, 84], [-36, 84]] },
    { steg: null, punkte: [[149, 6], [149, 24]] },
    { steg: 'A', punkte: [[-105, 2], [-110, 40]] },
    { steg: 'C', punkte: [] },
  ]);
  assert.deepEqual(r.map((e) => e.steg), ['A', 'B']);
  const b = r[1];
  assert.deepEqual(b.wurzel, [-55, 2]);
  assert.deepEqual(b.rahmen, { minX: -74, maxX: -36, minY: 2, maxY: 84 });
  assert.deepEqual(stegeZusammenfassen(null), []);
});

test('Stege aller Stufen und Stegbilder: jede Wurzel liegt am Ufer, jedes Kürzel hat einen Namen', () => {
  for (const [n, stufe] of Object.entries(HAFEN.stufen)) {
    const r = stegeZusammenfassen(stufe.stege);
    assert.ok(r.length >= 1, `Stufe ${n} hat Stege`);
    for (const e of r) {
      assert.ok(HAFEN.stege[e.steg], `Stufe ${n}: Name für ${e.steg}`);
      assert.ok(e.wurzel[1] <= e.rahmen.minY + 1e-9);
      assert.ok(e.rahmen.maxY >= e.rahmen.minY && e.rahmen.maxX >= e.rahmen.minX);
    }
    assert.equal(new Set(r.map((e) => e.steg)).size, r.length, `Stufe ${n}: jeder Steg nur einmal`);
  }
});

test('Freie Plätze je Steg: frei zählt, fest vergebene Plätze zählen nicht als Gastplatz', () => {
  const plaetze = [{ id: 'A1', jetty: 'A' }, { id: 'A2', jetty: 'A' }, { id: 'A3', jetty: 'A' }, { id: 'S1', jetty: 'SK' }, { id: 'X', jetty: null }, { id: 'B1', jetty: 'B' }];
  const z = { A1: 'frei', A2: 'belegt', A3: 'ausflug', S1: 'reserviert', B1: 'aus' };
  const r = freiJeSteg(plaetze, (id) => z[id]);
  assert.deepEqual(r.A, { frei: 1, gast: 3, fest: 0 });
  assert.deepEqual(r.SK, { frei: 0, gast: 1 - 1, fest: 0 });
  assert.equal(r.B, undefined);
});

test('Freie Plätze im echten Spiel: Stufe 3 leer = alle Gastplätze frei, ein Boot fest = einer weniger', () => {
  const s = sim.applyTestStage(createState({ seed: 3, rules }), ctx, 3);
  for (const [pid, bid] of Object.entries(s.berths)) if (!s.boats[bid]?.stationed) delete s.berths[pid];
  s.leaving = {};
  const verf = sim.availableBerths(s, ctx);
  const zustand = (id) => sim.berthState(s, ctx, id);
  const vorher = freiJeSteg(verf, zustand);
  assert.ok(Object.keys(vorher).length >= 3, 'mehrere Stege');
  const a = verf.find((b) => b.jetty === 'A' && zustand(b.id) === 'frei');
  assert.ok(a, 'freier Platz an Steg A');
  s.boats[999] = { id: 999, status: 'moored', size: 'S', length: 5, beam: 2, draft: 0.5, stationed: false };
  s.berths[a.id] = 999;
  const nachher = freiJeSteg(verf, zustand);
  assert.equal(nachher.A.frei, vorher.A.frei - 1);
  assert.equal(nachher.A.gast, vorher.A.gast);
});

test('Breite für den ganzen Steg: passt quer und im Bild nach oben hinein', () => {
  const quer = breiteFuer(20, 60, 16 / 9, Math.PI / 2, 1);
  const hoch = breiteFuer(20, 60, 9 / 19.5, Math.PI / 2, 1);
  assert.ok(Math.abs(quer - 60 * 16 / 9) < 1e-9);
  assert.ok(Math.abs(hoch - 60 * 9 / 19.5) < 1e-9);
  assert.equal(breiteFuer(40, 10, 9 / 19.5, Math.PI / 2, 1), 40, 'breiter Steg: Breite entscheidet');
  assert.ok(breiteFuer(50, 10, 1, 0.9) > 50, 'mit Rand');
  // ganz flache Neigung: nie unter 35 % der Tiefe
  assert.ok(breiteFuer(1, 100, 1, 0.01, 1) >= 35 - 1e-9);
});

test('Rundgang: eiligstes zuerst, gleich eilige in Ankunftsreihenfolge', () => {
  assert.deepEqual(rundgangReihe([{ id: 1, anteil: 0.8 }, { id: 2, anteil: 0.2 }, { id: 3, anteil: 0.8 }, { id: 4, anteil: 0.5 }]), [2, 4, 1, 3]);
  assert.deepEqual(rundgangReihe([]), []);
});

test('Rundgang: nächstes Boot reihum, angelegte Boote fallen heraus', () => {
  const r = [2, 4, 1, 3];
  assert.equal(naechstesImRundgang(r, 2), 4);
  assert.equal(naechstesImRundgang(r, 3), 2, 'nach dem letzten wieder das erste');
  // 4 hat inzwischen angelegt: weiter mit dem eiligsten, das noch nicht dran war
  assert.equal(naechstesImRundgang([2, 1, 3], 4, [2, 4]), 1);
  assert.equal(naechstesImRundgang([2], 4, [2, 4]), 2, 'alle besucht: wieder vorn');
  assert.equal(naechstesImRundgang([], 4), null);
  assert.equal(naechstesImRundgang([7], 7), 7, 'ein einziges Boot bleibt das Ziel');
});
