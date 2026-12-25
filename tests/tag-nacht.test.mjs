// W2-32 (Welle-1-Fund tagnacht F1): Nacht bei 1x länger als 4,5 s, Morgengrauen sichtbar, Morgen ohne Sprung.
// Gezeiten rechnen weiter mit der alten Abbildung (Spielregeln unverändert).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { uhrzeitAusUhr, uhrzeitGezeiten } from '../web/js/render/landschaft/zeit.js';
import { stunden } from '../web/js/features/gezeiten-regeln.js';
import { ECONOMY } from '../web/js/data/economy.js';

const TAG = ECONOMY.zeit.tagSekunden, ABEND = ECONOMY.zeit.abendSekunden;
const istNacht = (h) => h >= 21.5 || h < 4.5;

test('Nacht dauert bei 1x mindestens 12 s, Morgengrauen mindestens 8 s', () => {
  let nacht = 0, grauen = 0;
  for (let c = 0; c < TAG + ABEND; c += 0.05) {
    const h = uhrzeitAusUhr(c, TAG, ABEND);
    if (istNacht(h)) nacht += 0.05;
    if (h >= 4.5 && h < 6.5) grauen += 0.05;
  }
  assert.ok(nacht >= 12, `Nacht ${nacht.toFixed(1)} s`);
  assert.ok(grauen >= 8, `Morgengrauen ${grauen.toFixed(1)} s`);
});

test('Spätankömmling hält die Nacht in der Nacht an (rest vor dem Morgen)', () => {
  const rest = ECONOMY.spaetankoemmling.rest;
  const h = uhrzeitAusUhr(TAG + ABEND - rest, TAG, ABEND);
  assert.ok(istNacht(h), `Halt um ${h.toFixed(2)} Uhr`);
});

test('Morgen ohne Sprung: Ende des Abends = Anfang des Tages', () => {
  const ende = uhrzeitAusUhr(TAG + ABEND - 1e-6, TAG, ABEND);
  const anfang = uhrzeitAusUhr(0, TAG, ABEND);
  assert.ok(Math.abs(ende - anfang) < 1e-3, `${ende} -> ${anfang}`);
});

test('Gezeiten bleiben bei der alten Abbildung', () => {
  assert.equal(uhrzeitGezeiten(0, TAG, ABEND), 6.5);
  assert.equal(uhrzeitGezeiten(TAG, TAG, ABEND), 19);
  assert.ok(Math.abs(uhrzeitGezeiten(TAG + ABEND * 0.85, TAG, ABEND) - 22) < 1e-9);
  assert.equal(stunden(null, 2, 0), 24 + 6.5);
});
