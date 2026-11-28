// Paket P67 (docs/ausbau-stufe-7-20.md Abschnitt 6.1): Stufe-6-Annahmen gelöst.
// Prüft mit einer Test-Stufe 7, die es nur hier gibt, dass Regeln, Tabellen und Bildgrenzen
// eine weitere Stufe vertragen, und dass sich mit den echten Daten (Stufe 1 bis 6) nichts ändert.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { BILD_MAX_STUFE, bildStufe } from '../web/js/data/stufen-grenzen.js';
import { stufenWert, hoechsteStufe } from '../web/js/data/stufen-werte.js';
import { festePunkte } from '../web/js/render/landschaft/karte.js';
import { setzeBild, dorfPlan, dorfWachstum, hafenortZeile } from '../web/js/render/landschaft/vielfalt.js';
import { klugeWahl } from '../web/js/features/preisstufe-regeln.js';
import { zufahrtTiefe } from '../web/js/features/gezeiten-regeln.js';

// ---------------------------------------------------------------- Testdaten mit Stufe 7

/** economy.js mit einer Test-Stufe 7: Stufe 6 bekommt einen Ausbau, Stufe 7 ein eigenes Ausbauziel nicht. */
function economyMitStufe7({ verbund = false } = {}) {
  const E = structuredClone(ECONOMY);
  const s6 = E.stufen.find((s) => s.stufe === 6);
  s6.ziel = { ...s6.ziel, gaeste: 100 };   // ruf gilt für Abschluss und Ausbau zugleich (4,5)
  s6.ausbau = { id: 'test-stufe7', name: 'Test-Ausbau', kosten: 1000, bautage: 0, plaetze: [] };
  E.stufen.push({ stufe: 7, name: 'Test-Stufe 7', ankuenfte: s6.ankuenfte, mix: { ...s6.mix }, ziel: { gaeste: 999, ruf: 4.6 }, ausbau: null });
  if (verbund) E.verbund = { abschlussStufe: 6 };
  return E;
}

/** harbor.js mit Stufe 7 = Stufe 6 (alle Plätze und Stege bleiben, wie es P70 verlangt). */
function hafenMitStufe7() {
  const H = structuredClone(HAFEN);
  H.stufen[7] = structuredClone(H.stufen[6]);
  for (const p of H.plaetze) {
    if (p.stufen?.includes(6)) p.stufen.push(7);
    if (p.lage?.[6]) p.lage[7] = p.lage[6];
  }
  return H;
}

function neu(E = ECONOMY, H = HAFEN, seed = 7) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: H, rules: sim.rulesFromEconomy(E) });
  const state = createState({ seed });
  return { ctx, state };
}

function spiele(state, ctx, tage) {
  const ziel = state.day + tage;
  const events = [];
  let schutz = 0;
  while (state.day < ziel && schutz++ < tage * 400) {
    events.push(...sim.tick(state, ctx, 2));
    events.push(...(sim.autoAssign(state, ctx).events || []));
    if (state.phase === 'evening') events.push(...(sim.collectAll(state, ctx, true).events || []));
  }
  assert.ok(state.day >= ziel, 'Tage laufen');
  return events;
}

// ---------------------------------------------------------------- Echte Daten: nichts ändert sich

test('Echte Daten: Abschlussstufe ist 6, letzte Stufe ist 6, Bildgrenze 6', () => {
  const r = sim.rulesFromEconomy(ECONOMY);
  assert.equal(r.maxStage, 6);
  assert.equal(r.regionStage, 6);
  assert.equal(ECONOMY.verbund?.abschlussStufe, 6, 'economy.js nennt die Abschlussstufe selbst');
  assert.deepEqual(r.regionGoal, { bigVisits: 6, reputation: 4.5, allBerths: true });
  assert.equal(r.stageGoals[6], undefined, 'Stufe 6 hat kein Ausbauziel');
  assert.equal(BILD_MAX_STUFE, 6);
});

test('Echte Daten: Stufe 6 verhält sich wie vorher (Abschlussziel, kein Ausbau darüber)', () => {
  const { ctx, state } = neu();
  sim.applyTestStage(state, ctx, 6);
  assert.equal(state.regionDone, undefined, 'Testmodus Stufe 6 hat die Region noch nicht geschafft');
  assert.deepEqual(sim.canAdvanceStage(state, ctx).missing, ['max']);
  assert.equal(sim.regionGoal(state, ctx).active, true);
  sim.applyTestStage(state, ctx, 99);
  assert.equal(state.stage, 6, '?stufe=99 endet bei der letzten Stufe');
});

