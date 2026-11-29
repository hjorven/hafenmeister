// Fangfahrt der Fischkutter (Prüfwelle 29.11.2026): Kutter an fest vergebenen Plätzen laufen früh aus
// und kommen mittags zurück. Ohne Spielzufall, damit Spielstände und Balancing gleich bleiben.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { echterHafen, allesGebaut, ECONOMY } from './regeln.mjs';

function hafen(seed = 3, mitFang = true) {
  const ctx = echterHafen();
  if (!mitFang) ctx.rules.fishing = null;
  const s = allesGebaut(seed);
  s.stage = 3;
  return { ctx, s };
}

const kutter = (s, ctx) => Object.values(s.boats).filter((b) => b.stationed && ctx.typeById[b.typeId]?.kind === 'fischer');

test('Zahlen der Fangfahrt kommen aus economy.js', () => {
  const ctx = echterHafen();
  assert.deepEqual(ctx.rules.fishing, { chance: ECONOMY.fangfahrt.anteil, out: ECONOMY.fangfahrt.raus, back: ECONOMY.fangfahrt.zurueck });
});

test('Kutter laufen früh aus und kommen mittags in ihren Platz zurück', () => {
  const { ctx, s } = hafen();
  const D = ctx.rules.dayLength;
  let raus = 0, zurueck = 0, tage = 0;
  for (let i = 0; i < 12; i++) {
    const ev = [];
    for (let t = 0; t < D + ctx.rules.eveningLength; t += 2) ev.push(...sim.tick(s, ctx, 2));
    const k = kutter(s, ctx);
    if (!k.length) continue;
    tage++;
    for (const e of ev) {
      const b = s.boats[e.boatId];
      if (!b || !k.includes(b)) continue;
      if (e.type === 'tripOut') raus++;
      if (e.type === 'tripBack') zurueck++;
    }
    for (const b of k) {
      assert.equal(b.status, 'moored');
      assert.ok(ctx.berthById[b.berthId]?.reserved, 'Kutter bleibt an seinem festen Platz');
      if (b.trip) {
        assert.equal(b.trip.fang, true);
        assert.ok(b.trip.out <= ECONOMY.fangfahrt.raus[1] * D + 1 && b.trip.back >= ECONOMY.fangfahrt.zurueck[0] * D - 1);
      }
    }
  }
  assert.ok(tage >= 10, `Kutter im Hafen an ${tage} Tagen`);
  assert.ok(raus >= 4, `ausgelaufen: ${raus}`);
  assert.equal(raus, zurueck, 'jeder Kutter kommt am selben Tag zurück');
});

test('Fangfahrt verbraucht keinen Spielzufall: Ankünfte und Geld bleiben gleich', () => {
  const a = hafen(7, true), b = hafen(7, false);
  const D = a.ctx.rules.dayLength + a.ctx.rules.eveningLength;
  for (let t = 0; t < 6 * D; t += 2) { sim.tick(a.s, a.ctx, 2); sim.tick(b.s, b.ctx, 2); }
  assert.equal(a.s.rng, b.s.rng);
  assert.equal(a.s.money, b.s.money);
  assert.equal(a.s.day, b.s.day);
});

test('Kein Auslaufen bei Sturm (keine Ankünfte über See)', () => {
  const { ctx, s } = hafen();
  sim.addHook(ctx, 'modifiers', () => ({ seaArrivals: false }));
  const D = ctx.rules.dayLength + ctx.rules.eveningLength;
  for (let t = 0; t < 3 * D; t += 2) {
    const ev = sim.tick(s, ctx, 2);
    for (const b of kutter(s, ctx)) assert.equal(b.trip ?? null, null);
    assert.ok(!ev.some((e) => e.type === 'tripOut' && s.boats[e.boatId]?.stationed));
  }
});
