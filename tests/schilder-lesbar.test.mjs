// W2-24 "Schilder im Hafen lesbar": reine Rechnungen aus ui/stegschilder.js, ui/hafenzeichen.js,
// ui/vorschau.js, ui/geduldsring.js und ui/bedienflaechen.js (docs/hafenzeichen.md Abschnitt 6).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../web/js/state.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import * as sim from '../web/js/sim.js';
import { freiJeSteg, platzSuchen, lueckeFuer, TIPP_RAND, TIPP_MAX, tippRaender, pixelSvg } from '../web/js/ui/stegschilder.js';
import { insBild, sichtbarerBereich } from '../web/js/ui/hafenzeichen.js';
import { reiheImBild, ueberMuenze } from '../web/js/ui/vorschau.js';
import { ringZustand, ringRaster, ringBild, RING_SCHRITTE } from '../web/js/ui/geduldsring.js';
import { rasterSchluessel, RASTER } from '../web/js/ui/bedienflaechen.js';

const rules = sim.rulesFromEconomy(ECONOMY);
const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules });
const schneidet = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

test('Fischersteg: fest vergebene Plätze zählen nie als Gastplatz, auch wenn belegt (kein rotes "F 0")', () => {
  const plaetze = [{ id: 'F01', jetty: 'F', kind: 'fischer' }, { id: 'F02', jetty: 'F', kind: 'fischer' }, { id: 'A1', jetty: 'A', kind: 'box' }];
  const r = freiJeSteg(plaetze, (id) => (id === 'F01' ? 'belegt' : 'frei'));
  assert.deepEqual(r.F, { frei: 0, gast: 0, fest: 2 });
  assert.deepEqual(r.A, { frei: 1, gast: 1, fest: 0 });
});

test('Fischersteg im echten Spiel: Steg F hat ab Stufe 3 nur feste Plätze', () => {
  for (const stufe of [3, 5, 7]) {
    const s = sim.applyTestStage(createState({ seed: 3, rules }), ctx, stufe);
    const verf = sim.availableBerths(s, ctx);
    const r = freiJeSteg(verf, (id) => sim.berthState(s, ctx, id));
    if (!r.F) continue;
    assert.equal(r.F.gast, 0, `Stufe ${stufe}: Steg F ohne Gastplätze`);
    assert.ok(r.F.fest > 0, `Stufe ${stufe}: Steg F hat feste Plätze`);
  }
});

test('Stegschilder: dicht stehende Schilder überlappen sich nie, Tippflächen nie über dem Nachbarn', () => {
  // acht Stege auf 130 px, wie Küste 1 Stufe 5 hochkant (Welle 1, k1-5 B4)
  const fuesse = [[125, 430], [148, 430], [185, 430], [196, 355], [196, 355], [205, 430], [209, 430], [240, 430]];
  const luecke = lueckeFuer(true);
  assert.ok(luecke >= TIPP_RAND, 'Lücke mindestens so groß wie der unsichtbare Tipprand');
  const belegte = [];
  const gesetzt = [];
  for (const [x, y] of fuesse) {
    const p = platzSuchen({ x, y }, 38, 19, 390, belegte, () => true, luecke);
    assert.ok(p, `Schild bei ${x},${y} findet einen Platz`);
    belegte.push(p.re, p.stielRe);
    gesetzt.push(p);
  }
  for (let i = 0; i < gesetzt.length; i++) for (let j = i + 1; j < gesetzt.length; j++) {
    assert.ok(!schneidet(gesetzt[i].re, gesetzt[j].re), `Schild ${i} und ${j} überlappen sich nicht`);
  }
});

test('Tippflächen: nie in ein Nachbarschild, frei stehend so groß wie erlaubt', () => {
  const a = { l: 100, r: 140, t: 100, b: 119 };
  const b = { l: 100, r: 140, t: 124, b: 143 };    // 5 px darunter
  const c = { l: 146, r: 180, t: 100, b: 119 };    // 6 px rechts daneben
  const [ra, rb, rc] = tippRaender([a, b, c]);
  assert.ok(ra.unten + rb.oben <= 5, 'übereinander: Tippflächen treffen sich höchstens');
  assert.ok(ra.rechts + rc.links <= 6, 'nebeneinander: Tippflächen treffen sich höchstens');
  assert.equal(rb.unten, TIPP_MAX.unten, 'unten frei: volle Tippfläche');
  assert.deepEqual(tippRaender([a])[0], { oben: TIPP_MAX.oben, unten: TIPP_MAX.unten, links: TIPP_MAX.seite, rechts: TIPP_MAX.seite });
});