test('bildStufe: ganze Zahl von 1 bis zur höchsten gezeichneten Stufe', () => {
  assert.equal(bildStufe(7), 6);
  assert.equal(bildStufe(20), 6);
  assert.equal(bildStufe(0), 1);
  assert.equal(bildStufe(-3), 1);
  assert.equal(bildStufe(null), 1);
  assert.equal(bildStufe(undefined), 1);
  assert.equal(bildStufe('abc'), 1);
  assert.equal(bildStufe(NaN), 1);
  assert.equal(bildStufe('4'), 4);
  assert.equal(bildStufe(3.4), 3);
  assert.equal(bildStufe(5, 4), 4, 'Tabelle mit weniger Stufen begrenzt');
  assert.equal(bildStufe(5, 9), 5, 'Tabelle mit mehr Stufen als harbor.js begrenzt nicht darüber');
});

test('stufenWert: fehlende Stufe nimmt die höchste darunter, nie undefined', () => {
  const t = { 1: 10, 2: 20, 6: 60 };
  assert.equal(stufenWert(t, 1), 10);
  assert.equal(stufenWert(t, 6), 60);
  assert.equal(stufenWert(t, 7), 60);
  assert.equal(stufenWert(t, 20), 60);
  assert.equal(stufenWert(t, 4), 20);
  assert.equal(stufenWert({ 3: 0.1 }, 2), 0, 'vor der ersten Stufe der Tabelle: sonst');
  assert.equal(stufenWert({ 3: 0.1 }, 2, 5), 5);
  assert.equal(stufenWert({ 1: 0, 6: 0 }, 7, 9), 0, '0 ist ein Wert, kein Loch');
  assert.equal(stufenWert(null, 3, 1), 1);
  assert.equal(stufenWert(undefined, 3), 0);
  assert.equal(hoechsteStufe({ 1: 1, 6: 1 }), 6);
  assert.equal(hoechsteStufe([0, 1, 2, 3]), 3);
  assert.equal(hoechsteStufe({}), 1);
});

test('Alle Tabellen je Stufe in economy.js liefern für Stufe 7 bis 20 eine Zahl', () => {
  const tabellen = {
    'warten.plaetze': ECONOMY.warten?.plaetze,
    'kurzhalt.anteil': ECONOMY.kurzhalt?.anteil,
    'angebotWunsch.anteil': ECONOMY.angebotWunsch?.anteil,
    'tagesziele.geld': ECONOMY.tagesziele?.geld,
    'flottillen.anteil': ECONOMY.flottillen?.anteil,
    'havarie.anteil': ECONOMY.havarie?.anteil,
    'seltenerBesuch.anteil': ECONOMY.seltenerBesuch?.anteil,
    'fotoauftraege.honorar': ECONOMY.fotoauftraege?.honorar,
    'nordsee.zufahrt': ECONOMY.nordsee?.zufahrt,
    'regatta.vorbereiten.plaetze': ECONOMY.ereignisse?.regatta?.vorbereiten?.plaetze,
  };
  for (const [name, t] of Object.entries(tabellen)) {
    assert.ok(t, `${name} gibt es`);
    for (let s = 7; s <= 20; s++) {
      const v = stufenWert(t, s);
      assert.equal(typeof v, 'number', `${name} Stufe ${s}`);
      assert.equal(v, t[6], `${name} Stufe ${s} wie Stufe 6`);
    }
  }
  // Nordsee (P57): die Zufahrt sucht selbst die höchste Stufe darunter
  assert.equal(zufahrtTiefe({ stage: 7 }), zufahrtTiefe({ stage: 6 }));
  assert.equal(zufahrtTiefe({ stage: 12 }), zufahrtTiefe({ stage: 6 }));
});

test('Gelände und Dorf: Stufe 7 zeigt bis zum Bau von P70 genau Stufe 6', () => {
  assert.deepEqual(festePunkte(7), festePunkte(6));
  for (const nr of [0, 3, 9]) {
    setzeBild(nr);
    const plan = dorfPlan();
    assert.deepEqual(dorfWachstum(plan, 7), dorfWachstum(plan, 6), `Stegbild ${nr}: Dorf`);
    assert.deepEqual(hafenortZeile(7), hafenortZeile(6), `Stegbild ${nr}: Hafenort`);
  }
  setzeBild(0);
});

// ---------------------------------------------------------------- Test-Stufe 7

test('Test-Stufe 7: Abschluss der Region bleibt in Stufe 6', () => {
  for (const verbund of [false, true]) {
    const r = sim.rulesFromEconomy(economyMitStufe7({ verbund }));
    assert.equal(r.maxStage, 7);
    assert.equal(r.regionStage, 6, `verbund=${verbund}`);
    assert.deepEqual(r.regionGoal, { bigVisits: 6, reputation: 4.5, allBerths: true });
    assert.equal(r.stageGoals[6].project, 'test-stufe7');
  }
  // verbund.abschlussStufe gewinnt, wenn gesetzt (aber nie über die letzte Stufe)
  const E = economyMitStufe7();
  E.verbund = { abschlussStufe: 9 };
  assert.equal(sim.rulesFromEconomy(E).regionStage, 7);
});

