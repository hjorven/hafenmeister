// Meldungs-Ordnung (web/js/ui/meldungen.js): höchstens eine schwebende Meldung zugleich, wichtigere zuerst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waehle, VORRANG, init } from '../web/js/ui/meldungen.js';
import { meldungsArtenImCode } from './meldungsarten.mjs';

test('höchster Vorrang gewinnt, bei Gleichstand der ältere Wunsch', () => {
  assert.equal(waehle([]), null);
  assert.equal(waehle([{ id: 'tipp', vorrang: VORRANG.tipp, seit: 1 }, { id: 'zettel', vorrang: VORRANG.zettel, seit: 2 }]), 'zettel');
  assert.equal(waehle([{ id: 'a', vorrang: 50, seit: 2 }, { id: 'b', vorrang: 50, seit: 1 }]), 'b');
});

test('Reihenfolge: Feier, Kartenwahl, Karte, Zettel, wartender Dauerlieger, Einstieg, Tipp, andere Dauerplatz-Meldungen', () => {
  const r = ['feier', 'kartenwahl', 'abschluss', 'zettel', 'dauerWartet', 'einstieg', 'tipp', 'dauer'].map((k) => VORRANG[k]);
  for (let i = 1; i < r.length; i++) assert.ok(r[i - 1] > r[i], `${i}`);
});

test('wunsch, darf, fertig: der Tipp wartet, bis der Zettel weg ist', () => {
  const game = {};
  init(game);
  const m = game.meldungen;
  m.wunsch('einstieg', VORRANG.tipp);
  assert.equal(m.darf('einstieg'), true);
  m.wunsch('zettel', VORRANG.zettel);
  assert.equal(m.darf('einstieg'), false);
  assert.equal(m.darf('zettel'), true);
  m.fertig('zettel');
  assert.equal(m.darf('einstieg'), true);
  // Der Tipp geht einer Dauerplatz-Meldung vor, ein wartender Dauerlieger mit Frist dem Tipp
  m.wunsch('dauer', VORRANG.dauer);
  assert.equal(m.darf('einstieg'), true);
  m.wunsch('dauer', VORRANG.dauerWartet);
  assert.equal(m.darf('dauer'), true);
  m.fertig('dauer');
  m.fertig('einstieg');
  assert.equal(m.stand().steht, null);
});

test('Kleine Neuigkeiten: nach einer, die gestanden hat, Atempause; wichtigere Meldungen kommen sofort', async () => {
  const { RUHE_MS, ruhig } = await import('../web/js/ui/meldungen.js');
  assert.ok(ruhig({ vorrang: VORRANG.logbuch }) && ruhig({ vorrang: VORRANG.wissen }) && ruhig({ vorrang: VORRANG.gaestebuch }));
  assert.ok(!ruhig({ vorrang: VORRANG.fotoauftrag }) && !ruhig({ vorrang: VORRANG.erfolg }) && !ruhig({ vorrang: VORRANG.funk }));
  const game = {};
  init(game);
  const m = game.meldungen;
  m.wunsch('logbuch', VORRANG.logbuch);
  m.wunsch('hafenwissen', VORRANG.wissen);
  assert.equal(m.darf('logbuch'), true);
  m.fertig('logbuch');
  // Atempause: Hafenwissen wartet, steht aber weiter in der Liste
  assert.equal(m.darf('hafenwissen'), false);
  assert.equal(m.stand().steht, null);
  assert.ok(m.stand().wartet.includes('hafenwissen'));
  // Ein Erfolg oder ein Funkspruch wartet nicht
  m.wunsch('erfolg', VORRANG.erfolg);
  assert.equal(m.darf('erfolg'), true);
  m.fertig('erfolg');
  assert.equal(m.darf('hafenwissen'), false);
  // Eine Neuigkeit, die nie stand, löst keine Pause aus
  const g2 = {};
  init(g2);
  g2.meldungen.wunsch('zettel', VORRANG.zettel);
  g2.meldungen.wunsch('gaestebuch', VORRANG.gaestebuch);
  g2.meldungen.fertig('gaestebuch');
  g2.meldungen.wunsch('logbuch', VORRANG.logbuch);
  g2.meldungen.fertig('zettel');
  assert.equal(g2.meldungen.darf('logbuch'), true);
  assert.ok(RUHE_MS >= 10000);
});

