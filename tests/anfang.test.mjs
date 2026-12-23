// Stufe 0 "Ein Poller am Strand" (Paket P98, docs/stufe0.md): Regeln ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, serialize, deserialize } from '../web/js/state.js';
import { ECONOMY, rulesFromEconomy } from './regeln.mjs';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import * as sim from '../web/js/sim.js';
import * as A from '../web/js/features/anfang-regeln.js';

function welt(seed = 1, { stufe0 = true, hooks = true } = {}) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: rulesFromEconomy(ECONOMY) });
  if (hooks) A.haengeEin((n, f) => sim.addHook(ctx, n, f));
  const state = createState({ seed, rules: ctx.rules });
  if (stufe0) A.starteStufe0(state);
  return { ctx, state };
}

// Spieler, der nach drei Sekunden tippt, alles Mögliche kauft und Gäste selbst einweist
function spiele(state, ctx, { bis = 3600, ende = (s) => !A.aktiv(s) } = {}) {
  const log = { ersteMuenze: null, ersteBox: null, fertig: null, ereignisse: [] };
  let gastSeit = null;
  for (let t = 1; t <= bis; t++) {
    const ev = sim.tick(state, ctx, 1);
    for (const e of ev) {
      log.ereignisse.push(e.type);
      if (e.type === 'stageUp') log.fertig = t;
      if (e.type === 'anfangMuenze') log.ersteMuenze ??= t;
    }
    if (ende(state)) break;
    const s = state.modules.anfang;
    if (s.verleih.gast) { gastSeit ??= t; if (t - gastSeit >= 3) { A.verleihen(state); gastSeit = null; } } else gastSeit = null;
    for (const mu of [...s.muenzen]) if (state.clock - mu.seit > 2 && A.muenzeNehmen(state, mu.nr).length) log.ersteMuenze ??= t;
    let k;
    while ((k = A.kaufen(state)).ok) if (k.art === 'box') log.ersteBox ??= t;
    for (const d of A.dinge(state)) if (d.geht && state.money > d.kosten + 10) A.dingKaufen(state, d.id);
    for (const b of sim.waitingBoats(state)) {
      const f = sim.fittingBerths(state, ctx, b.id);
      if (f.length) sim.assign(state, ctx, b.id, f[0].id ?? f[0]);
    }
  }
  return log;
}

test('Stufe 0 beginnt nur bei neuen Ostsee-Spielen', () => {
  const { state } = welt(1, { stufe0: false });
  assert.equal(A.starteStufe0(state), true);
  assert.equal(state.money, 0, 'Startgeld 0 € (V29)');
  assert.equal(state.stage, 1, 'technisch bleibt Stufe 1');
  assert.ok(A.aktiv(state));
  for (const id of A.startBoxen()) assert.equal(state.buildings[`anfang:${id}`], 1);

  const nordsee = createState({ seed: 2 });
  nordsee.region = 'nordsee';
  assert.equal(A.starteStufe0(nordsee), false);
  const spaeter = createState({ seed: 3 });
  spaeter.day = 5;
  assert.equal(A.starteStufe0(spaeter), false);
  const hoeher = createState({ seed: 4 });
  hoeher.stage = 3;
  assert.equal(A.starteStufe0(hoeher), false);
  const kreativ = createState({ seed: 5 });
  kreativ.modules = { kreativ: { an: true } };
  assert.equal(A.starteStufe0(kreativ), false);
});

test('Ohne Box keine Liegeplätze und keine Gastboote', () => {
  const { state, ctx } = welt(7);
  assert.deepEqual(sim.availableBerths(state, ctx).map((b) => b.id), []);
  for (let t = 0; t < 600; t++) sim.tick(state, ctx, 1);
  assert.equal(sim.waitingBoats(state).length, 0);
  assert.equal(Object.values(state.boats).filter((b) => !b.stationed).length, 0, 'kein Gastboot im Hafen');
});

test('Erster Euro in der ersten Minute (V29)', () => {
  const { state, ctx } = welt(11);
  const log = spiele(state, ctx, { bis: 60, ende: () => false });
  assert.ok(log.ersteMuenze != null && log.ersteMuenze <= 60, `erste Münze nach ${log.ersteMuenze} s`);
  assert.ok(state.stats.totalIncome > 0);
});