test('Test-Stufe 7: erst Regionsabschluss, dann Ausbau auf 7; Plätze bleiben', () => {
  const { ctx, state } = neu(economyMitStufe7(), hafenMitStufe7());
  sim.applyTestStage(state, ctx, 6);
  spiele(state, ctx, 2);
  // Vor dem Abschluss: kein Ziel über Stufe 6, Hafenziel zeigt das Abschlussziel
  let adv = sim.canAdvanceStage(state, ctx);
  assert.deepEqual(adv.missing, ['region']);
  assert.equal(adv.goal, undefined, 'Bauen zeigt Stufe 7 noch nicht');
  assert.equal(sim.regionGoal(state, ctx).active, true);
  state.stageGuests = 500; state.ratings = state.ratings.map(() => 5); state.money += 50000;
  assert.equal(sim.advanceStage(state, ctx).ok, false);
  assert.equal(sim.advanceStage(state, ctx, { prepaid: true }).ok, false, 'auch nicht über Bauabschnitte');
  assert.equal(state.stage, 6);
  // Abschluss: alle Plätze bauen, Ruf, sechs große Besuche
  for (const p of ctx.rules.jettyProjects) state.buildings[p.id] = 1;
  let done = [];
  for (let i = 0; i < 6; i++) done.push(...sim.addBigVisit(state, ctx));
  assert.equal(done.filter((e) => e.type === 'regionDone').length, 1, `Regionsabschluss in Stufe 6 (fehlt: ${sim.regionGoal(state, ctx).missing})`);
  assert.equal(state.regionDone, true);
  // Danach erscheint der Ausbau auf Stufe 7
  adv = sim.canAdvanceStage(state, ctx);
  assert.equal(adv.ok, true, `fehlt: ${adv.missing}`);
  assert.equal(adv.goal.project, 'test-stufe7');
  const liegend = sim.mooredBoats(state).length;
  const r = sim.advanceStage(state, ctx);
  assert.equal(r.ok, true);
  assert.equal(state.stage, 7);
  assert.equal(r.events.filter((e) => e.type === 'berthGone' || e.type === 'guestLeft').length, 0, 'keine Plätze verschwinden');
  assert.equal(sim.mooredBoats(state).length, liegend, 'alle liegenden Boote bleiben');
  // In Stufe 7: kein zweiter Regionsabschluss, letzte Stufe erreicht
  done = sim.addBigVisit(state, ctx);
  assert.equal(done.length, 0);
  assert.deepEqual(sim.canAdvanceStage(state, ctx).missing, ['max']);
  assert.equal(sim.regionGoal(state, ctx).done, true);
});

test('Test-Stufe 7: Tage laufen mit Ankünften, Warteplätzen und Kurzhaltern wie in Stufe 6', () => {
  const { ctx, state } = neu(economyMitStufe7(), hafenMitStufe7(), 11);
  sim.applyTestStage(state, ctx, 7);
  assert.equal(state.stage, 7);
  assert.equal(state.regionDone, true, '?stufe=7: Region gilt als geschafft');
  assert.equal(sim.waitSpotCount(state, ctx), ctx.rules.queue.spots[6]);
  const events = spiele(state, ctx, 4);
  const angekommen = events.filter((e) => e.type === 'arrived' || e.type === 'arrival').length;
  assert.ok(sim.mooredBoats(state).length > 0 || angekommen > 0, 'in Stufe 7 kommen Boote');
  assert.ok(Number.isFinite(state.money), 'Kasse bleibt eine Zahl');
  assert.ok(Number.isFinite(sim.reputation(state)), 'Ruf bleibt eine Zahl');
  for (const b of Object.values(state.boats)) assert.ok(!b.berthId || ctx.berthById[b.berthId], `${b.id} liegt an einem bekannten Platz`);
});

test('Test-Stufe 7: Bots sparen wie bisher vor dem Seehafen (Preisstufe)', () => {
  const { ctx, state } = neu(economyMitStufe7(), hafenMitStufe7());
  sim.applyTestStage(state, ctx, 6);
  assert.equal(klugeWahl(state, ctx), 'gehoben', 'in der Abschlussstufe gehoben wie heute');
  sim.applyTestStage(state, ctx, 5);
  const heute = neu();
  sim.applyTestStage(heute.state, heute.ctx, 5);
  assert.equal(klugeWahl(state, ctx), klugeWahl(heute.state, heute.ctx), 'Stufe 5 wählt wie mit den echten Daten');
});
