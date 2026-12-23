// Kartenprüfung Küste 1 bis 3 (29.11.2026): Der Hafenort hängt über Land am Festland. Liegt hinter ihm Wasser
// (Lagune, Flussarm), führt ein Damm mit Straße zum Festland (natur.js landweg); hinter einem Flussarm gibt es
// keinen Damm, solche Landschaften nimmt ein neues Spiel nicht (seedTauglich).
import test from 'node:test';
import assert from 'node:assert/strict';
import { formSetzen, natur, seedTauglich } from '../web/js/render/landschaft/formen.js';

/**
 * Hängt (0, -88) über Land (Landigkeit > 4) mit dem Südrand y -560 zusammen? Brücken der Landstraße (W2-05,
 * natur.js strassenLauf) zählen als Land: Unter ihnen fließt Wasser, über sie geht der Weg.
 */
function amFestland(N) {
  const S = 6, X0 = -900, X1 = 900, Y0 = -560, Y1 = 200;
  const W = Math.round((X1 - X0) / S) + 1, H = Math.round((Y1 - Y0) / S) + 1;
  const bruecke = (x, y) => Math.abs(y + 88) <= 6 && (N.strasse?.bruecken ?? []).some(([a, b]) => x >= a - 4 && x <= b + 4);
  const land = (i, j) => N.landig(X0 + i * S, Y0 + j * S) > 4 || bruecke(X0 + i * S, Y0 + j * S);
  const gesehen = new Uint8Array(W * H);
  const i0 = Math.round((0 - X0) / S), j0 = Math.round((-88 - Y0) / S);
  const stapel = [[i0, j0]]; gesehen[j0 * W + i0] = 1;
  while (stapel.length) {
    const [i, j] = stapel.pop();
    if (j === 0) return true;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (a < 0 || b < 0 || a >= W || b >= H || gesehen[b * W + a] || !land(a, b)) continue;
      gesehen[b * W + a] = 1; stapel.push([a, b]);
    }
  }
  return false;
}

test('Küste 1 Seed 5: Damm vom Hafenort zum Festland, ganz an Land', () => {
  formSetzen(1, 5);
  const N = natur();
  assert.ok(N.landweg, 'Landweg fehlt');
  const [[x0, y0], [x1, y1]] = N.landweg.punkte;
  for (let t = 0; t <= 1; t += 0.02) assert.ok(N.landig(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t) > 0, `Damm bei t ${t.toFixed(2)} im Wasser`);
  assert.ok(amFestland(N), 'Hafenort nicht am Festland');
});

test('Flussarm hinter dem Ort: kein Damm, neues Spiel nimmt den Seed nicht', () => {
  for (const seed of [21, 24]) {
    formSetzen(3, seed);
    assert.equal(natur().landweg, null);
    assert.equal(natur().ohneLandweg, true);
    assert.equal(seedTauglich(3, seed), false);
  }
});

test('Inselhafen bleibt eine Insel', () => {
  formSetzen(10, 1);
  assert.equal(natur().landweg, null);
  assert.equal(natur().ohneLandweg, false);
});

test('Küsten 1 bis 9: Hafenort hängt am Festland (Seeds 1 bis 8)', () => {
  for (let k = 1; k <= 9; k++) for (let seed = 1; seed <= 8; seed++) {
    formSetzen(k, seed);
    const N = natur();
    if (N.ohneLandweg) continue;
    assert.ok(amFestland(N), `Küste ${k} Seed ${seed}: Hafenort auf einer Insel`);
  }
});
