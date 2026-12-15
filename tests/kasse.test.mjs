// Kasse zum Anfassen (Paket P97, docs/kasse.md): Regeln ohne Browser.
// Das Bild (render/kasse.js) prüft tests/specs/kasse.spec.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KASSE, kassenArt, fuellung, muenzenFuer, bauMuenzenFuer, figurenFuer, flugDauer, flugPunkt } from '../web/js/render/kasse-regeln.js';

test('Art der Kasse folgt dem Gebäude', () => {
  assert.equal(kassenArt(null), 'dose');
  assert.equal(kassenArt(undefined), 'dose');
  assert.equal(kassenArt('hafenmeister'), 'kassette');
  assert.equal(kassenArt('hafenbuero'), 'tresor');
  assert.equal(kassenArt('unbekannt'), 'dose');
});

test('Füllung: leer, Wurzel bis voll, Überlauf höchstens 1,25, Sparziel gerade, Kreativ voll', () => {
  assert.equal(fuellung(0, 'dose'), 0);
  assert.equal(fuellung(-50, 'dose'), 0);
  assert.equal(fuellung(NaN, 'dose'), 0);
  assert.equal(fuellung(KASSE.fasst.dose / 4, 'dose'), 0.5);
  assert.equal(fuellung(KASSE.fasst.dose, 'dose'), 1);
  assert.equal(fuellung(KASSE.fasst.dose * 2, 'dose'), 1.25);
  assert.equal(fuellung(KASSE.fasst.dose * 100, 'dose'), 1.25);
  assert.equal(fuellung(KASSE.fasst.kassette / 4, 'kassette'), 0.5);
  assert.equal(fuellung(KASSE.fasst.tresor / 4, 'tresor'), 0.5);
  assert.equal(fuellung(100, 'unbekannt'), fuellung(100, 'dose'));
  // Sparziel: wie der Balken am Geld, nicht mit Wurzel
  assert.equal(fuellung(250, 'tresor', { sparziel: 1000 }), 0.25);
  assert.equal(fuellung(1000, 'tresor', { sparziel: 1000 }), 1);
  assert.equal(fuellung(0, 'dose', { kreativ: true }), 1);
  // steigt mit dem Geld, nie fallend
  let vor = -1;
  for (let g = 0; g <= KASSE.fasst.dose * 3; g += 25) { const f = fuellung(g, 'dose'); assert.ok(f >= vor, `bei ${g} €`); vor = f; }
});

test('Münzen je Einnahme und je Bau', () => {
  assert.equal(muenzenFuer(0), 0);
  assert.equal(muenzenFuer(-5), 0);
  assert.equal(muenzenFuer(3), 1);
  assert.equal(muenzenFuer(16), 2);
  assert.equal(muenzenFuer(1e9), KASSE.muenzenMax);
  let vor = 0;
  for (let b = 1; b < 5000; b += 7) { const n = muenzenFuer(b); assert.ok(n >= vor && n >= 1 && n <= KASSE.muenzenMax); vor = n; }
  assert.equal(bauMuenzenFuer(0), 0);
  assert.equal(bauMuenzenFuer(35), 3);
  assert.equal(bauMuenzenFuer(260000), KASSE.bauMuenzenMax);
});

test('Figuren: eine je fünf Gäste, höchstens figurenMax', () => {
  assert.equal(figurenFuer(0), 0);
  assert.equal(figurenFuer(4), 0);
  assert.equal(figurenFuer(5), 1);
  assert.equal(figurenFuer(14), 2);
  assert.equal(figurenFuer(10000), KASSE.figurenMax);
  assert.equal(figurenFuer(undefined), 0);
});

test('Flug: Dauer wächst mit der Strecke, Bogen beginnt und endet am Ziel', () => {
  assert.equal(flugDauer(0), KASSE.flugMin);
  assert.equal(flugDauer(1e6), KASSE.flugMax);
  assert.ok(flugDauer(50) > flugDauer(10));
  const a = { x: 0, y: 2, z: 0 }, b = { x: 60, y: 1, z: -30 };
  assert.deepEqual(flugPunkt(a, b, 0), { x: 0, y: 2, z: 0 });
  const e = flugPunkt(a, b, 1);
  assert.ok(Math.abs(e.x - 60) < 1e-9 && Math.abs(e.y - 1) < 1e-9 && Math.abs(e.z + 30) < 1e-9);
  const m = flugPunkt(a, b, 0.5);
  assert.ok(m.y > 1.5 + 3, 'in der Mitte liegt der Bogen über beiden Enden');
  // ausserhalb 0..1 bleibt der Punkt am Ende
  assert.deepEqual(flugPunkt(a, b, -1), flugPunkt(a, b, 0));
});
