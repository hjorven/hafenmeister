// Aufstieg feiern und Endlosspiel (docs/aufstieg.md, Paket P16): Regeln ohne Browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState, serialize, deserialize } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { SERVICES } from '../web/js/data/services.js';
import {
  aufstiegState, sichereChronik, stufeAbschliessen, starteEndlos, saisonStand, werteSaison,
  rang, nacht, neuInStufe, pruefeEndlos, sollFuer, hafenwert, kartenFuer, waehleKarte, tageswert, ruf2, zielText,
  neuDaten, plaetzeInStufe, bautenInStufe, regelnNeu, stufenName, regionUnter,
} from '../web/js/features/aufstieg.js';

function neu(seed = 5) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) });
  sim.addHook(ctx, 'night', nacht);
  sim.addHook(ctx, 'stageUp', ({ state, from, to }) => stufeAbschliessen(state, from, to));
  const state = createState({ seed });
  sichereChronik(state);
  return { ctx, state };
}

// Hafen ganz ausgebaut (kein Ausbau wartet mehr) und Region geschafft: dann beginnt das Endlosspiel (W2-25)
function ausgebaut(seed = 5) {
  const x = neu(seed);
  x.state.stage = x.ctx.rules.maxStage;
  x.state.regionDone = true;
  return x;
}

// Spielt n Tage: alle Wartenden werden zugewiesen, abends wird kassiert.
function spiele(state, ctx, tage) {
  const events = [];
  const ziel = state.day + tage;
  let schutz = 0;
  while (state.day < ziel && schutz++ < tage * 400) {
    events.push(...sim.tick(state, ctx, 2));
    events.push(...sim.autoAssign(state, ctx).events || []);
    if (state.phase === 'evening') events.push(...(sim.collectAll(state, ctx, true).events || []));
  }
  assert.ok(state.day >= ziel, 'Tage laufen');
  return events.concat([]);
}

test('Stufenaufstieg hält Zahlen der alten Stufe fest', () => {
  const { ctx, state } = neu();
  spiele(state, ctx, 6);
  const goal = ctx.rules.stageGoals[1];
  // Ziel erfüllen und ausbauen
  state.stageGuests = goal.guests;
  state.ratings = state.ratings.map(() => 5);
  state.money += goal.cost + 100;
  const gaeste = state.guests;
  const einnahmen = state.stats.totalIncome;
  assert.ok(gaeste > 0, 'es gab Gäste');
  const r = sim.advanceStage(state, ctx);
  assert.equal(r.ok, true);
  const m = aufstiegState(state);
  const e = m.stufen.find((s) => s.stufe === 1);
  assert.ok(e, 'Eintrag Stufe 1');
  assert.equal(e.abTag, 1);
  assert.equal(e.bisTag, state.day);
  assert.equal(e.gaeste, gaeste);
  assert.equal(e.einnahmen, einnahmen);
  assert.ok(e.besterTag > 0, 'bester Tag gemerkt');
  assert.equal(m.chronik[2].abTag, state.day);
  assert.equal(m.chronik[2].gaeste, gaeste);
});

test('Was die neue Stufe bringt, kommt aus den Spielzahlen', () => {
  const { ctx } = neu();
  const zwei = neuInStufe(ctx, 1, 2);
  assert.ok(zwei.some((t) => /Platz|Plätze/.test(t)), zwei.join(' | '));
  for (let n = 2; n <= ctx.rules.maxStage; n++) {
    for (const t of neuInStufe(ctx, n - 1, n)) assert.doesNotMatch(t, /^1 neue/);
  }
  assert.ok(zwei.some((t) => /\(M\)/.test(t)), 'M-Boote kommen ab Stufe 2');
  assert.ok(zwei.some((t) => /Stegprojekte/.test(t)));
  const drei = neuInStufe(ctx, 2, 3);
  assert.ok(drei.some((t) => /\(L\)/.test(t)));
  const fuenf = neuInStufe(ctx, 4, 5);
  assert.ok(fuenf.some((t) => /\(XL\)/.test(t)));
  for (let n = 2; n <= ctx.rules.maxStage; n++) {
    for (const t of neuInStufe(ctx, n - 1, n)) assert.equal(typeof t, 'string');
  }
});

