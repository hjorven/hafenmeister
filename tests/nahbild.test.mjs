// Tests für das Nahbild (P102, web/js/render/landschaft/nahbild.js) und die Bodenstruktur (bodendetail.js):
// Detailstufen je Ausschnittbreite und Grafik-Stufe, feste Verteilung je Zelle, nichts schwebt oder versinkt,
// nichts wächst auf Wasser, Wegen, Pflaster oder belegten Flächen.
// Ausführen im Repo-Ordner:  node --test tests/nahbild.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'package.json'), 'utf8')).devDependencies.three;
const THREE_URL = pathToFileURL(path.join(ROOT, 'web', 'vendor', `three-${VERSION}`, 'build', 'three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(
  `export async function resolve(s, c, next) { return s === 'three' ? { url: ${JSON.stringify(THREE_URL)}, shortCircuit: true } : next(s, c); }`,
));
globalThis.location ??= { search: '' };

const { nahbildStand, NAHBILD_STUFEN, netzAbfrage, zelleBauen, ZELLE } = await import('../web/js/render/landschaft/nahbild.js');
const { bodenArt } = await import('../web/js/render/landschaft/bodendetail.js');
const { kernNetz } = await import('../web/js/render/landschaft/terrain.js');
const { region } = await import('../web/js/render/landschaft/regionen.js');

const ERLAUBT = {
  gras: new Set(['wiese', 'gras', 'weide', 'dorf', 'deich', 'deichkrone', 'salzwiese', 'waldboden', 'schilfrand', 'duenengras', 'heide', 'duene', 'sand']),
  blumen: new Set(['wiese', 'gras', 'weide', 'deich', 'deichkrone', 'salzwiese', 'dorf', 'heide', 'waldboden']),
};
const STRIDE = 10;

test('Detailstufen: nah alles, weiter heraus dünner, ab "bis" ganz weg', () => {
  for (const [name, s] of Object.entries(NAHBILD_STUFEN)) {
    assert.deepEqual(nahbildStand(s.voll * 0.5, name), { behalten: 1, aus: 1 }, name);
    let vorher = 2;
    for (let b = s.voll; b <= s.bis * 1.2; b += 5) {
      const { behalten, aus } = nahbildStand(b, name);
      assert.ok(behalten <= vorher + 1e-9, `${name} ${b} m: behalten fällt`);
      assert.ok(aus >= 0 && aus <= 1);
      vorher = behalten;
    }
    assert.equal(nahbildStand(s.bis, name).aus, 0, `${name}: bei ${s.bis} m aus`);
  }
  // Akku zeigt am wenigsten, Schön am meisten
  assert.ok(NAHBILD_STUFEN.akku.bis < NAHBILD_STUFEN.ausgewogen.bis && NAHBILD_STUFEN.ausgewogen.bis < NAHBILD_STUFEN.schoen.bis);
  assert.ok(NAHBILD_STUFEN.akku.gras < NAHBILD_STUFEN.ausgewogen.gras && NAHBILD_STUFEN.ausgewogen.gras < NAHBILD_STUFEN.schoen.gras);
});

test('Bodenart: Wiese, Sand, Feld und Pflaster bekommen je ein Gewicht, Wege und Fels keins', () => {
  assert.deepEqual(bodenArt('wiese'), [1, 0, 0, 0]);
  assert.deepEqual(bodenArt('watt'), [0, 1, 0, 0]);
  assert.deepEqual(bodenArt('raps'), [0, 0, 1, 0]);
  assert.deepEqual(bodenArt('pflaster'), [0, 0, 0, 1]);
  assert.deepEqual(bodenArt('weg'), [0, 0, 0, 0]);
  assert.deepEqual(bodenArt('fels'), [0, 0, 0, 0]);
});

for (const reg of ['ostsee', 'nordsee']) {
  test(`${reg}: Gras, Blumen und Steine sitzen auf dem gezeichneten Netz, nur auf passendem Boden, fest je Zelle`, () => {
    const netz = kernNetz(region(reg), 1, 'niedrig');
    assert.ok(netz.attributes.bodenArt, 'Netz hat Bodenart je Ecke');
    const abfrage = netzAbfrage(netz);
    let gras = 0, blumen = 0, steine = 0;
    for (let cj = -2; cj <= 12; cj++) {
      for (let ci = -14; ci <= 4; ci++) {
        const a = zelleBauen(ci, cj, { abfrage, jahreszeit: 'sommer' });
        const b = zelleBauen(ci, cj, { abfrage, jahreszeit: 'sommer' });
        assert.deepEqual(a, b, 'gleiche Zelle, gleiche Dinge');
        for (const [art, d] of Object.entries(a)) {
          for (let o = 0; o < d.length; o += STRIDE) {
            const x = d[o], y = d[o + 1], z = d[o + 2];
            assert.ok(x >= ci * ZELLE && x < (ci + 1) * ZELLE && z >= cj * ZELLE && z < (cj + 1) * ZELLE, 'in der eigenen Zelle');
            const p = abfrage(x, z);
            assert.ok(p, 'auf dem Netz');
            assert.ok(Math.abs(p.h - y) < 1e-4, `Höhe wie das Netz (${y} gegen ${p.h})`);
            assert.ok(y >= 0.12, 'nicht im Wasser');
            if (ERLAUBT[art]) assert.ok(ERLAUBT[art].has(p.typ), `${art} auf ${p.typ}`);
            assert.ok(d[o + 9] >= 0 && d[o + 9] < 1, 'Rang 0..1');
          }
        }
        gras += a.gras.length / STRIDE; blumen += a.blumen.length / STRIDE; steine += a.steine.length / STRIDE;
      }
    }
    assert.ok(gras > 3000, `genug Gras hinter dem Hafen (${gras})`);
    assert.ok(blumen > 50, `Blumen im Sommer (${blumen})`);
    assert.ok(steine > 5, `ein paar Steine (${steine})`);
    netz.dispose();
  });
}

test('Winter: keine Blumen; belegte Flächen bleiben frei', () => {
  const netz = kernNetz(region('ostsee'), 1, 'niedrig');
  const abfrage = netzAbfrage(netz);
  let blumen = 0, gras = 0;
  for (let ci = -8; ci <= 0; ci++) {
    const w = zelleBauen(ci, 4, { abfrage, jahreszeit: 'winter' });
    blumen += w.blumen.length;
    const frei = (x) => x > (ci + 0.5) * ZELLE;   // linke Hälfte jeder Zelle belegt
    const d = zelleBauen(ci, 4, { abfrage, jahreszeit: 'sommer', frei }).gras;
    for (let o = 0; o < d.length; o += STRIDE) assert.ok(d[o] > (ci + 0.5) * ZELLE, 'nichts auf belegter Fläche');
    gras += d.length;
  }
  assert.equal(blumen, 0);
  assert.ok(gras > 0);
  netz.dispose();
});
