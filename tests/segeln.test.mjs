// W2-04 Segeln wie echt (docs/segeln.md): Regeln aus render/segeln.js mit festen Kursen 0/45/90/180 Grad,
// dazu der Einbau in render/boat-anim.js und render/boats/s.js (Quelltext, ohne Three).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  wrap, windMs, scheinWind, baumWinkel, fockWinkel, kraengungsFaktor, kurvenNeigung, flaggenWinkel, leeSeite,
  zuHochAmWind, SegelRegel, GEGENWIND_GRAD, SETZEN_GRAD, NACHLAUF_S, HAFEN_ABSTAND_M,
} from '../web/js/render/segeln.js';

const G = Math.PI / 180;
const KURSE = [0, 45, 90, 180];

test('Großbaum: am Wind dicht, vor dem Wind offen (wahrer Wind, feste Kurse)', () => {
  const b = Object.fromEntries(KURSE.map((g) => [g, baumWinkel(g * G)]));
  assert.ok(b[0] < b[45] && b[45] < b[90] && b[90] < b[180], JSON.stringify(b));
  assert.ok(b[45] < 0.25, `am Wind fast mittschiffs: ${b[45]}`);
  assert.ok(b[90] > 0.35 && b[90] < 0.6, `halber Wind halb offen: ${b[90]}`);
  assert.ok(b[180] > 0.75, `vor dem Wind weit offen: ${b[180]}`);
  // symmetrisch: Wind von Backbord wie von Steuerbord (die Seite gibt leeSeite)
  for (const g of KURSE) assert.ok(Math.abs(baumWinkel(-g * G) - b[g]) < 1e-12);
});

test('Scheinwind: Fahrtwind dreht ihn nach vorn, der Baum kommt dichter', () => {
  for (const g of [45, 90, 135]) {
    const s = scheinWind(g * G, 0.5, 2.8);
    assert.ok(Math.abs(s) < g * G, `${g} Grad: Scheinwind ${s / G}`);
    assert.ok(baumWinkel(s) < baumWinkel(g * G));
  }
  assert.equal(scheinWind(90 * G, 0.5, 0), Math.atan2(windMs(0.5), 0), 'im Stand wahrer Wind');
  assert.ok(Math.abs(Math.abs(scheinWind(Math.PI, 0.5, 1)) - Math.PI) < 1e-9, 'platt vor dem Wind bleibt achtern');
  assert.ok(windMs(0) < windMs(1));
});

test('Fock folgt dem Baum nach Lee, etwas weniger weit', () => {
  for (const g of KURSE) {
    assert.ok(fockWinkel(g * G) <= baumWinkel(g * G), String(g));
  }
  assert.ok(fockWinkel(180 * G) > fockWinkel(45 * G) + 0.2);
});

test('Krängung: am Wind am stärksten, vor dem Wind kaum', () => {
  const k = Object.fromEntries(KURSE.map((g) => [g, kraengungsFaktor(g * G)]));
  assert.equal(k[45], 1);
  assert.ok(Math.abs(k[90] - 0.7) < 1e-9);
  assert.ok(Math.abs(kraengungsFaktor(135 * G) - 0.4) < 1e-9);
  assert.ok(Math.abs(k[180] - 0.1) < 1e-9);
  assert.ok(k[45] > k[90] && k[90] > k[180]);
  assert.equal(kraengungsFaktor(-45 * G), 1);
  assert.equal(kraengungsFaktor(3 * Math.PI), kraengungsFaktor(Math.PI), 'Winkel über 2π');
});

test('Kurven: Verdränger nach außen, Gleiter nach innen', () => {
  const links = 0.3, v = 2.5;
  const segler = kurvenNeigung(links, v, { kind: 'sail', size: 'M' });
  const kutter = kurvenNeigung(links, v, { kind: 'motor', size: 'L' });
  const gleiter = kurvenNeigung(links, v, { kind: 'motor', size: 'S' });
  assert.ok(segler > 0 && kutter > 0, 'nach außen');
  assert.ok(gleiter < 0, 'nach innen (wie bisher)');
  assert.equal(gleiter, -Math.min(0.12, links * v * 0.08));
  assert.ok(Math.abs(kurvenNeigung(10, 10, { kind: 'sail', size: 'L' })) <= 0.05, 'begrenzt');
  assert.equal(kurvenNeigung(0, 3, { kind: 'sail' }), 0);
});

test('Flagge weht ganz nach Lee (Scheinwind), nicht nur 15 Prozent', () => {
  assert.equal(flaggenWinkel(0), 0, 'Wind von vorn: Flagge nach achtern');
  assert.ok(Math.abs(flaggenWinkel(90 * G) - 90 * G) < 1e-12, 'Wind von der Seite: quer');
  assert.ok(Math.abs(Math.abs(flaggenWinkel(Math.PI)) - Math.PI) < 1e-12, 'Wind von achtern: nach vorn');
  assert.ok(Math.abs(wrap(5 * Math.PI) - Math.PI) < 1e-9 || Math.abs(wrap(5 * Math.PI) + Math.PI) < 1e-9);
});