// W2-27 (s45 B3, s23 C5, s7 C3, s01 F10): Regel, Bootsarten, Plätze ehrlich, Bauten wie in der Vorschau
test('Neu im Hafen: Plätze ehrlich aufgeteilt (Gäste, fest vergeben, Umbau)', () => {
  const { ctx, state } = neu();
  const zwei = plaetzeInStufe(ctx, 1, 2);
  // Stufe 2 bringt mit dem Ausbau nur den Fischerplatz F01: nicht für Gäste
  assert.deepEqual(zwei.gast, []);
  assert.deepEqual(zwei.fest, [{ art: 'fischer', n: 1 }]);
  const fuenf = plaetzeInStufe(ctx, 4, 5);
  assert.deepEqual(fuenf.gast, [{ art: 'kai', n: 1 }]);
  assert.deepEqual(fuenf.fest, [{ art: 'fischer', n: 2 }]);
  // Umbau beim Aufstieg 4 auf 5: Plätze fallen weg, Ersatz an denselben Stegen (B35, B36, D19)
  sim.applyTestStage(state, ctx, 5);
  const mitStand = plaetzeInStufe(ctx, 4, 5, state);
  assert.ok(mitStand.weg > 0 && mitStand.ersatz >= mitStand.weg, JSON.stringify(mitStand));
  const text = neuDaten(ctx, 4, 5, state).plaetze.join(' ');
  assert.match(text, /Ein neuer Platz für Gäste \(Kaiplatz für XL\)/);
  assert.match(text, /fest vergeben: 2 Fischerplätze/);
  assert.match(text, /umgebaut, dafür/);
});

test('Neu im Hafen: neue Regel je Stufe, höchstens zwei', () => {
  const { ctx } = neu();
  assert.match(regelnNeu(ctx, 4, ECONOMY.hafensignal.abStufe).join(' '), /Hafensignal/);
  assert.match(regelnNeu(ctx, 2, ECONOMY.flottillen.abStufe).join(' '), /Flottillen/);
  assert.match(regelnNeu(ctx, 0, 1).join(' '), /baust du selbst/);
  assert.deepEqual(regelnNeu(ctx, 1, 2).filter((t) => /baust du selbst/.test(t)), [], 'nur nach Stufe 0');
  for (let n = 1; n <= ctx.rules.maxStage; n++) assert.ok(regelnNeu(ctx, n - 1, n).length <= 2);
});

test('Neu im Hafen: Bootsarten, Stufe 0 bringt keine "neuen" kleinen Boote', () => {
  const { ctx } = neu();
  const vier = neuDaten(ctx, 3, 4).boote.join(' ');
  assert.match(vier, /Mehrrumpfboot/, 'Mehrrumpfboote kommen ab Stufe 4');
  assert.doesNotMatch(vier, /Seltener Besuch/);
  const eins = neuDaten(ctx, 0, 1);
  assert.deepEqual(eins.boote, [], eins.boote.join(' | '));
});

test('Neu zu bauen: Wahlplätze als "A oder B (nur eines)", Ausbauten getrennt', () => {
  const { ctx } = neu();
  const sieben = bautenInStufe(ctx, 7);
  assert.ok(sieben.wahl.some((w) => /Markthalle oder Hafenbad \(nur eines\)/.test(w)), sieben.wahl.join(' | '));
  assert.ok(!sieben.neu.includes('Ladenzeile mit Markthalle'), 'die Markthalle ist kein eigener neuer Bau');
  assert.ok(!sieben.neu.includes('Hafenbad'));
  const acht = bautenInStufe(ctx, 8);
  assert.ok(acht.mitDabei.includes('Fährlinie'), 'geschenkt mit dem Ausbau');
  // Dieselbe Quelle wie die Ausbau-Vorschau im Baumenü: jeder neue Service der Stufe steht drin
  for (let n = 1; n <= ctx.rules.maxStage; n++) {
    const b = bautenInStufe(ctx, n);
    const alle = [...b.neu, ...b.mitDabei, ...b.wahl.join(' ').split(' oder ')].join(' | ');
    for (const [id, d] of Object.entries(ECONOMY.services)) {
      if (d.abStufe !== n) continue;
      const name = SERVICES.find((x) => x.id === id)?.name;
      assert.ok(alle.includes(name), `Stufe ${n}: ${name} fehlt in ${alle}`);
    }
  }
});

