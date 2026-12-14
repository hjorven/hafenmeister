// Belegungsplan je Steg (P70, features/belegungsplan-regeln.js, docs/hafenstadt.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { ECONOMY } from '../web/js/data/economy.js';
import * as R from '../web/js/features/belegungsplan-regeln.js';

function neu({ stage = 7, office = 4 } = {}) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) });
  const state = sim.applyTestStage(createState({ seed: 11, rules: ctx.rules }), ctx, stage);
  state.office = office;
  const ab = R.haengeEin((n, f) => sim.addHook(ctx, n, f), () => state);
  return { ctx, state, ab };
}
const boot = (o) => ({ id: o.id ?? 'b', typeId: 'x', size: 'M', length: 9, beam: 3.2, draft: 1.4, motor: false, stationed: false, wishes: [], ...o });

test('Zahlen: Belegungsplan ab Stufe 4 mit der Hafenleitstelle (P93, vorher Stufe 7)', () => {
  assert.equal(R.REGELN.abStufe, 4);
  assert.equal(ECONOMY.hafenbuero.stufen[R.REGELN.office - 1].name, 'Hafenleitstelle');
  assert.equal(ECONOMY.hafenbuero.stufen[R.REGELN.office - 1].abStufe, R.REGELN.abStufe, 'kommt mit der Leitstelle');
  assert.ok(R.REGELN.fremd > R.REGELN.vorrang && R.REGELN.vorrang > 0 && R.REGELN.anker > 0);
});

test('Freischaltung: erst Stufe 4 und Hafenleitstelle; davor gilt überall "alle"', () => {
  for (const [stage, office, frei] of [[3, 4, false], [4, 3, false], [4, 4, true], [6, 4, true], [7, 3, false], [7, 4, true]]) {
    const { ctx, state } = neu({ stage, office });
    assert.equal(R.freigeschaltet(state), frei, `Stufe ${stage}, Büro ${office}`);
    const r = R.setzePlan(state, ctx, 'A', 'segler');
    assert.equal(r.ok, frei);
    if (!frei) {
      assert.equal(r.grund, stage < 4 ? 'stufe' : 'leitstelle');
      state.modules.belegungsplan = { stege: { A: 'segler' } };   // alter oder fremder Spielstand
      assert.equal(R.planVon(state, 'A'), 'alle', 'gilt erst mit Freischaltung');
    }
  }
});

test('Planbare Stege: Gaststege der Stufe 7 mit Steg E, ohne Bojen, Pieren und feste Plätze', () => {
  const { ctx, state } = neu();
  const ids = R.planbareStege(state, ctx).map((s) => s.steg);
  for (const s of ['A', 'B', 'C', 'D', 'E', 'Y']) assert.ok(ids.includes(s), s);
  for (const s of ['P', 'MA', 'SK', 'FK', 'F']) assert.ok(!ids.includes(s), `${s} hat keinen Plan`);
  assert.equal(R.setzePlan(state, ctx, 'P', 'gross').grund, 'steg');
  assert.equal(R.setzePlan(state, ctx, 'E', 'quatsch').grund, 'plan');
});

test('Setzen, Durchtippen, zurück auf "alle" löscht den Eintrag; Spielstand bleibt einfaches JSON', () => {
  const { ctx, state } = neu();
  let p = 'alle';
  const gesehen = [];
  for (let i = 0; i < R.PLAENE.length; i++) {
    p = R.naechsterPlan(p);
    assert.ok(R.setzePlan(state, ctx, 'E', p).ok);
    gesehen.push(R.planVon(state, 'E'));
  }
  assert.deepEqual(gesehen, ['segler', 'motor', 'gross', 'dauer', 'alle']);
  assert.deepEqual(state.modules.belegungsplan, { stege: {} });
  R.setzePlan(state, ctx, 'E', 'gross');
  const kopie = JSON.parse(JSON.stringify(state));
  assert.equal(R.planVon(kopie, 'E'), 'gross');
  assert.equal(R.planVon({ ...kopie, modules: { belegungsplan: 'kaputt' } }, 'E'), 'alle');
});