test('Planke für Planke, dann Box für Box', () => {
  const { state, ctx } = welt(3);
  state.money = 500;
  const vorgabe = A.A().planken;
  for (let i = 0; i < vorgabe[0]; i++) {
    const k = A.naechsterKauf(state);
    assert.equal(k.art, 'planke');
    assert.ok(A.kaufen(state).ok);
  }
  assert.equal(A.naechsterKauf(state).art, 'box');
  assert.deepEqual(sim.availableBerths(state, ctx).map((b) => b.id), []);
  const r = A.kaufen(state);
  assert.ok(r.ok);
  assert.ok(r.events.some((e) => e.type === 'built' && e.id === `anfang:${A.startBoxen()[0]}`));
  assert.deepEqual(sim.availableBerths(state, ctx).map((b) => b.id), [A.startBoxen()[0]]);
  assert.equal(state.money, 500 - vorgabe[0] * A.A().planke - A.A().box);
  // Ohne Geld geht nichts
  state.money = 0;
  assert.equal(A.kaufen(state).ok, false);
});

test('Planken je Spiel aus der Steglänge: etwa gleich lang', () => {
  const b = A.plankenBedarf(3.5, [31.6, 36.4, 58.2, 58.3], [10, 2, 2, 2]);
  assert.deepEqual(b, [10, 2, 8, 1]);
  assert.equal(A.plankenBedarf(10, [5], [10]), null, 'Box vor dem Ufer: Vorgabe gilt');
  const { state } = welt(1);
  state.modules.anfang.bedarf = b;
  assert.equal(A.plankenGesamt(state), 21);
  assert.equal(A.plankenBis(1, state), 12);
  // Reichweite wächst stetig und endet an der letzten Box
  let vorher = 0;
  for (let n = 1; n <= 21; n++) {
    const s = A.stegReichweite(n, 3.5, [31.6, 36.4, 58.2, 58.3], (k) => A.plankenBis(k, state));
    assert.ok(s > vorher, `Planke ${n}`);
    vorher = s;
  }
  assert.equal(vorher, 58.3);
});

test('Nie mehr Gastboote als freie Boxen', () => {
  const { state, ctx } = welt(5);
  state.money = 200;
  for (let i = 0; i < A.A().planken[0] + 1; i++) A.kaufen(state);   // erste Box
  let mehr = 0, gaeste = 0;
  for (let t = 0; t < 1800; t++) {
    sim.tick(state, ctx, 1);
    const da = Object.values(state.boats).filter((b) => !b.stationed).length;
    if (da > 1) mehr++;
    for (const b of sim.waitingBoats(state)) {
      const f = sim.fittingBerths(state, ctx, b.id);
      if (f.length) sim.assign(state, ctx, b.id, f[0].id ?? f[0]);
    }
    gaeste = Math.max(gaeste, da);
  }
  assert.equal(mehr, 0, 'höchstens ein Gast bei einer Box');
  assert.equal(gaeste, 1, 'der Gast kommt');
});

for (const seed of [1, 2, 3, 4, 5]) {
  test(`Ganze Stufe 0 in 15 bis 35 Minuten, Seed ${seed} (V28)`, () => {
    const { state, ctx } = welt(seed);
    const log = spiele(state, ctx);
    assert.ok(log.fertig, 'Ziel erreicht');
    const min = log.fertig / 60;
    assert.ok(min >= 15 && min <= 35, `${min.toFixed(1)} min`);
    assert.ok(log.ersteBox / 60 < 8, `erste Box nach ${(log.ersteBox / 60).toFixed(1)} min`);
    // Danach Stufe 1 wie früher: alle Startboxen frei, Gästeziel zählt neu
    assert.equal(state.stage, 1);
    assert.equal(A.aktiv(state), false);
    assert.equal(A.warAnfang(state), true);
    assert.equal(state.stageGuests, 0);
    assert.ok(!Object.keys(state.buildings).some((k) => k.startsWith('anfang:')));
    assert.deepEqual(sim.availableBerths(state, ctx).map((b) => b.id).sort(), [...A.startBoxen()].sort());
    assert.equal(state.stats.turnedAway ?? 0, 0, 'kein Gast weggeschickt');
  });
}