test('Stufe 0 zu 1: Strand bekommt eine eigene Zeile, Stufe 1 zählt neu', () => {
  const { state } = neu();
  state.guests = 7;
  state.stats = { ...(state.stats || {}), totalIncome: 55, dayIncome: 0 };
  state.day = 3;
  const e = stufeAbschliessen(state, 0, 1);
  assert.equal(e.stufe, 0);
  assert.equal(e.gaeste, 7);
  assert.equal(e.einnahmen, 55);
  const m = aufstiegState(state);
  assert.equal(m.chronik[1].abTag, 3, 'Stufe 1 beginnt am Tag nach dem Strand neu');
  assert.equal(m.chronik[1].gaeste, 7);
  assert.equal(stufenName(0), 'Ein Poller am Strand');
  assert.match(regionUnter(state), /^Von „Ein Poller am Strand“/);
  assert.match(regionUnter(state, true), /Kreativmodus/);
});

test('Saisonziele wachsen mit der Vorsaison, nie unter dem Hafenwert', () => {
  const { ctx, state } = ausgebaut();
  const hw = hafenwert(state, ctx, 'gaeste');
  assert.ok(hw > 0, 'Hafenwert aus den Gastplätzen');
  // ohne Vorsaison: Hafenwert, auf 10 gerundet
  assert.equal(sollFuer(state, ctx, 'gaeste', null), Math.ceil(hw / 10) * 10);
  // gute Vorsaison: deren Ergebnis zählt
  assert.equal(sollFuer(state, ctx, 'gaeste', { gaeste: hw * 2, anteil: 1 }), Math.ceil((hw * 2) / 10) * 10);
  // schwache Vorsaison: nie unter dem Hafenwert
  assert.equal(sollFuer(state, ctx, 'gaeste', { gaeste: 1, anteil: 1 }), Math.ceil(hw / 10) * 10);
  // angebrochene Vorsaison taugt nicht als Maß
  assert.equal(sollFuer(state, ctx, 'gaeste', { gaeste: hw * 2, anteil: 0.4 }), Math.ceil(hw / 10) * 10);
  // anteilig bei spätem Start
  assert.ok(sollFuer(state, ctx, 'gaeste', null, 0.5) < sollFuer(state, ctx, 'gaeste', null));
  // Ruf: Vorsaison abgerundet, zwischen start und max
  const r = ECONOMY.endlos.ziele.ruf;
  assert.equal(sollFuer(state, ctx, 'ruf', { ruf: 4.876 }), 4.87);
  assert.equal(sollFuer(state, ctx, 'ruf', { ruf: 3 }), r.start);
  assert.equal(sollFuer(state, ctx, 'ruf', null), r.start);
  // Einnahmen: Hafenwert aus dem Tageswert der Stufe
  assert.ok(hafenwert(state, ctx, 'einnahmen') >= tageswert(state.stage) * 10);
});

test('Saisonkarten: drei zur Wahl, nie die Karte der Vorsaison, wechseln je Saison', () => {
  const alle = Object.keys(ECONOMY.endlos.karten);
  for (let n = 1; n <= 8; n++) {
    const k = kartenFuer(n, alle[n % alle.length]);
    assert.equal(k.length, 3);
    assert.equal(new Set(k).size, 3);
    assert.ok(!k.includes(alle[n % alle.length]), `Saison ${n}: ohne die Karte der Vorsaison`);
  }
  assert.notDeepEqual(kartenFuer(1), kartenFuer(2));
});

test('Ränge nach Sternen', () => {
  assert.equal(rang(0).titel, ECONOMY.endlos.raenge[0].titel);
  const letzter = ECONOMY.endlos.raenge.at(-1);
  assert.equal(rang(letzter.sterne + 100).titel, letzter.titel);
  assert.equal(rang(letzter.sterne + 100).naechster, null);
});

test('Endlosspiel: Start mitten in der Saison anteilig, spät erst nächste Saison', () => {
  const { ctx, state } = ausgebaut();
  state.day = 11; // Tag 11 der Saison
  const e = starteEndlos(state, ctx);
  assert.equal(e.saison, 1);
  assert.equal(e.wartet, false);
  const tage = ctx.rules.seasonDays;
  assert.ok(Math.abs(e.anteil - (tage - 10) / tage) < 1e-9);
  // zweimal starten ändert nichts
  assert.equal(starteEndlos(state, ctx), e);

  const b = ausgebaut();
  b.state.day = ctx.rules.seasonDays - 2; // nur noch 3 Tage
  const w = starteEndlos(b.state, b.ctx);
  assert.equal(w.wartet, true);
  const st = saisonStand(b.state, b.ctx);
  assert.equal(st.wartet, true);
  assert.equal(st.tageBisStart, ctx.rules.seasonDays + ctx.rules.winterDays - b.state.day + 1);
  assert.equal(st.vorschau.length, 2, 'Vorschau Gäste und Ruf');
});