test('Passregel des Plans: Segler, Motor, groß, Dauerlieger', () => {
  const segler = boot({}), motor = boot({ motor: true }), gross = boot({ size: 'L' }), xl = boot({ size: 'XL', motor: true }), dauer = boot({ dauer: true, stationed: true });
  assert.ok(R.passt('segler', segler) && !R.passt('segler', motor));
  assert.ok(R.passt('motor', motor) && !R.passt('motor', segler));
  assert.ok(R.passt('gross', gross) && R.passt('gross', xl) && !R.passt('gross', segler));
  assert.ok(R.passt('dauer', dauer) && !R.passt('dauer', segler));
  for (const p of R.PLAENE) assert.ok(R.passt(p.id, dauer), `Dauerlieger behält seinen Platz (${p.id})`);
});

test('Platzwahl: passender Steg zuerst, fremder Plan nur als letzte Wahl; der Spieler darf trotzdem', () => {
  const { ctx, state } = neu();
  const b = boot({ id: 'm1', motor: true, size: 'L', length: 12, beam: 4, draft: 1.5 });
  state.boats[b.id] = { ...b, status: 'waiting' };
  const vorher = sim.fittingBerths(state, ctx, b.id);
  assert.ok(vorher.length > 5);
  // Alle Stege bis auf E nur für Segler, E nur für große Boote
  for (const s of R.planbareStege(state, ctx)) R.setzePlan(state, ctx, s.steg, s.steg === 'E' ? 'gross' : 'segler');
  const nachher = sim.fittingBerths(state, ctx, b.id);
  assert.deepEqual([...nachher].sort(), [...vorher].sort(), 'kein Platz fällt weg, nur die Reihenfolge');
  assert.equal(sim.jettyOf(ctx.berthById[nachher[0]]), 'E', 'erste Wahl am Steg für große Boote');
  const ersterFremd = nachher.findIndex((id) => sim.jettyOf(ctx.berthById[id]) !== 'E');
  assert.ok(nachher.slice(ersterFremd).every((id) => sim.jettyOf(ctx.berthById[id]) !== 'E'), 'fremde Stege alle hinten');
  // E auf Segler: das Motorboot nimmt einen fremden Steg, wenn nichts anderes frei ist
  for (const s of R.planbareStege(state, ctx)) R.setzePlan(state, ctx, s.steg, 'segler');
  assert.ok(sim.fittingBerths(state, ctx, b.id).length > 0, 'letzte Wahl bleibt möglich');
});

test('Doppelboxen gehören zum Steg ihrer Boxen und folgen dessen Plan', () => {
  const { ctx, state } = neu();
  const d = HAFEN.plaetze.find((p) => p.doppel && p.stufen.includes(7));
  assert.ok(d, 'Doppelbox in Stufe 7');
  const berth = ctx.berthById[d.id];
  assert.equal(sim.jettyOf(berth), d.steg);
  R.setzePlan(state, ctx, d.steg, 'motor');
  const kat = boot({ size: 'L', length: 12, beam: 7.2, draft: 1.2 });
  assert.equal(R.scoreHook({ state, boat: kat, berth }), -R.REGELN.fremd);
  assert.equal(R.scoreHook({ state, boat: { ...kat, motor: true }, berth }), R.REGELN.vorrang);
});

test('Bewertung: Gast unter Gleichgesinnten gibt Anker mehr, sonst nichts', () => {
  const { ctx, state } = neu();
  const e = ctx.berthById.E01;
  const segler = boot({ size: 'L', berthId: 'E01' });
  const ohne = sim.ratingParts(ctx, segler).comfort;
  R.setzePlan(state, ctx, 'E', 'segler');
  assert.equal(Math.round((sim.ratingParts(ctx, segler).comfort - ohne) * 100) / 100, R.REGELN.anker);
  R.setzePlan(state, ctx, 'E', 'motor');
  assert.equal(sim.ratingParts(ctx, segler).comfort, ohne, 'gegen den Plan: kein Bonus, kein Abzug');
  R.setzePlan(state, ctx, 'E', 'dauer');
  assert.equal(sim.ratingParts(ctx, segler).comfort, ohne);
  assert.ok(e);
});