test('Lee-Seite: platt vor dem Wind schlägt der Baum nicht bei jedem kleinen Kurswechsel über', () => {
  assert.equal(leeSeite(0, 90 * G), 1);
  assert.equal(leeSeite(0, -90 * G), -1);
  assert.equal(leeSeite(1, Math.PI + 3 * G), 1, 'knapp über platt: bleibt');
  assert.equal(leeSeite(1, Math.PI + 20 * G), -1, 'deutlich von der anderen Seite: halst');
  assert.equal(leeSeite(-1, -90 * G), -1);
});

test('Gegen den Wind: unter 40 Grad Segel bergen, ab 45 Grad wieder setzen', () => {
  assert.equal(GEGENWIND_GRAD, 40);
  assert.ok(SETZEN_GRAD > GEGENWIND_GRAD);
  for (const g of [0, 5, 30, 39]) assert.equal(zuHochAmWind(g * G, true), true, String(g));
  for (const g of [45, 90, 180, -60]) assert.equal(zuHochAmWind(g * G, true), false, String(g));
  assert.equal(zuHochAmWind(42 * G, true), false, 'gesetzt: hält bis 40');
  assert.equal(zuHochAmWind(42 * G, false), true, 'geborgen: setzt erst ab 45');
  assert.equal(zuHochAmWind(-30 * G, true), true, 'auch Wind von Backbord');
});

test('Segelregel: sofort beim Start, danach erst nach 4 s gleicher Lage (kein Flattern)', () => {
  assert.equal(NACHLAUF_S, 4);
  const r = new SegelRegel();
  // ohne Regel (Regatta, Tagestörn-Runde, Warten): immer erlaubt
  assert.equal(r.schritt(0.1, { auto: false, rel: 0, draussen: false }), true);
  // Ablegen: noch im Hafen, sofort ohne Segel
  assert.equal(r.schritt(0.1, { auto: true, rel: 90 * G, draussen: false }), false);
  // draußen, halber Wind: erst nach 4 s Segel
  let t = 0;
  while (t < NACHLAUF_S - 0.2) { assert.equal(r.schritt(0.1, { auto: true, rel: 90 * G, draussen: true }), false); t += 0.1; }
  for (let i = 0; i < 5; i++) r.schritt(0.1, { auto: true, rel: 90 * G, draussen: true });
  assert.equal(r.erlaubt, true);
  // Kurs schwankt alle 2 s um die Grenze: kein Wechsel
  for (let k = 0; k < 6; k++) {
    const rel = (k % 2 ? 30 : 60) * G;
    for (let i = 0; i < 20; i++) assert.equal(r.schritt(0.1, { auto: true, rel, draussen: true }), true, `Schwanken ${k}`);
  }
  // hoch am Wind für länger als 4 s: bergen
  for (let i = 0; i < 45; i++) r.schritt(0.1, { auto: true, rel: 20 * G, draussen: true });
  assert.equal(r.erlaubt, false);
  // Regel endet (Runde, Anlegen): sofort erlaubt, neuer Start gilt sofort
  assert.equal(r.schritt(0.1, { auto: false, rel: 0, draussen: true }), true);
  assert.equal(r.schritt(0.1, { auto: true, rel: 0, draussen: true }), false, 'Start gegen den Wind');
  assert.ok(HAFEN_ABSTAND_M >= 20);
});

test('Einbau: boat-anim.js nutzt die Regeln, S-Boote überschreiben Baum, Fender und Flagge nicht mehr', () => {
  const anim = readFileSync(new URL('../web/js/render/boat-anim.js', import.meta.url), 'utf8');
  assert.match(anim, /from '\.\/segeln\.js'/);
  assert.doesNotMatch(anim, /1 \+ Math\.cos\(rel\)/, 'alte, verkehrte Baumformel');
  assert.match(anim, /baumWinkel\(schein\)/);
  assert.match(anim, /kraengungsFaktor\(rel\)/);
  assert.match(anim, /Math\.pow\(0\.9, Math\.max\(0, dt\) \* 60\)/, 'Drehrate je Zeit');
  assert.match(anim, /this\.segelRegeln\(dt\)/);
  // nur Überfahrten mit Fahrweg oder von See (seit W2-37 auch Kurse mit kreuzen): Regatta (sailTo ohne Weg)
  // und Runden (hold) behalten Segel
  assert.match(anim, /t instanceof PathTask && !!\(t\.opts\?\.route \|\| t\.opts\?\.see \|\| t\.opts\?\.kreuzen\)/);
  assert.match(anim, /gemeinsam: true/);
  const s = readFileSync(new URL('../web/js/render/boats/s.js', import.meta.url), 'utf8');
  const fn = s.slice(s.indexOf('export function animateBoat'));
  const block = fn.slice(0, fn.indexOf('// Heck- und Bugwelle'));
  assert.match(block, /if \(!state\.gemeinsam\) \{[\s\S]*fender-stbd[\s\S]*'boom'[\s\S]*'flag'[\s\S]*\}/);
});
