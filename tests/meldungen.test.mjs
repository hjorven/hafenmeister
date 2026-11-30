// Meldungs-Ordnung (web/js/ui/meldungen.js): höchstens eine schwebende Meldung zugleich, wichtigere zuerst.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { waehle, VORRANG, init } from '../web/js/ui/meldungen.js';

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
  assert.ok(ruhig({ vorrang: VORRANG.logbuch }) && ruhig({ vorrang: VORRANG.wissen }) && ruhig({ vorrang: VORRANG.post }) && ruhig({ vorrang: VORRANG.gaestebuch }));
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
  g2.meldungen.wunsch('post', VORRANG.post);
  g2.meldungen.fertig('post');
  g2.meldungen.wunsch('logbuch', VORRANG.logbuch);
  g2.meldungen.fertig('zettel');
  assert.equal(g2.meldungen.darf('logbuch'), true);
  assert.ok(RUHE_MS >= 10000);
});