test('Ganze Tage in Stufe 7 mit Plan: Leitstelle legt Boote nach Plan, Hafen bleibt voll nutzbar', () => {
  const run = (mitPlan) => {
    const { ctx, state } = neu();
    state.money = 1e6;
    for (const p of Object.keys(ctx.rules.berthProjects)) state.buildings[p] = 1;
    if (mitPlan) { R.setzePlan(state, ctx, 'E', 'gross'); R.setzePlan(state, ctx, 'A', 'motor'); R.setzePlan(state, ctx, 'B', 'segler'); }
    let gegen = 0, gesamt = 0, gaeste = 0;
    const ziel = state.day + 4;
    let schutz = 0;
    while (state.day < ziel && schutz++ < 4000) {
      sim.tick(state, ctx, 2);
      sim.autoAssign(state, ctx);
      if (state.phase === 'evening') {
        for (const [id, bid] of Object.entries(state.berths)) {
          const boat = state.boats[bid], berth = ctx.berthById[id];
          if (!boat || !berth || boat.dauer || boat.stationed || berth.kind === 'boje') continue;
          gesamt++;
          if (!R.passt(R.planVon(state, sim.jettyOf(berth)), boat)) gegen++;
        }
        sim.collectAll(state, ctx, true);
      }
    }
    gaeste = state.guests;
    return { gegen, gesamt, gaeste };
  };
  const ohne = run(false), mit = run(true);
  assert.ok(mit.gesamt > 0);
  assert.ok(mit.gegen / mit.gesamt < 0.2, `gegen den Plan ${mit.gegen} von ${mit.gesamt}`);
  assert.ok(mit.gaeste >= ohne.gaeste * 0.9, `Gäste mit Plan ${mit.gaeste}, ohne ${ohne.gaeste}`);
});

test('Stufe 4 bis 6: planbare Stege ohne Steg E, Plan wirkt auf die Platzwahl', () => {
  for (const stage of [4, 5, 6]) {
    const { ctx, state } = neu({ stage });
    for (const p of Object.keys(ctx.rules.berthProjects)) state.buildings[p] = 1;
    const ids = R.planbareStege(state, ctx).map((s) => s.steg);
    assert.ok(ids.length >= 3, `Stufe ${stage}: ${ids}`);
    assert.ok(!ids.includes('E'), `Stufe ${stage}: Steg E gibt es erst ab Stufe 7`);
    for (const s of ['P', 'MA', 'SK', 'FK', 'F']) assert.ok(!ids.includes(s), `${s} hat keinen Plan`);
    const b = boot({ id: 'm4', motor: true, size: 'M', length: 9, beam: 3.2 });
    state.boats[b.id] = { ...b, status: 'waiting' };
    for (const s of ids) R.setzePlan(state, ctx, s, s === ids[1] ? 'motor' : 'segler');
    const f = sim.fittingBerths(state, ctx, b.id);
    if (f.some((id) => sim.jettyOf(ctx.berthById[id]) === ids[1])) assert.equal(sim.jettyOf(ctx.berthById[f[0]]), ids[1], `Stufe ${stage}: Motorsteg zuerst`);
  }
});