test('Stegschilder: am Rand ganz im Bild, Stiel bleibt unter dem Schild; weit draußen kein Schild', () => {
  const p = platzSuchen({ x: 10, y: 300 }, 40, 19, 390, []);
  assert.ok(p.re.l >= 0 && p.x - 20 >= 2, 'links ins Bild gerückt');
  assert.ok(Math.abs(p.x - 10) <= 20 - 5, 'Stiel bleibt unter dem Schild');
  const r = platzSuchen({ x: 382, y: 300 }, 40, 19, 390, []);
  assert.ok(r.x + 20 <= 388, 'rechts ins Bild gerückt');
  assert.equal(platzSuchen({ x: -40, y: 300 }, 40, 19, 390, []), null, 'Steg weit links draußen: kein Schild');
  assert.equal(platzSuchen({ x: 100, y: 10 }, 40, 19, 390, []), null, 'oben aus dem Bild: kein Schild');
});

test('Stegschilder: nie über Bedienelementen (Zeit, Bauen), dann eine Reihe höher', () => {
  // Zeitsteuerung unten links bis y = 280 (Handy quer)
  const zeit = { l: 0, t: 250, r: 200, b: 342 };
  const frei = (re) => !schneidet(re, zeit);
  const p = platzSuchen({ x: 100, y: 290 }, 40, 19, 750, [], frei);
  assert.ok(p && p.zeile >= 1 && p.re.b <= zeit.t, 'über der Zeitsteuerung');
  assert.equal(platzSuchen({ x: 100, y: 330 }, 40, 19, 750, [], () => false), null, 'überall belegt: kein Schild');
});

test('Auslastungsschild und Zeiger: ins Bild rücken, sichtbarer Bereich ohne überstehende Leinwand', () => {
  assert.equal(insBild(10, 60, 390), 32);
  assert.equal(insBild(385, 60, 390), 358);
  assert.equal(insBild(200, 60, 390), 200);
  assert.deepEqual(sichtbarerBereich({ left: -10, top: 0, right: 400, bottom: 700 }, { w: 390, h: 664 }), { l: 0, t: 0, r: 390, b: 664 });
});

test('Wunschreihe: rechts nicht abgeschnitten, oben unter der Statuszeile, Boot weit draußen ohne Reihe', () => {
  const bereich = { l: 0, t: 60, r: 390, b: 664 };
  const r = reiheImBild(380, 300, 100, 34, bereich);
  assert.ok(r.x + 50 <= 390, 'rechts ganz im Bild');
  const o = reiheImBild(200, 70, 100, 34, bereich);
  assert.ok(o.y - 34 >= 60, 'Oberkante unter der Statuszeile');
  assert.equal(reiheImBild(600, 300, 100, 34, bereich), null);
  assert.equal(reiheImBild(200, 800, 100, 34, bereich), null);
});

test('Wunschreihe weicht der Münze: steht über der Münze (Mitte max(2,2, Symbolhöhe + 0,8))', () => {
  for (const ih of [0.5, 2, 4.5]) assert.ok(ueberMuenze(ih) > Math.max(2.2, ih + 0.8) + 0.55 + 0.15, `Symbolhöhe ${ih}`);
});

test('Geduldsring mit Form: im letzten Drittel gestrichelt, sonst durchgehend; Bild je Art eigen', () => {
  const rot = ringZustand(5, 30, true, true);
  assert.equal(rot.gestrichelt, true);
  assert.equal(ringZustand(5, 30, true, false).gestrichelt, false, 'ohne Einstellung nie gestrichelt');
  assert.equal(ringZustand(25, 30, true, true).gestrichelt, false, 'grün bleibt durchgehend');
  const voll = ringRaster(RING_SCHRITTE).join('');
  const strich = ringRaster(RING_SCHRITTE, RING_SCHRITTE, true).join('');
  const n = (t, c) => [...t].filter((x) => x === c).length;
  assert.ok(n(strich, '#') < n(voll, '#') * 0.75 && n(strich, '#') > n(voll, '#') * 0.25, 'etwa die Hälfte bleibt');
  const halb = ringRaster(RING_SCHRITTE / 2, RING_SCHRITTE, true).join('');
  const halbVoll = ringRaster(RING_SCHRITTE / 2).join('');
  assert.ok(n(halb, '-') < n(halbVoll, '-') * 0.75, 'auch die abgelaufene Spur ist gestrichelt');
  assert.ok(n(strich, '.') > n(voll, '.'), 'Lücken sind leer');
  assert.notEqual(ringBild(rot), ringBild(ringZustand(5, 30, true, false)));
});

test('Pixelbilder (Kreuz, Fisch) und Rasterschlüssel der Bedienflächen', () => {
  const svg = pixelSvg(['r.', '.r'], { r: '#f00' });
  assert.match(svg, /width="2" height="2"/);
  assert.equal((svg.match(/<rect/g) || []).length, 2);
  assert.equal(rasterSchluessel(1, 1), rasterSchluessel(RASTER - 1, RASTER - 1), 'gleiches Feld');
  assert.notEqual(rasterSchluessel(1, 1), rasterSchluessel(RASTER + 1, 1));
  assert.notEqual(rasterSchluessel(1, 1), rasterSchluessel(1, RASTER + 1));
});
