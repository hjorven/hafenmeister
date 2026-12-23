// W2-17 Anlegen, Zuweisen und Kassieren (docs/zuweisen-kassieren.md): Regeln ohne Browser.
// Im Spiel geprüft mit den Skripten aus docs/zuweisen-kassieren.md (Abschnitt Prüfen).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { besteWunschPlaetze, BESTE_GOLD } from '../web/js/sim.js';
import { randSchub, RAND, liegegeldText, naechteBeimAnlegen } from '../web/js/ui/gesten.js';

test('Gold: bis zur Hälfte der passenden Plätze bleibt jede Wunsch-Box gold', () => {
  const passend = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8'];
  assert.deepEqual(besteWunschPlaetze(['A2', 'A5', 'A7', 'A8'], passend, () => ({ anchors: 4, fee: 10 })), ['A2', 'A5', 'A7', 'A8']);
  assert.deepEqual(besteWunschPlaetze(['A2'], passend, null), ['A2']);
  assert.deepEqual(besteWunschPlaetze([], passend, null), []);
  assert.deepEqual(besteWunschPlaetze(null, passend, null), []);
});

test('Gold: sind mehr als die Hälfte gold, bleiben nur die besten drei (Anker, dann Liegegeld, dann Reihenfolge)', () => {
  const passend = ['B1', 'B2', 'B3', 'B4', 'B5', 'B6'];
  const werte = { B1: [4.0, 20], B2: [4.6, 18], B3: [4.6, 22], B4: [4.2, 20], B5: [4.2, 20], B6: [3.0, 30] };
  const wert = (id) => ({ anchors: werte[id][0], fee: werte[id][1] });
  assert.equal(BESTE_GOLD, 3);
  assert.deepEqual(besteWunschPlaetze(passend, passend, wert), ['B3', 'B2', 'B4']);
  // fehlende Werte zählen als 0, nichts wirft
  assert.deepEqual(besteWunschPlaetze(['B1', 'B2', 'B3', 'B4'], ['B1', 'B2', 'B3', 'B4', 'B5'], () => null), ['B1', 'B2', 'B3']);
});

test('Rand-Mitlaufen: Zone und Tempo als Anteil des Bildes, am Handy nicht schneller als am PC', () => {
  const handy = { W: 412, H: 915 }, pc = { W: 1440, H: 900 };
  // Mitte: nichts
  assert.deepEqual(randSchub({ x: 206, y: 450 }, handy.W, handy.H, 1), { dx: 0, dy: 0 });
  // 40 px vom Rand liegt am Handy außerhalb der Zone (vorher 64 px Zone)
  assert.equal(randSchub({ x: handy.W - 40, y: 450 }, handy.W, handy.H, 1).dx, 0);
  // ganz am Rand: RAND.tempo Bildbreiten je Sekunde, in beide Richtungen gleich
  const rechts = randSchub({ x: handy.W, y: 450 }, handy.W, handy.H, 1).dx;
  const links = randSchub({ x: 0, y: 450 }, handy.W, handy.H, 1).dx;
  assert.ok(Math.abs(rechts - RAND.tempo * handy.W) < 1e-9);
  assert.ok(Math.abs(links + RAND.tempo * handy.W) < 1e-9);
  // Bildbreiten je Sekunde gleich auf Handy und PC
  const pcRechts = randSchub({ x: pc.W, y: 450 }, pc.W, pc.H, 1).dx;
  assert.ok(Math.abs(rechts / handy.W - pcRechts / pc.W) < 1e-9);
  // Zone höchstens 64 px, mindestens 22 px
  assert.equal(randSchub({ x: pc.W - 65, y: 450 }, pc.W, pc.H, 1).dx, 0);
  assert.ok(randSchub({ x: pc.W - 60, y: 450 }, pc.W, pc.H, 1).dx > 0);
  assert.ok(randSchub({ x: 300 - 21, y: 100 }, 300, 600, 1).dx > 0);
  // Finger außerhalb des Bildes: voller Schub, nicht mehr
  assert.ok(Math.abs(randSchub({ x: handy.W + 50, y: 450 }, handy.W, handy.H, 1).dx - rechts) < 1e-9);
  // oben und unten
  assert.ok(randSchub({ x: 206, y: 2 }, handy.W, handy.H, 1).dy < 0);
  assert.ok(randSchub({ x: 206, y: handy.H - 2 }, handy.W, handy.H, 1).dy > 0);
  assert.ok(RAND.anlaufMs >= 200);
});

test('Wertschild: Gesamtbetrag mit Nächten wie die Bootskarte', () => {
  assert.equal(liegegeldText(16, 1), '16 €');
  assert.equal(liegegeldText(16, 2), '32 € · 2 Nächte');
  assert.equal(liegegeldText(10, 0), '10 € kurz');
  const rules = { prepay: 7 };
  assert.equal(naechteBeimAnlegen({ nights: 0 }, rules), 0);
  assert.equal(naechteBeimAnlegen({ nights: 3 }, rules), 3);
  assert.equal(naechteBeimAnlegen({ nights: 12 }, rules), 7);
  assert.equal(naechteBeimAnlegen({}, rules), 1);
  assert.equal(naechteBeimAnlegen({ nights: 3 }, {}), 1);
  assert.equal(naechteBeimAnlegen(null, rules), 1);
});

test('Ein Begriff "Passt": kein "Passgenau" mehr in den Texten am Boot', () => {
  const q = fs.readFileSync(new URL('../web/js/ui/gesten.js', import.meta.url), 'utf8');
  assert.ok(!/'Passgenau/.test(q), 'kein Schild "Passgenau"');
  assert.ok(!/passgenau'\)/.test(q), 'kein "Umgelegt, passgenau"');
  assert.ok(/Passt \+\$\{ankerText/.test(q));
});

test('Geldanzeige: die Klimper-Regel setzt kein display (Münzsymbol bleibt), Klasse geht wieder weg', () => {
  const q = fs.readFileSync(new URL('../web/js/render/kasse.js', import.meta.url), 'utf8');
  const regel = q.match(/#money\.kasse-klimper \{[^}]*\}/)?.[0] ?? '';
  assert.ok(regel, 'Regel gefunden');
  assert.ok(!/display/.test(regel), regel);
  assert.ok(/animationend/.test(q));
});