test('Endlosspiel beginnt erst, wenn kein Ausbau mehr wartet; alte Stände in Stufe 6 bis 8 ruhen', () => {
  const { ctx, state } = neu();
  state.regionDone = true;
  state.stage = ctx.rules.regionStage ?? 6;
  assert.equal(starteEndlos(state, ctx), null, 'Stufe 6 nach der Regionsfeier: Ausbau zu Stufe 7 wartet');
  state.day = ctx.rules.seasonDays;
  nacht({ state, ctx, events: [] });
  assert.equal(aufstiegState(state).endlos, null, 'keine unsichtbaren Saisonziele');
  // alter Spielstand: Endlosspiel lief schon in Stufe 7 mit Sternen
  state.stage = 7;
  state.day = 2;
  aufstiegState(state).endlos = { saison: 3, jahr: 1, wartet: false, anteil: 1, start: { gaeste: 0 }, ziele: [], sterne: 7, bilanz: [{ saison: 2, erreicht: 3, von: 4 }] };
  assert.equal(pruefeEndlos(state, ctx), null);
  const m = aufstiegState(state);
  assert.equal(m.endlos, null);
  assert.equal(m.geparkt.sterne, 7, 'Sterne bleiben');
  assert.equal(saisonStand(state, ctx).aktiv, false);
  // ganz ausgebaut: es geht mit den alten Sternen weiter
  state.stage = ctx.rules.maxStage;
  const e = pruefeEndlos(state, ctx);
  assert.ok(e);
  assert.equal(e.sterne, 7);
  assert.equal(e.saison, 4);
  assert.equal(m.geparkt, null);
});

test('Saisonende wertet, gibt Sterne und Geld, Winter danach neue Ziele', () => {
  const { ctx, state } = ausgebaut();
  state.day = 1;
  starteEndlos(state, ctx);
  const m = aufstiegState(state);
  assert.equal(m.endlos.ziele.length, 2, 'ohne Karte nur Gäste und Ruf');
  assert.equal(m.endlos.karten.length, 3);
  const karte = m.endlos.karten.includes('grossschiffe') ? 'grossschiffe' : m.endlos.karten[0];
  assert.equal(waehleKarte(state, ctx, karte).ok, true);
  assert.equal(waehleKarte(state, ctx, m.endlos.karten[1]).ok, false, 'nur einmal wählen');
  assert.equal(m.endlos.ziele.length, 3);
  // Gäste erfüllen, Ruf verfehlen; die Karte nur, wenn es die Großschiffe sind
  state.guests += 5000;
  state.bigVisits = (state.bigVisits || 0) + 100;
  state.ratings = state.ratings.map(() => 1);
  const geld = state.money;
  state.day = ctx.rules.seasonDays; // letzter Saisontag
  const events = [];
  nacht({ state, ctx, events });
  const ende = events.find((e) => e.type === 'seasonEnd');
  assert.ok(ende, 'Saisonende gemeldet');
  const soll = karte === 'grossschiffe' ? 2 : 1;
  assert.equal(ende.erreicht, soll);
  assert.equal(ende.sterne, soll);
  assert.equal(ende.karte, karte);
  const je = Math.round((ECONOMY.endlos.belohnung.jeZiel * tageswert(state.stage)) / 100) * 100;
  assert.equal(state.money - geld, soll * je);
  assert.equal(m.endlos.wartet, true);
  assert.ok(m.endlos.vorsaison.gaeste >= 5000, 'Ergebnis gemerkt');
  // Winter: Stand wartet, am letzten Wintertag beginnt Saison 2, Soll aus der Vorsaison
  state.day = ctx.rules.seasonDays + ctx.rules.winterDays;
  const ev2 = [];
  nacht({ state, ctx, events: ev2 });
  const start = ev2.find((e) => e.type === 'seasonStart');
  assert.ok(start, 'neue Saison');
  assert.equal(start.saison, 2);
  assert.equal(start.jahr, 2);
  assert.ok(m.endlos.ziele.find((z) => z.art === 'gaeste').soll >= 5000);
  assert.ok(!m.endlos.karten.includes(karte), 'Karte der Vorsaison nicht wieder');
});

test('Saisonkarte: ohne Wahl nimmt das Hafenbüro am Wahltag die erste', () => {
  const { ctx, state } = ausgebaut();
  state.day = 1;
  starteEndlos(state, ctx);
  const e = aufstiegState(state).endlos;
  state.day = ECONOMY.endlos.wahlBisTag;
  const events = [];
  nacht({ state, ctx, events });
  assert.equal(e.karte, e.karten[0]);
  assert.ok(events.some((x) => x.type === 'seasonCard' && x.auto));
  assert.equal(e.ziele.length, 3);
});