test('Spielstand mit Stufe 0 übersteht Speichern und Laden', () => {
  const { state, ctx } = welt(9);
  spiele(state, ctx, { bis: 400, ende: () => false });
  const zurueck = deserialize(serialize(state));
  assert.deepEqual(zurueck.modules.anfang, JSON.parse(JSON.stringify(state.modules.anfang)));
  assert.deepEqual(sim.availableBerths(zurueck, ctx).map((b) => b.id), sim.availableBerths(state, ctx).map((b) => b.id));
  for (let t = 0; t < 300; t++) sim.tick(zurueck, ctx, 1);
  assert.ok(A.aktiv(zurueck));
});

test('Alte Spielstände laufen mit den Stufe-0-Regeln genau wie ohne (V30)', () => {
  const mit = welt(21, { stufe0: false, hooks: true });
  const ohne = welt(21, { stufe0: false, hooks: false });
  assert.deepEqual(sim.availableBerths(mit.state, mit.ctx).map((b) => b.id), sim.availableBerths(ohne.state, ohne.ctx).map((b) => b.id));
  assert.equal(sim.availableBerths(mit.state, mit.ctx).length, A.startBoxen().length);
  for (let t = 0; t < 1500; t++) {
    sim.tick(mit.state, mit.ctx, 1);
    sim.tick(ohne.state, ohne.ctx, 1);
  }
  assert.equal(serialize(mit.state), serialize(ohne.state));
  assert.equal(mit.state.modules?.anfang, undefined);
});

// ---------------------------------------------------------------- Welle 2 (W2-19)

test('W2-19: Box zählt als belegt, solange ihr Gast noch ablegt (s01 F3)', () => {
  const { state } = welt(11);
  state.money = 1000;
  while (A.kaufen(state).ok) { /* Steg fertig bauen */ }
  const boxen = state.modules.anfang.boxen;
  assert.equal(boxen.length, A.startBoxen().length);
  assert.equal(A.gaesteDa(state), 0);
  // Drei liegen, einer legt gerade ab (departBoat hat ihn schon aus state.boats gelöscht)
  boxen.slice(1).forEach((id, i) => { state.berths[id] = `g${i}`; state.boats[`g${i}`] = { id: `g${i}`, status: 'moored', berthId: id }; });
  state.leaving = { [boxen[0]]: { boatId: 'weg', elapsed: 0, at: 0, off: true } };
  assert.equal(A.gaesteDa(state), boxen.length, 'die ablegende Box ist nicht frei');
  delete state.leaving[boxen[0]];
  assert.equal(A.gaesteDa(state), boxen.length - 1);
  // Wer an der Boje wartet, braucht auch eine Box
  state.boats.w = { id: 'w', status: 'waiting', berthId: null };
  assert.equal(A.gaesteDa(state), boxen.length);
});

test('W2-19: In Stufe 0 wünschen Gäste nichts, was man nicht bauen kann (s01 F16)', () => {
  const { state, ctx } = welt(5);
  const gesehen = new Map();
  spiele(state, ctx, { bis: 1800, ende: (s) => { for (const b of Object.values(s.boats)) if (A.aktiv(s)) gesehen.set(b.id, b.wishes?.length ?? 0); return !A.aktiv(s); } });
  assert.ok(gesehen.size > 0, 'es kamen Gastboote');
  for (const [id, n] of gesehen) assert.equal(n, 0, `Boot ${id} hat Wünsche in Stufe 0`);
});

test('W2-19: Der erste Spieltag regnet nie (cozy C1)', async () => {
  const { createScheduler } = await import('../web/js/events/scheduler.js');
  let regenSonst = 0;
  for (let seed = 1; seed <= 400; seed++) {
    const s = createScheduler({ seed });
    const w = s.weather(1);
    assert.equal(w.rain, 0, `Seed ${seed}`);
    assert.ok(w.sun >= 0.8, `Seed ${seed}: Sonne ${w.sun}`);
    if (s.weather(2).rain > 0) regenSonst++;
  }
  assert.ok(regenSonst > 0, 'an späteren Tagen regnet es weiter');
});

