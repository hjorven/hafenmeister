// W2-18 Hafenbüro, Leitstelle und Belegungsplan (docs/welle2-pakete.md, Welle-1-Funde buero B1, B3, C1, C5;
// s7 B5, B6, C4; s45 C6). Regeln ohne Browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { ECONOMY } from '../web/js/data/economy.js';
import * as R from '../web/js/features/belegungsplan-regeln.js';
import * as D from '../web/js/features/dauerlieger.js';
import { bueroKassiert } from '../web/js/regeln/hafengeld.js';
import { erstelleRegeln, neuerZustand, schaetzSatz } from '../web/js/services/rules.js';

function neu({ stage = 4, office = 4, buero } = {}) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) });
  const state = sim.applyTestStage(createState({ seed: 7, rules: ctx.rules }), ctx, stage, { buero });
  if (office != null) state.office = office;
  for (const p of Object.keys(ctx.rules.berthProjects)) if ((ctx.rules.berthProjects[p].stage ?? 1) <= stage) state.buildings[p] = 1;
  R.haengeEin((n, f) => sim.addHook(ctx, n, f), () => state);
  return { ctx, state };
}
const boot = (o) => ({ id: o.id ?? 'b', typeId: 'x', size: 'M', length: 9, beam: 3.2, draft: 1.4, motor: false, stationed: false, wishes: [], ...o });

test('Kassenautomat S und M sofort; Leitstelle kassiert L abends voll, XL bleibt beim Spieler (buero B3)', () => {
  const { ctx, state } = neu({ office: 2 });
  assert.deepEqual(ctx.rules.office.autoCollectAt, { S: 2, M: 2 });
  assert.equal(ctx.rules.office.autoCollect, 2);
  assert.deepEqual(ctx.rules.office.autoCollectSizes, ['S', 'M']);
  assert.equal(ctx.rules.office.eveningCollect, 4);
  assert.deepEqual(ctx.rules.office.eveningCollectSizes, ['L']);
  assert.equal(bueroKassiert(state, ctx, 'M'), true);
  assert.equal(bueroKassiert(state, ctx, 'L'), false);
  state.office = 1;
  assert.equal(bueroKassiert(state, ctx, 'S'), false);
  state.office = 4;
  assert.equal(sim.handCollectFor(state, ctx, 'L'), true, 'tagsüber holt der Spieler L selbst (Trinkgeld, Tagesziel)');
});

test('Leitstelle: liegengebliebenes L-Liegegeld abends voll, ohne Trinkgeld; XL geht in den Rundgang', () => {
  for (const office of [3, 4]) {
    const { ctx, state } = neu({ office });
    const liegt = (id, size) => {
      const platz = sim.availableBerths(state, ctx).find((b) => b.kind !== 'boje' && sim.isFree(state, b.id) && !b.reserved);
      state.boats[id] = { ...boot({ id, size }), status: 'moored', berthId: platz.id, pendingFee: 100, nights: 1, penalty: 0, wishesMet: 0, wishesTotal: 0 };
      state.berths[platz.id] = id;
    };
    liegt(801, 'L');
    liegt(802, 'XL');
    state.clock = ctx.rules.dayLength - 0.01;
    const ev = sim.tick(state, ctx, 0.05);
    const l = ev.find((e) => e.type === 'collected' && e.boatId === 801 && !e.round);
    if (office === 4) {
      assert.ok(l?.leitstelle, 'Leitstelle kassiert L');
      assert.ok(!l.tip);
      assert.equal(state.boats[801].pendingFee, 0);
      assert.ok(state.boats[802].pendingFee > 0, 'XL bleibt für den Spieler oder den Rundgang');
      assert.ok(!ev.some((e) => e.type === 'collected' && e.boatId === 802), 'XL nicht von der Leitstelle');
    } else {
      assert.equal(l, undefined, 'Hafenbüro ohne Leitstelle kassiert L nicht');
      assert.ok(state.boats[801].pendingFee > 0);
    }
  }
});