test('Zählung: wer weist zu (Spieler, Leitstelle, selbst) und Klemmbrett, wenn der Plan einen Wunsch kostet', () => {
  const { ctx, state } = neu({ stage: 4 });
  for (const p of Object.keys(ctx.rules.berthProjects)) state.buildings[p] = 1;
  assert.deepEqual(R.zuweisungHeute(state), { spieler: 0, leitstelle: 0, selbst: 0, statt: 0 });
  // Ein Gast, der Strom will: Stege mit Strom bekommen einen fremden Plan
  // Steg B ohne Stromsäulen (rules.jettyPowerBuildings), die anderen Stege haben Strom
  const [stromSteg, stromBau] = Object.entries(ctx.rules.jettyPowerBuildings)[0];
  state.facilities[stromBau] = 0;
  const probe = boot({ size: 'M', length: 8, beam: 3, wishes: ['strom'] });
  const gast = (b) => b.kind !== 'boje' && b.kind !== 'anker' && !b.reserved && b.size !== 'XXL' && sim.fits(probe, b, ctx.rules, state.stage);
  const strom = sim.availableBerths(state, ctx).filter((b) => gast(b) && sim.berthWishHits(state, ctx, probe, b) > 0);
  const ohne = sim.availableBerths(state, ctx).filter((b) => gast(b) && sim.berthWishHits(state, ctx, probe, b) === 0);
  assert.ok(strom.length && ohne.length, `Stufe 4 hat Plätze mit und ohne Strom (Steg ${stromSteg})`);
  const stromStege = new Set(strom.map((b) => sim.jettyOf(b)));
  const freieStege = [...new Set(ohne.map((b) => sim.jettyOf(b)))].filter((s) => !stromStege.has(s));
  assert.ok(freieStege.length, 'ein Steg ganz ohne Strom');
  for (const s of R.planbareStege(state, ctx)) R.setzePlan(state, ctx, s.steg, stromStege.has(s.steg) ? 'dauer' : 'alle');
  const g = boot({ id: 900, size: 'M', length: 8, beam: 3, wishes: ['strom'] });
  state.boats[g.id] = { ...g, status: 'waiting', nights: 1 };
  state.queue.push(g.id);
  const ev = sim.autoAssign(state, ctx);
  const m = ev.find((e) => e.type === 'moored' && e.boatId === g.id);
  assert.ok(m, 'Leitstelle legt den Gast');
  assert.ok(!stromStege.has(sim.jettyOf(ctx.berthById[m.berthId])), 'nach Plan, nicht an den Stromsteg');
  assert.ok(m.leitstelleStatt, 'Klemmbrett: an einem anderen Platz wäre Strom frei gewesen');
  assert.ok(state.boats[g.id].leitstelleStatt?.platz);
  let z = R.zuweisungHeute(state);
  assert.equal(z.leitstelle, 1);
  assert.equal(z.statt, 1);
  // Der Spieler legt um: das Zeichen fällt weg
  const r = sim.relocateGuest(state, ctx, g.id, m.leitstelleStatt);
  assert.ok(r.ok, r.reason);
  assert.equal(state.boats[g.id].leitstelleStatt, undefined);
  // Der Spieler weist selbst zu
  const h = boot({ id: 901, size: 'M', length: 8, beam: 3 });
  state.boats[h.id] = { ...h, status: 'waiting', nights: 1 };
  state.queue.push(h.id);
  assert.ok(sim.assign(state, ctx, h.id, sim.fittingBerths(state, ctx, h.id)[0]).ok);
  z = R.zuweisungHeute(state);
  assert.equal(z.spieler, 1);
  assert.equal(z.leitstelle, 1);
  // Ohne Plan: kein Zeichen
  for (const s of R.planbareStege(state, ctx)) R.setzePlan(state, ctx, s.steg, 'alle');
  const k = boot({ id: 902, size: 'M', length: 8, beam: 3, wishes: ['strom'] });
  state.boats[k.id] = { ...k, status: 'waiting', nights: 1 };
  state.queue.push(k.id);
  const ev2 = sim.autoAssign(state, ctx);
  const m2 = ev2.find((e) => e.type === 'moored' && e.boatId === k.id);
  assert.ok(m2 && !m2.leitstelleStatt, 'ohne Plan erfüllt die Leitstelle den Wunsch');
  // Tagesbericht hebt die Zählung auf
  assert.deepEqual(sim.tagesbericht(state, ctx).zuweisung, { spieler: 1, leitstelle: 2, selbst: 0, statt: 1 });
});