test('Ruf: Anzeige und Vergleich passen zusammen (kein "4,5 von 4,5 nicht erreicht")', () => {
  assert.equal(ruf2(4.4999), 4.49);
  assert.equal(zielText({ art: 'ruf', ist: 4.4999, soll: 4.5 }), '4,49 von 4,50');
  // Übererfüllung sichtbar
  assert.equal(zielText({ art: 'gaeste', ist: 712, soll: 600 }), '712 von 600');
  const { ctx, state } = ausgebaut();
  starteEndlos(state, ctx);
  state.ratings = state.ratings.map(() => 5);
  const st = saisonStand(state, ctx);
  const ruf = st.ziele.find((z) => z.art === 'ruf');
  assert.equal(ruf.ok, ruf2(ruf.ist) >= ruf.soll);
});

test('Alle Ziele: Bonus obendrauf', () => {
  const { ctx, state } = ausgebaut();
  starteEndlos(state, ctx);
  const e = aufstiegState(state).endlos;
  waehleKarte(state, ctx, e.karten.includes('einnahmen') ? 'einnahmen' : e.karten.find((k) => k !== 'ohneAbweisung'));
  state.guests += 99999;
  state.stats.totalIncome += 9999999;
  state.bigVisits = 999;
  aufstiegState(state).xl += 999;
  state.ratings = state.ratings.map(() => 5);
  const geld = state.money;
  const ende = werteSaison(state, ctx, []);
  assert.equal(ende.erreicht, 3);
  const b = ECONOMY.endlos.belohnung;
  const tw = tageswert(state.stage);
  const r = (x) => Math.round((x * tw) / 100) * 100;
  assert.equal(state.money - geld, 3 * r(b.jeZiel) + r(b.alleZiele));
});

test('Nacht-Hook startet das Endlosspiel nach dem Laden und zählt XL-Gäste', () => {
  const { ctx, state } = ausgebaut();
  const xl = ctx.types.find((t) => t.size === 'XL');
  nacht({ state, ctx, events: [{ type: 'departed', typeId: xl.id }, { type: 'departed', typeId: xl.id, reason: 'rebuild' }] });
  const m = aufstiegState(state);
  assert.equal(m.xl, 1);
  assert.ok(m.endlos);
});

test('Spielstand mit Chronik und Endlosspiel übersteht Speichern und Laden', () => {
  const { ctx, state } = ausgebaut();
  starteEndlos(state, ctx);
  const geladen = deserialize(serialize(state));
  assert.deepEqual(geladen.modules.aufstieg, state.modules.aufstieg);
  assert.equal(saisonStand(geladen, ctx).aktiv, true);
});

test('Bester Tag zählt Einnahmen vor dem Aufstieg nicht zur neuen Stufe', () => {
  const { ctx, state } = neu();
  state.stats.dayIncome = 300;          // heute schon in Stufe 1 verdient
  aufstiegState(state).chronik[1].besterTag = 100;
  stufeAbschliessen(state, 1, 2);
  const m = aufstiegState(state);
  assert.equal(m.stufen[0].besterTag, 300, 'alte Stufe bekommt den Tag');
  state.stats.dayIncome = 340;          // nach dem Aufstieg kamen 40 € dazu
  nacht({ state: Object.assign(state, { stage: 2 }), ctx, events: [] });
  assert.equal(m.chronik[2].besterTag, 40);
});

test('Saisonbelohnung wird als eigene Einnahme gebucht und steht im Tagesabschluss', () => {
  const { ctx, state } = ausgebaut();
  starteEndlos(state, ctx);
  state.guests += 99999;
  const vorher = { geld: state.money, gesamt: state.stats.totalIncome };
  state.day = ctx.rules.seasonDays;
  const events = [];
  nacht({ state, ctx, events });
  const ende = events.find((e) => e.type === 'seasonEnd');
  assert.ok(ende.belohnung > 0);
  assert.equal(state.money - vorher.geld, ende.belohnung);
  assert.equal(state.stats.totalIncome - vorher.gesamt, ende.belohnung);
  assert.ok(sim.QUELLEN.includes('saisonziele'));
  const bericht = sim.tagesbericht(state, ctx);
  assert.equal(bericht.einnahmen.saisonziele, ende.belohnung);
});
