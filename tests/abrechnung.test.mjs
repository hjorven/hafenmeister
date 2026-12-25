// Abrechnung als Belohnung (W2-38, docs/tagesabschluss.md, docs/klemmbrett.md): reine Rechnungen ohne Browser.
// Takt der Musik für die Münzklicks, Stufen des Münzsäckchens im Kassieren-Knopf, Flugbahn des Klemmbretts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { musikRaster } from '../web/js/ui/tagesabschluss.js';
import { saeckchenStufe, SAECKCHEN } from '../web/js/ui/hud.js';
import { flugLage, flugDauerPx, KLEMMBRETT } from '../web/js/ui/klemmbrett.js';
import { PIXEL } from '../web/js/ui/pixel-symbole.js';

const musik = (jetzt, naechster, e, extra = {}) => ({
  ctx: { currentTime: jetzt },
  settings: { stumm: false },
  _mus: { stueck: { takte: [{ e }], e }, idx: 1, naechster },
  ...extra,
});

test('musikRaster: ohne Musik gleichmäßig 0,2 s, sofort', () => {
  assert.deepEqual(musikRaster(null), { erst: 0, schritt: 0.2 });
  assert.deepEqual(musikRaster({ ctx: { currentTime: 3 }, _mus: { stueck: null } }), { erst: 0, schritt: 0.2 });
  // stumm: kein Takt zu hören, also kein Raster
  assert.deepEqual(musikRaster(musik(10, 10.3, 0.2, { settings: { stumm: true } })), { erst: 0, schritt: 0.2 });
  // kaputte Werte werfen nicht
  assert.deepEqual(musikRaster({ ctx: { currentTime: NaN }, _mus: { stueck: {}, naechster: 1 } }), { erst: 0, schritt: 0.2 });
});

test('musikRaster: Klicks liegen auf den Achteln der Musik', () => {
  // Takt beginnt bei 10,3 s, Achtel 0,2 s: Schläge bei 10,1 / 10,3 / ...; jetzt 10,05 -> nächster in 0,05 s
  const r = musikRaster(musik(10.05, 10.3, 0.2));
  assert.ok(Math.abs(r.erst - 0.05) < 1e-9, `erst ${r.erst}`);
  assert.equal(r.schritt, 0.2);
  // Jeder Klick liegt auf dem Raster der Musik
  for (let i = 0; i < 6; i++) {
    const t = 10.05 + r.erst + i * r.schritt;
    const rest = Math.abs(((t - 10.3) / 0.2) - Math.round((t - 10.3) / 0.2));
    assert.ok(rest < 1e-6, `Klick ${i} bei ${t} nicht im Takt`);
  }
  // schnelles Stück (Achtel 0,1 s): jeder zweite Achtel, nie schneller als 0,14 s
  assert.ok(Math.abs(musikRaster(musik(5, 5.5, 0.1)).schritt - 0.2) < 1e-9);
  // sehr langsames Stück: zu träge für Münzklicks, dann gleichmäßig
  assert.deepEqual(musikRaster(musik(5, 5.5, 0.4)), { erst: 0, schritt: 0.2 });
  // erst liegt immer in [0, e)
  for (const jetzt of [0, 0.01, 3.33, 7.99, 12.5]) {
    const x = musikRaster(musik(jetzt, 8, 0.17));
    assert.ok(x.erst >= 0 && x.erst < 0.17 + 1e-9, `erst ${x.erst} bei ${jetzt}`);
  }
});

test('Münzsäckchen: drei Stufen, Grenzen wachsen mit dem üblichen Tagesliegegeld', () => {
  assert.equal(saeckchenStufe(0), 1);
  assert.equal(saeckchenStufe(199), 1);
  assert.equal(saeckchenStufe(200), 2);
  assert.equal(saeckchenStufe(799), 2);
  assert.equal(saeckchenStufe(800), 3);
  // kleiner Hafen: Grenzen bleiben 200/800
  const klein = [{ einnahmen: { liegegeld: 300 } }, { einnahmen: { liegegeld: 500 } }];
  assert.equal(saeckchenStufe(250, klein), 2);
  // großer Hafen (8.000 € Liegegeld am Tag): Viertel 2.000, drei Viertel 6.000
  const gross = [{ einnahmen: { liegegeld: 1000 } }, ...Array(3).fill({ einnahmen: { liegegeld: 8000 } })];
  assert.equal(saeckchenStufe(1500, gross), 1);
  assert.equal(saeckchenStufe(2000, gross), 2);
  assert.equal(saeckchenStufe(5999, gross), 2);
  assert.equal(saeckchenStufe(6000, gross), 3);
  // fehlende oder kaputte Berichte
  assert.equal(saeckchenStufe(900, null), 3);
  assert.equal(saeckchenStufe(900, [null, {}, { einnahmen: { liegegeld: 'x' } }]), 3);
  assert.equal(SAECKCHEN.laut.length, 3);
  for (const n of [1, 2, 3]) {
    const r = PIXEL[`saeckchen${n}`];
    assert.ok(r && r.length === 12 && r.every((z) => z.length === 12), `saeckchen${n} ist kein 12 x 12-Raster`);
  }
});

test('Klemmbrett: Flug beginnt am Büro, endet am Boot, Bogen nach oben, Dauer begrenzt', () => {
  const a = { x: 100, y: 500 }, b = { x: 700, y: 300 };
  assert.deepEqual(flugLage(a, b, 0), a);
  const ende = flugLage(a, b, 1);
  assert.ok(Math.abs(ende.x - b.x) < 1e-9 && Math.abs(ende.y - b.y) < 1e-9);
  // in der Mitte höher (kleineres y) als die gerade Linie
  const mitte = flugLage(a, b, 0.5);
  assert.ok(mitte.y < (a.y + b.y) / 2 - KLEMMBRETT.bogen[0] + 1e-9);
  // Bogen höchstens bogen[1]
  const weit = flugLage({ x: 0, y: 0 }, { x: 5000, y: 0 }, 0.5);
  assert.ok(Math.abs(weit.y + KLEMMBRETT.bogen[1]) < 1e-9);
  assert.equal(flugDauerPx(0), KLEMMBRETT.dauerMin);
  assert.equal(flugDauerPx(1e6), KLEMMBRETT.dauerMax);
  assert.ok(flugDauerPx(400) > KLEMMBRETT.dauerMin && flugDauerPx(400) < KLEMMBRETT.dauerMax);
  // k außerhalb 0..1 bleibt am Rand
  assert.deepEqual(flugLage(a, b, -1), a);
});