test('Belegungsplan "Dauer" hält höchstens so viele Plätze, wie Dauerplätze erlaubt sind (buero B1)', () => {
  const { ctx, state } = neu();
  const stege = R.planbareStege(state, ctx);
  const gross = stege.reduce((a, b) => (b.plaetze > a.plaetze ? b : a));
  const hoechst = D.hoechstZahl(state, ctx);
  assert.ok(gross.plaetze > 0 && hoechst > 0);
  R.setzePlan(state, ctx, gross.steg, 'dauer');
  const gehalten = R.dauerPlaetze(state, ctx);
  assert.equal(gehalten.size, Math.min(gross.plaetze, hoechst));
  const st = R.dauerStand(state, ctx, gross.steg);
  assert.deepEqual(st, { plaetze: gross.plaetze, gehalten: gehalten.size, vermietet: 0, hoechst });
  // Ein Gast: gehaltener Platz nur als letzte Wahl, die übrigen Plätze des Stegs sind normale Gastplätze
  const gast = boot({});
  const amSteg = sim.availableBerths(state, ctx).filter((b) => sim.jettyOf(b) === gross.steg && b.kind !== 'boje' && !b.reserved && b.size !== 'XXL');
  for (const b of amSteg) {
    const erwartet = gehalten.has(b.id) ? -R.REGELN.fremd : 0;
    assert.equal(R.scoreHook({ state, ctx, boat: gast, berth: b }), erwartet, b.id);
  }
  // Zweiter Dauer-Steg: es gibt keine weiteren Plätze, wenn die Obergrenze schon am ersten Steg erreicht ist
  const zweiter = stege.find((s) => s.steg !== gross.steg);
  R.setzePlan(state, ctx, zweiter.steg, 'dauer');
  assert.equal(R.dauerPlaetze(state, ctx).size, Math.min(gross.plaetze + zweiter.plaetze, hoechst));
  // Ein vermieteter Dauerplatz anderswo verkleinert, was der Plan hält
  R.setzePlan(state, ctx, zweiter.steg, 'alle');
  const anders = stege.find((s) => s.steg !== gross.steg);
  const frei = sim.availableBerths(state, ctx).find((b) => sim.jettyOf(b) === anders.steg && b.kind === 'box' && !b.reserved);
  D.dauerState(state).plaetze[frei.id] = { bootId: 9999 };
  assert.equal(R.dauerPlaetze(state, ctx).size, Math.min(gross.plaetze, hoechst - 1));
});

test('Bewerber fragen zuerst für gehaltene Plätze an', () => {
  const { ctx, state } = neu();
  const stege = R.planbareStege(state, ctx);
  R.setzePlan(state, ctx, stege[0].steg, 'dauer');
  const gehalten = [...R.dauerPlaetze(state, ctx)].filter((id) => sim.isFree(state, id));
  assert.ok(gehalten.length);
  let treffer = 0;
  const n = 60;
  for (let i = 0; i < n; i++) {
    D.dauerState(state).bewerber = [];
    const b = D.neuerBewerber(state, ctx);
    if (gehalten.some((id) => D.bewerberPasst(state, ctx, b, id))) treffer++;
  }
  assert.ok(treffer / n >= 0.75, `${treffer} von ${n} passen an einen gehaltenen Platz`);
});

test('XL-Plätze nehmen S und M nur als letzte Wahl (s7 C4), mit und ohne Belegungsplan', () => {
  const { ctx, state } = neu({ stage: 7, office: 0 });
  const e28 = ctx.berthById.E28;
  assert.equal(e28.size, 'XL');
  assert.equal(R.xlKopfHook({ boat: boot({ size: 'M' }), berth: e28 }), -R.REGELN.xlKlein);
  assert.equal(R.xlKopfHook({ boat: boot({ size: 'S' }), berth: e28 }), -R.REGELN.xlKlein);
  assert.equal(R.xlKopfHook({ boat: boot({ size: 'L' }), berth: e28 }), 0);
  assert.equal(R.xlKopfHook({ boat: boot({ size: 'XL' }), berth: e28 }), 0);
  assert.equal(R.xlKopfHook({ boat: boot({ size: 'M' }), berth: ctx.berthById.E01 }), 0);
  // Ganze Platzwahl: Ein M-Boot bekommt E27/E28 nicht, solange ein anderer Platz passt
  const m = boot({ id: 'm', size: 'M', length: 8, beam: 2.8, draft: 1.2, wishes: ['strom'] });
  state.boats[m.id] = { ...m, status: 'waiting' };
  const f = sim.fittingBerths(state, ctx, m.id);
  assert.ok(f.length > 2);
  assert.ok(!['E27', 'E28'].includes(f[0]), `bester Platz ${f[0]}`);
});