test('Anzeigezeit beim Vorspulen: 1x unverändert, 3x und 8x kürzer, nie unter LESEN_S', async () => {
  const { tempoFaktor, LESEN_S } = await import('../web/js/ui/meldungen.js');
  assert.equal(tempoFaktor(1, 25), 1);
  assert.equal(tempoFaktor(0, 25), 1);
  assert.equal(tempoFaktor(8, 5), 1, 'kurze Meldungen bleiben, wie sie sind');
  for (const [speed, sek] of [[3, 25], [8, 25], [3, 9], [8, 9], [8, 14], [8, 20]]) {
    const zeit = sek / tempoFaktor(speed, sek);
    assert.ok(zeit < sek, `${speed}x ${sek} s wird kürzer`);
    assert.ok(zeit >= LESEN_S - 1e-9, `${speed}x ${sek} s bleibt lesbar (${zeit})`);
  }
  assert.ok(Math.abs(25 / tempoFaktor(3, 25) - 25 / Math.sqrt(3)) < 1e-9);
  const game = { speed: 8 };
  init(game);
  assert.ok(Math.abs(game.meldungen.dauer(12) - LESEN_S) < 1e-9);
  assert.equal(game.meldungen.uhr(1, 4), 1);
});

// ------------------------------------------------------------ Meldungsbudget (P94, seit W2-01 mit game.meldungen.art)
// Im Code: Jede id, die wunsch oder anmelden nutzt, hat eine angemeldete Art (game.meldungen.art im Modul, oder
// FENSTER/PLATZ in ui/meldungen.js), jede angemeldete Art wird genutzt, und zusammen nicht mehr als BUDGET_ARTEN.
// Zur Laufzeit zählt tests/specs/meldungsbudget.spec.mjs dasselbe im laufenden Spiel.
test('Meldungsbudget: jede Meldungs-id im Code hat eine angemeldete Art, und es werden nicht mehr', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { BUDGET_ARTEN, FENSTER, PLATZ } = await import('../web/js/ui/meldungen.js');
  const wurzel = new URL('../web/js/', import.meta.url).pathname;
  const { genutzt, angemeldet } = meldungsArtenImCode(fs, path, wurzel, FENSTER, PLATZ);
  const ohneArt = [...genutzt.keys()].filter((id) => !angemeldet.has(id));
  assert.deepEqual(ohneArt, [], `Meldung ohne Art: ${ohneArt.map((id) => `${id} (${genutzt.get(id).join(', ')})`).join('; ')}. In init game.meldungen.art({ id, rang }) aufrufen; neue Art nur gegen eine alte, die zusammengelegt wird (docs/meldungen.md, Meldungsbudget)`);
  const tot = [...angemeldet.keys()].filter((id) => !genutzt.has(id));
  assert.deepEqual(tot, [], 'Angemeldete Arten, die kein Modul nutzt: Anmeldung löschen');
  assert.ok(angemeldet.size <= BUDGET_ARTEN, `${angemeldet.size} Arten, Budget ${BUDGET_ARTEN}`);
  assert.ok(BUDGET_ARTEN <= 28, 'Budget nicht erhöhen (Stand 14.12.2026: 28)');
});

test('game.meldungen.art: Grund-Vorrang für wunsch ohne Vorrang, unbekannte ids werden gemerkt', () => {
  const game = {};
  init(game);
  const m = game.meldungen;
  assert.equal(m.art({ id: 'probe-a', rang: 33 }), 33);
  assert.equal(m.art({ id: 'probe-a', rang: 99 }), 33, 'zweite Anmeldung ändert den Rang nicht');
  assert.throws(() => m.art({ id: 'probe-b' }), /rang/);
  const warn = console.warn;
  console.warn = () => {};
  try {
    m.wunsch('probe-a');
    assert.equal(m.stand().vorrang, 33);
    m.wunsch('probe-unbekannt', 1);
    assert.deepEqual(m.unbekannt(), ['probe-unbekannt']);
  } finally { console.warn = warn; }
  assert.ok(m.arten().some((a) => a.id === 'probe-a' && a.budget === 1));
  assert.ok(m.arten().some((a) => a.id === 'feier'), 'Fenster sind angemeldet');
});
