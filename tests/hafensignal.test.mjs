// Hafensignal mit Reede (P91): Regeln ohne Browser (features/hafensignal-regeln.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Signalsteuerung, FARBE } from '../web/js/features/hafensignal-regeln.js';
import { signalSatz } from '../web/js/features/hafensignal.js';
import { ECONOMY } from '../web/js/data/economy.js';

const cfg = { konvoi: 3, rotHoechstensS: 45, einPhaseS: 30, ausPhaseS: 20, unterwegsHoechstensS: 240 };

test('Zahlen stehen in economy.js', () => {
  const h = ECONOMY.hafensignal;
  assert.equal(h.abStufe, 5);
  for (const k of ['konvoi', 'ausNahM', 'ausDraussenM', 'grossNahM', 'rotHoechstensS', 'einPhaseS', 'ausPhaseS', 'unterwegsHoechstensS']) assert.ok(h[k] > 0, k);
});

test('frei: höchstens konvoi Boote zugleich, der Rest wartet in der Reihenfolge der Ankunft', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 0 });
  assert.equal(s.anfrage('a', 0), true);
  assert.equal(s.anfrage('b', 1), true);
  assert.equal(s.anfrage('c', 2), true);
  assert.equal(s.anfrage('d', 3), false);
  assert.equal(s.anfrage('e', 4), false);
  assert.equal(s.zustand.grund, 'voll');
  assert.equal(s.zustand.farbe, FARBE.rot);
  s.fertig('a');
  s.takt(5, { aus: 0 });
  assert.equal(s.darf('d'), true, 'd kam vor e');
  assert.equal(s.darf('e'), false);
});

test('rot, solange Boote auslaufen; danach grün', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 2 });
  assert.equal(s.anfrage('a', 0), false);
  assert.equal(s.zustand.farbe, FARBE.rot);
  assert.equal(s.zustand.grund, 'auslaufen');
  s.takt(10, { aus: 0 });
  s.anfrage('a', 10);
  assert.equal(s.darf('a'), true);
  assert.equal(s.zustand.farbe, FARBE.gruen);
});

test('Großschiff vor der Einfahrt: rot für alle, auch in der Einlauf-Phase', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 0, gross: true });
  assert.equal(s.anfrage('a', 0), false);
  assert.equal(s.zustand.grund, 'grossschiff');
  for (let t = 1; t < 120; t++) { s.anfrage('a', t); s.takt(t, { aus: 0, gross: true }); }
  assert.equal(s.darf('a'), false);
});

test('niemand wartet ewig: nach rotHoechstensS eine Einlauf-Phase, danach wieder Auslaufen', () => {
  const s = new Signalsteuerung(cfg);
  let t = 0;
  for (; t < 44; t++) { s.takt(t, { aus: 3 }); s.anfrage('a', t); }
  assert.equal(s.darf('a'), false);
  for (; t < 46; t++) { s.takt(t, { aus: 3 }); s.anfrage('a', t); }
  assert.equal(s.darf('a'), true, 'nach 45 s darf das älteste Boot');
  assert.equal(s.imVorrang('a'), true, 'in der Einfahrt mit Vorrang vor Auslaufenden');
  assert.equal(s.zustand.einPhase, true);
  // nach der Phase hat das Auslaufen wieder Vorrang, ein neu Wartender wartet
  for (; t < 46 + 30; t++) s.takt(t, { aus: 3 });
  s.anfrage('b', t);
  s.takt(t, { aus: 3 });
  assert.equal(s.darf('b'), false);
  assert.equal(s.zustand.grund, 'auslaufen');
});

test('Vorrang vom Spieler: läuft als Nächstes ein, auch vor älteren und bei Auslaufenden', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 1 });
  s.anfrage('alt', 0);
  s.anfrage('alt', 4);
  s.anfrage('neu', 5);
  assert.equal(s.vorrang('neu', 6), true);
  assert.equal(s.darf('neu'), true);
  assert.equal(s.darf('alt'), true, 'in der Einlauf-Phase darf auch das ältere mit');
  assert.equal(s.vorrang('weg', 6), false, 'nur Wartende');
});

test('Vorrang ordnet die Reihe, wenn die Einfahrt voll ist', () => {
  const s = new Signalsteuerung({ ...cfg, konvoi: 1 });
  s.takt(0, { aus: 0 });
  s.anfrage('x', 0);
  s.anfrage('a', 1); s.anfrage('b', 2);
  s.vorrang('b', 3);
  assert.deepEqual(s.zustand.wartend.map((w) => w.k), ['b', 'a']);
  s.fertig('x');
  s.takt(4, { aus: 0 });
  assert.equal(s.darf('b'), true);
  assert.equal(s.darf('a'), false);
});

test('großes Schiff nur allein, und niemand überholt es', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 0 });
  assert.equal(s.anfrage('m', 0), true);
  assert.equal(s.anfrage('xl', 1, { gross: true }), false, 'wartet, bis die Einfahrt leer ist');
  assert.equal(s.anfrage('s', 2), false, 'kein Überholen');
  assert.equal(s.zustand.grund, 'grosswartet', 'die Tafel sagt, warum alle warten');
  s.fertig('m');
  s.takt(3, { aus: 0 });
  assert.equal(s.darf('xl'), true);
  assert.equal(s.zustand.grund, 'grossschiff', 'großes Schiff läuft ein: rot für die anderen');
  assert.equal(s.anfrage('s', 4), false, 'hinter dem großen Schiff erst, wenn es durch ist');
  s.fertig('xl');
  s.takt(5, { aus: 0 });
  assert.equal(s.anfrage('s', 5), true);
});

test('wer nicht mehr fragt, fällt aus der Reihe; Unterwegs verfällt nach unterwegsHoechstensS', () => {
  const s = new Signalsteuerung({ ...cfg, konvoi: 1 });
  s.takt(0, { aus: 0 });
  s.anfrage('a', 0);
  s.anfrage('b', 0);
  s.takt(10, { aus: 0 });
  assert.equal(s.wartet('b'), false, 'b fragte seit 10 s nicht mehr');
  s.takt(241, { aus: 0 });
  assert.equal(s.darf('a'), false, 'a zählt nicht mehr als unterwegs');
  assert.equal(s.anfrage('c', 241), true);
});

test('Satz auf der Tafel', () => {
  assert.match(signalSatz({ grund: 'auslaufen', wartend: [1, 2], einPhase: false }), /Ausfahrende haben Vorrang\. 2 Boote warten draußen/);
  assert.match(signalSatz({ grund: 'grossschiff', wartend: [1], einPhase: false }), /großes Schiff.*Ein Boot wartet/);
  assert.match(signalSatz({ grund: 'grosswartet', wartend: [1, 2, 3], einPhase: false }), /großes Schiff ist als Nächstes dran/);
  assert.equal(signalSatz({ grund: null, wartend: [], einPhase: false }), 'Frei: Boote dürfen einlaufen.');
});