test('Testmodus ?stufe=n: Büro nur mit ?buero=k, frühere Hinweise gelten als gesehen (buero C5, s45 C6)', () => {
  assert.equal(neu({ stage: 4, office: null }).state.office, 0);
  assert.equal(neu({ stage: 4, office: null, buero: 4 }).state.office, 4);
  assert.equal(neu({ stage: 3, office: null, buero: 4 }).state.office, 3, 'Leitstelle gibt es erst ab Stufe 4');
  assert.equal(neu({ stage: 1, office: null, buero: 2 }).state.office, 0);
  assert.ok(neu({ stage: 4, office: null }).state.modules.einstieg.hinweise.includes('ruf'));
  const eins = sim.applyTestStage(createState({ seed: 1 }), sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) }), 1);
  assert.equal(eins.modules?.einstieg?.hinweise?.includes('ruf') ?? false, false, 'Stufe 1 lernt den Ruf noch kennen');
});

test('Wahlplatz-Wechsel: nicht am Ruf, Fenster bis zum zweiten Frühlingstag, Rechnung mit Wegfall (s7 B5, B6)', () => {
  const RS = erstelleRegeln();
  const z = neuerZustand();
  RS.bauen(z, 'laeden', { stufe: 7, ruf: 5, tag: 1 });
  // Erste Wahl braucht den Ruf
  assert.ok(RS.pruefe(z, 'hafenbad', { stufe: 7, ruf: 4.2, tag: 2 }).fehlt.includes('Ruf 4,4'));
  RS.bauen(z, 'hafenbad', { stufe: 7, ruf: 5, tag: 2 });
  // Wechsel zur Markthalle im Winter bei Ruf 4,2: geht
  const w = RS.pruefe(z, 'laeden', { stufe: 7, ruf: 4.2, winter: true });
  assert.deepEqual(w.fehlt, []);
  assert.equal(w.ok, true);
  // Frühjahr: Saisontag 1 und 2 ja, 3 nein, im Sommer ohne Saisontag nein
  for (const [tag, ok] of [[1, true], [2, true], [3, false]]) assert.equal(RS.pruefe(z, 'laeden', { stufe: 7, ruf: 5, saisonTag: tag }).ok, ok, `Saisontag ${tag}`);
  assert.deepEqual(RS.pruefe(z, 'laeden', { stufe: 7, ruf: 5 }).fehlt, ['Wechsel erst im Winter']);
  // Rechnung: Wegfall des Hafenbads wird abgezogen
  const tag = { wetter: 'sonne', boote: Array.from({ length: 30 }, (_, i) => ({ id: i + 1, klasse: 'M', antrieb: 'segel' })), ankuenfte: [] };
  const sch = RS.schaetzung(z, 'laeden', tag);
  assert.equal(sch.statt.id, 'hafenbad');
  assert.ok(sch.statt.proTag > 0, 'Hafenbad bringt an einem Sonnentag etwas');
  const ohne = neuerZustand();
  RS.bauen(ohne, 'laeden', { stufe: 7, ruf: 5, tag: 1 });
  const roh = RS.schaetzung(ohne, 'laeden', tag);
  assert.ok(Math.abs(sch.netto - (roh.proTag - sch.statt.proTag)) <= 2, `netto ${sch.netto}, roh ${roh.proTag}, weg ${sch.statt.proTag}`);
  const satz = schaetzSatz(sch);
  assert.match(satz, /^Statt Hafenbad: an einem Tag wie gestern/);
  assert.match(satz, sch.netto < 0 ? /weniger/ : /mehr|gleich/);
  assert.equal(schaetzSatz({ proTag: 0 }), null);
  assert.match(schaetzSatz({ proTag: 120, tage: 30 }), /^Bringt an einem Tag wie gestern etwa 120 € mehr, bezahlt sich in etwa 30 Tagen\.$/);
});
