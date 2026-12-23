// Tagesziele (docs/neue-features.md, Abschnitt 6): Logik ohne Browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { ECONOMY } from '../web/js/data/economy.js';
import {
  neueKarten, waehle, gewaehlt, werteAus, zielState, text, VORLAGEN, DEKO, lage, tageswechsel, migriereZiele,
  gibBelohnung, loeseGutschein, seltenerGastHook, selteneArten, belohnungText, neueWoche,
} from '../web/js/features/tagesziele.js';

function neu(seed = 3, stufe = 1) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) });
  const state = createState({ seed, rules: ctx.rules });
  state.stage = stufe;
  // Stufe 1 hat in den ersten Tagen noch keine Karten (P95, V02): die Tests beginnen am ersten Tag mit Karten
  state.day = Math.max(state.day, ECONOMY.tagesziele.abTag ?? 1);
  // Alle Plätze und Versorgung der Stufe, damit alle Vorlagen möglich sind
  for (const b of ctx.berths) if ((b.stage ?? 1) <= stufe && b.requires) state.buildings[b.requires] = 1;
  sim.tick(state, ctx, 0);
  return { ctx, state };
}

function eigenesZiel(state, ziel) {
  const z = zielState(state);
  z.tag = state.day;
  z.karten = [{ ist: 0, erledigt: false, schwere: 'leicht', belohnung: { art: 'geld', wert: 10 }, ...ziel }];
  z.gewaehlt = 0;
  return z.karten[0];
}

test('morgens drei Karten: leicht, mittel, schwer, verschiedene Arten, passend zur Stufe', () => {
  for (const stufe of [1, 2, 3, 4, 5]) {
    for (let seed = 1; seed < 12; seed++) {
      const { ctx, state } = neu(seed, stufe);
      const k = neueKarten(state, ctx);
      assert.deepEqual(k.map((x) => x.schwere), ['leicht', 'mittel', 'schwer'], `Stufe ${stufe}`);
      assert.equal(new Set(k.map((x) => x.art)).size, 3, `Stufe ${stufe}, Seed ${seed}: ${k.map((x) => x.art)}`);
      for (const z of k) {
        assert.ok((VORLAGEN[z.art].abStufe ?? 1) <= stufe, `${z.art} in Stufe ${stufe}`);
        assert.ok(z.soll >= 1);
        assert.equal(typeof text(z), 'string');
        assert.ok(belohnungText(z.belohnung).length > 0);
      }
      assert.equal(k[0].belohnung.art, 'geld');
      assert.ok(!k.some((z) => z.art === 'stammgast'), 'Stammgast-Ziel nur mit Stammgästen');
      assert.equal(gewaehlt(state), null);
    }
  }
});

test('nur eine Karte wählbar, vorher zählt nichts', () => {
  const { ctx, state } = neu();
  neueKarten(state, ctx);
  const z = zielState(state);
  z.karten[0] = { art: 'einweisen', schwere: 'leicht', soll: 1, ist: 0, erledigt: false, belohnung: { art: 'geld', wert: 10 } };
  state.boats[1] = { id: 1, typeId: 'S1', size: 'S', stationed: false, wishes: [] };
  assert.equal(werteAus(state, ctx, { type: 'moored', boatId: 1, hand: true }).tag, null);
  assert.equal(waehle(state, 0), true);
  assert.equal(waehle(state, 1), false);
  assert.equal(werteAus(state, ctx, { type: 'moored', boatId: 1, hand: true }).tag, z.karten[0]);
});

test('nur eigene Handlungen zählen: selbst eingefahren, Automat und Rundgang nicht', () => {
  const { ctx, state } = neu();
  const ziel = eigenesZiel(state, { art: 'einweisen', soll: 2 });
  state.boats[1] = { id: 1, typeId: 'S1', size: 'S', stationed: false, wishes: [] };
  werteAus(state, ctx, { type: 'moored', boatId: 1 });              // selbst eingefahren
  werteAus(state, ctx, { type: 'selfEntered', boatId: 1 });
  assert.equal(ziel.ist, 0);
  werteAus(state, ctx, { type: 'moored', boatId: 1, hand: true });
  assert.equal(ziel.ist, 1);

  const { state: s2, ctx: c2 } = neu();
  const k = eigenesZiel(s2, { art: 'kassieren', soll: 20 });
  werteAus(s2, c2, { type: 'collected', boatId: 1, amount: 15 });              // Automat
  werteAus(s2, c2, { type: 'collected', boatId: 1, amount: 15, round: true }); // Rundgang
  assert.equal(k.ist, 0);
  werteAus(s2, c2, { type: 'collected', boatId: 1, amount: 15, hand: true });
  assert.equal(k.ist, 15);
  assert.ok(werteAus(s2, c2, { type: 'collected', boatId: 2, amount: 15, hand: true }).tag);
  assert.equal(k.ist, 20);
});

test('sim.js: Zuweisen von Hand trägt hand, Einfahren lassen und Selbst-Einfahren nicht', () => {
  const { ctx, state } = neu(5, 2);
  sim.tick(state, ctx, ctx.rules.dayLength * 0.9);
  const wartend = sim.waitingBoats(state);
  const alle = [];
  for (const b of wartend) {
    const platz = sim.fittingBerths(state, ctx, b.id)[0];
    if (!platz) continue;
    alle.push(...sim.assign(state, ctx, b.id, platz).events);
    break;
  }
  const m = alle.find((e) => e.type === 'moored');
  if (m) assert.equal(m.hand, true);
  const zweites = sim.waitingBoats(state)[0];
  if (zweites) {
    const ev = sim.autoEnter(state, ctx, zweites.id).events.find((e) => e.type === 'moored');
    if (ev) assert.equal(ev.hand, undefined);
  }
  // Einzelne Münze: nur mit { hand: true } ein Handgriff des Spielers
  const boot = sim.mooredBoats(state).find((b) => b.pendingFee > 0);
  if (boot) {
    const c = sim.collect(state, ctx, boot.id, { hand: true }).events[0];
    assert.equal(c.hand, true);
  }
});

test('Wunsch versorgen zählt nur frisch von Hand eingewiesene Boote, Segler-Variante prüft die Art', () => {
  const { ctx, state } = neu(3, 2);
  const ziel = eigenesZiel(state, { art: 'wunsch', soll: 2, extra: { wunsch: 'dusche', segler: false } });
  state.boats[1] = { id: 1, typeId: 'M1', size: 'M', stationed: false, wishes: ['dusche'] };
  state.boats[2] = { id: 2, typeId: 'M1', size: 'M', stationed: false, wishes: ['dusche'] };
  // Boot 1 nicht von Hand: Münze zählt nicht
  werteAus(state, ctx, { type: 'moored', boatId: 1 });
  werteAus(state, ctx, { type: 'feeReady', boatId: 1, wishesMet: ['dusche'] });
  assert.equal(ziel.ist, 0);
  werteAus(state, ctx, { type: 'moored', boatId: 2, hand: true });
  werteAus(state, ctx, { type: 'feeReady', boatId: 2, wishesMet: ['dusche'] });
  assert.equal(ziel.ist, 1);
  // Am nächsten Morgen zahlt Boot 2 wieder: zählt nicht noch einmal
  werteAus(state, ctx, { type: 'feeReady', boatId: 2, wishesMet: ['dusche'] });
  assert.equal(ziel.ist, 1);
});

test('kombiniertes Ziel: Segelboote an Plätze mit Strom', () => {
  const { ctx, state } = neu(3, 3);
  const ziel = eigenesZiel(state, { art: 'seglerStrom', soll: 1 });
  const segler = ctx.types.find((t) => t.sail && t.size !== 'S');
  const mitStrom = sim.availableBerths(state, ctx).find((b) => sim.berthHas(state, ctx, b, 'power'));
  const ohneStrom = sim.availableBerths(state, ctx).find((b) => !sim.berthHas(state, ctx, b, 'power'));
  assert.ok(segler && mitStrom && ohneStrom);
  state.boats[1] = { id: 1, typeId: segler.id, size: segler.size, stationed: false, wishes: [] };
  werteAus(state, ctx, { type: 'moored', boatId: 1, berthId: ohneStrom.id, hand: true });
  assert.equal(ziel.ist, 0);
  assert.ok(werteAus(state, ctx, { type: 'moored', boatId: 1, berthId: mitStrom.id, hand: true }).tag);
});

test('Ziele, die nicht machbar sind, kommen nicht: volle Automatik ohne Zuweis- und Kassierziele', () => {
  const { ctx, state } = neu(3, 4);
  state.office = 99;
  // Große Boote (L und größer) zahlen auch mit Kassenautomat persönlich (Hafenbüro P02, Trinkgeld)
  assert.equal(lage(state, ctx).kassieren, true);
  // Nur S und M im Hafen: dann bleibt mit voller Automatik nichts zum Zuweisen und Kassieren
  ctx.rules.sizeMix = { ...ctx.rules.sizeMix, [state.stage]: { S: 1, M: 1 } };
  const h = lage(state, ctx);
  assert.equal(h.zuweisen, false);
  assert.equal(h.kassieren, false);
  // W2-26: Was bleibt, sind Handgriffe, die das Büro nicht übernimmt (Leinen annehmen, passgenau umlegen)
  const k = neueKarten(state, ctx);
  assert.ok(k.length >= 2, k.map((x) => x.art).join());
  for (const x of k) assert.ok(['leinen', 'umlegen', 'foto'].includes(x.art), x.art);
  assert.ok(neueWoche(state, ctx));
  // Ohne Ankünfte bleibt nichts: keine Karten, kein Stern der Woche
  ctx.rules.arrivalRate = 0;
  const leer = { ...lage(state, ctx), ankuenfte: 0 };
  for (const [art, v] of Object.entries(VORLAGEN)) if (v.machbar(leer)) assert.fail(`${art} ohne Ankünfte machbar`);
});

test('Hafenbüro 4 (W2-26, ziele B2): drei verschiedene Karten, Liegegeld einstreichen höchstens einmal', () => {
  for (const stufe of [4, 5, 6, 7, 9]) {
    for (let seed = 1; seed < 16; seed++) {
      const { ctx, state } = neu(seed, stufe);
      state.office = 4;
      const k = neueKarten(state, ctx);
      const arten = k.map((x) => x.art);
      assert.equal(k.length, 3, `Stufe ${stufe}, Seed ${seed}: ${arten}`);
      assert.equal(new Set(arten).size, 3, `Stufe ${stufe}, Seed ${seed}: ${arten}`);
      assert.ok(arten.filter((a) => a === 'kassieren').length <= 1);
    }
  }
});

test('Belohnung "½ Stern für alle" höchstens einmal am Morgen, Text eindeutig (W2-26, ziele B3)', () => {
  for (const stufe of [3, 5, 7, 9]) {
    for (let seed = 1; seed < 30; seed++) {
      const { ctx, state } = neu(seed, stufe);
      const k = neueKarten(state, ctx);
      assert.ok(k.filter((x) => x.belohnung.art === 'anker').length <= 1, `Stufe ${stufe}, Seed ${seed}`);
    }
  }
  assert.match(belohnungText({ art: 'anker', wert: 0.5 }), /½ Stern besser/);
  assert.doesNotMatch(belohnungText({ art: 'anker', wert: 0.5 }), /Anker/);
});

test('neue Handgriffe zählen: Leinen annehmen, passgenau umlegen, Fotoauftrag (W2-26)', () => {
  const { ctx, state } = neu(3, 4);
  const leine = eigenesZiel(state, { art: 'leinen', soll: 2 });
  werteAus(state, ctx, { type: 'leine' });
  assert.equal(leine.ist, 1);
  assert.ok(werteAus(state, ctx, { type: 'leine' }).tag);
  const um = eigenesZiel(state, { art: 'umlegen', soll: 1 });
  werteAus(state, ctx, { type: 'relocated', boatId: 1, grund: 'hand' });
  werteAus(state, ctx, { type: 'relocated', boatId: 1, grund: 'sturm', passgenau: true });
  assert.equal(um.ist, 0, 'nur von Hand und passgenau');
  assert.ok(werteAus(state, ctx, { type: 'relocated', boatId: 1, grund: 'hand', passgenau: true }).tag);
  const foto = eigenesZiel(state, { art: 'foto', soll: 1 });
  assert.ok(werteAus(state, ctx, { type: 'postkarte', motiv: 'abendrot' }).tag);
  assert.equal(foto.erledigt, true);
});

test('Stufe 0 zahlt Strand-Beträge (W2-26, s01 F8)', () => {
  const { ctx, state } = neu(3, 1);
  state.stage = 0;
  const k = neueKarten(state, ctx);
  for (const x of k) if (x.belohnung.art === 'geld') assert.ok(x.belohnung.wert <= 14, `${x.schwere}: ${x.belohnung.wert}`);
  const leicht = k.find((x) => x.schwere === 'leicht');
  if (leicht) assert.equal(leicht.belohnung.wert, ECONOMY.tagesziele.geld[0]);
  const w = neueWoche(state, ctx);
  if (w) assert.ok(w.geld <= 60, `Woche ${w.geld}`);
});

test('im Winter keine Karten, das Wochenziel ruht und zählt keine Tage', () => {
  const { ctx, state } = neu();
  tageswechsel(state, ctx);
  const z = zielState(state);
  assert.ok(z.woche);
  const tage = z.woche.tage;
  state.day = ctx.rules.seasonDays + 1; // erster Wintertag, der Saisontag davor zählt
  z.tag = ctx.rules.seasonDays;
  tageswechsel(state, ctx);
  assert.deepEqual(z.karten, []);
  const nachSaison = z.woche?.tage;
  state.day += 1;
  tageswechsel(state, ctx);
  assert.equal(z.woche?.tage, nachSaison, 'Wintertag zählt nicht');
  assert.ok(tage >= 1);
});

test('Stern der Woche: jedes geschaffte Tagesziel ist ein Stern, fünf in sieben Saisontagen', () => {
  const { ctx, state } = neu();
  const z = zielState(state);
  tageswechsel(state, ctx);
  assert.equal(z.woche.soll, ECONOMY.tagesziele.woche.sterne);
  assert.equal(z.woche.tage, ECONOMY.tagesziele.woche.tage);
  assert.equal(z.woche.ist, 0);
  state.boats[1] = { id: 1, typeId: 'S1', size: 'S', stationed: false, wishes: [] };
  // Ein Ereignis, das kein Tagesziel erfüllt, bringt keinen Stern
  eigenesZiel(state, { art: 'einweisen', soll: 2 });
  werteAus(state, ctx, { type: 'moored', boatId: 1, hand: true });
  assert.equal(z.woche.ist, 0, 'Tagesziel noch nicht geschafft');
  werteAus(state, ctx, { type: 'moored', boatId: 1 });
  assert.equal(z.woche.ist, 0, 'selbst eingefahren zählt nicht');
  const r = werteAus(state, ctx, { type: 'moored', boatId: 1, hand: true });
  assert.ok(r.tag);
  assert.equal(z.woche.ist, 1, 'geschafftes Tagesziel gibt einen Stern');
  // Ein geschafftes Ziel zählt nur einmal
  werteAus(state, ctx, { type: 'moored', boatId: 1, hand: true });
  assert.equal(z.woche.ist, 1);
  // Vier weitere Tage mit geschafftem Ziel: der Stern ist voll, genau einmal
  let voll = 0;
  for (let i = 0; i < 4; i++) {
    state.day += 1;
    tageswechsel(state, ctx);
    eigenesZiel(state, { art: 'einweisen', soll: 1 });
    if (werteAus(state, ctx, { type: 'moored', boatId: 1, hand: true }).woche) voll++;
  }
  assert.equal(voll, 1);
  assert.equal(z.woche.ist, 5);
  assert.ok(z.woche.erledigt);
  // Nach sieben Saisontagen eine neue Woche
  for (let tag = 0; tag < 3; tag++) { state.day += 1; tageswechsel(state, ctx); }
  assert.equal(z.woche.ist, 0, 'neue Woche');
  assert.equal(z.woche.erledigt, false);
});

test('Stern der Woche ist nicht in zwei Tagen zu schaffen und hat Luft', () => {
  const W = ECONOMY.tagesziele.woche;
  assert.ok(W.sterne > 2, 'höchstens ein Tagesziel am Tag: mehr als zwei Tage nötig');
  assert.ok(W.sterne < W.tage, 'nicht jeder Tag muss klappen');
});

test('alter Spielstand (Version 2) wird umgebaut: Verdientes bleibt, die Woche beginnt neu', () => {
  const { ctx, state } = neu();
  const karte = { art: 'einweisen', schwere: 'leicht', soll: 2, ist: 1, erledigt: false, belohnung: { art: 'geld', wert: 10 } };
  state.modules.ziele = {
    version: 2, tag: state.day, karten: [karte], gewaehlt: 0, frisch: [4], hand: { 4: state.day },
    woche: { art: 'zufrieden', soll: 20, ist: 7, erledigt: false, tage: 3, geld: 120, deko: 'bank' },
    gutschein: { prozent: 10, hoechstens: 15 }, gast: null, deko: ['kuebel'], geschafft: 6,
  };
  const z = zielState(state);
  assert.equal(z.version, 3);
  assert.deepEqual(z.deko, ['kuebel']);
  assert.equal(z.geschafft, 6);
  assert.deepEqual(z.gutschein, { prozent: 10, hoechstens: 15 });
  assert.equal(gewaehlt(state).ist, 1, 'heutige Wahl bleibt');
  assert.equal(z.woche, null);
  // Noch am selben Tag beginnt die neue Woche (nicht erst morgen)
  assert.ok(tageswechsel(state, ctx));
  assert.equal(z.woche.ist, 0);
  assert.equal(z.woche.soll, ECONOMY.tagesziele.woche.sterne);
  assert.equal(z.woche.deko, 'bank', 'nächstes Deko-Stück in der Reihe');
  assert.equal(gewaehlt(state).ist, 1, 'Tageswechsel am selben Tag ändert die Wahl nicht');
  // Zweiter Aufruf ändert nichts mehr
  assert.equal(tageswechsel(state, ctx), false);
});

test('alter Spielstand: schon geschaffte Woche bleibt geschafft, Unsinn startet leer', () => {
  const z = migriereZiele({ version: 2, tag: 3, karten: [], gewaehlt: null, frisch: [], hand: {}, deko: [],
    woche: { art: 'geld', soll: 100, ist: 100, erledigt: true, tage: 2, geld: 50, deko: 'kuebel' } });
  assert.equal(z.woche.erledigt, true);
  assert.equal(z.woche.tage, 2);
  for (const alt of [null, 7, 'x', { version: 9 }, { liste: [] }]) {
    const n = migriereZiele(alt);
    assert.equal(n.version, 3);
    assert.deepEqual(n.karten, []);
  }
  const kaputt = migriereZiele({ version: 2, karten: 'x', deko: null, hand: 5, frisch: {} });
  assert.deepEqual([kaputt.karten, kaputt.deko, kaputt.hand, kaputt.frisch], [[], [], {}, []]);
});

test('Belohnungen: halber Anker, Gutschein, Deko, seltener Gast', () => {
  const { ctx, state } = neu(4, 3);
  sim.tick(state, ctx, ctx.rules.dayLength * 0.9);
  for (const b of sim.waitingBoats(state)) {
    const p = sim.fittingBerths(state, ctx, b.id)[0];
    if (p) sim.assign(state, ctx, b.id, p);
  }
  const liegt = sim.mooredBoats(state).filter((b) => !b.stationed);
  assert.ok(liegt.length > 0);
  const vorher = liegt.map((b) => sim.rateBoat(ctx, b));
  gibBelohnung(state, ctx, { art: 'anker', wert: 0.5 });
  liegt.forEach((b, i) => assert.ok(sim.rateBoat(ctx, b) >= Math.min(5, vorher[i] + 0.4)));

  gibBelohnung(state, ctx, { art: 'gutschein', prozent: 10, hoechstens: 300 });
  assert.equal(loeseGutschein(state, 1000), 100);
  assert.equal(loeseGutschein(state, 1000), 0, 'nur einmal');
  gibBelohnung(state, ctx, { art: 'gutschein', prozent: 10, hoechstens: 300 });
  assert.equal(loeseGutschein(state, 9000), 300, 'gedeckelt');

  gibBelohnung(state, ctx, { art: 'deko', id: DEKO[0].id });
  assert.deepEqual(zielState(state).deko, [DEKO[0].id]);

  const selten = selteneArten(state, ctx);
  assert.ok(selten.length > 0);
  gibBelohnung(state, ctx, { art: 'gast', typeId: selten[0].id, name: selten[0].name });
  // Heute noch nicht, morgen schon
  const heute = sim.rollBoat(state, ctx);
  seltenerGastHook({ state, ctx, boat: heute });
  assert.ok(!heute.selten);
  state.day += 1;
  const morgen = sim.rollBoat(state, ctx);
  seltenerGastHook({ state, ctx, boat: morgen });
  assert.equal(morgen.selten, true);
  assert.ok(selten.some((t) => t.id === morgen.typeId));
  assert.ok(sim.couldEverFit(state, ctx, morgen));
  assert.equal(zielState(state).gast, null);
});

test('alte Spielstände mit drei festen Zielen laufen weiter', () => {
  const { ctx, state } = neu();
  state.modules.ziele = { tag: state.day, liste: [{ art: 'unterbringen', soll: 2, ist: 0 }] };
  const z = zielState(state);
  assert.equal(z.version, 3);
  assert.ok(tageswechsel(state, ctx));
  assert.equal(z.karten.length, 3);
});

test('Kassierziele richten sich nach den echten Einnahmen der letzten Tage, auch nach einem Aufstieg', () => {
  const { ctx, state } = neu(5, 3);
  const ohne = lage(state, ctx).geld;
  state.stats ||= {};
  state.stats.verlauf = [{ tag: 1, stufe: 2, einnahmen: { liegegeld: 180 } }, { tag: 2, stufe: 2, einnahmen: { liegegeld: 220 } }];
  const h = lage(state, ctx);
  const rechnung = ohne / ECONOMY.tagesziele.ziele.kassieren.ohneVerlauf;
  const boden = rechnung * ECONOMY.tagesziele.ziele.kassieren.untergrenze;
  assert.ok(Math.abs(h.geld - Math.max(200, boden)) < 1e-6, `Schnitt, aber nicht unter der Untergrenze: ${h.geld}`);
  const [l, m, sch] = ['leicht', 'mittel', 'schwer'].map((x) => VORLAGEN.kassieren.soll(h, x));
  assert.ok(l <= h.geld * 0.4 && l >= 10, `leicht etwa ein Drittel: ${l} € bei ${h.geld} €`);
  assert.ok(l < m && m < sch, `Stufen heben sich ab: ${l}/${m}/${sch}`);
  // Mit gutem Verlauf zählt der Verlauf, höchstens die Rechnung
  state.stats.verlauf = [{ tag: 3, stufe: 3, einnahmen: { liegegeld: 1e6 } }];
  assert.ok(Math.abs(lage(state, ctx).geld - rechnung) < 1e-6);
});

test('P95 (V02): Stufe 1 hat die ersten Tage keine Karten und keinen Stern der Woche, ab Tag abTag schon', () => {
  const { ctx, state } = neu(5, 1);
  const ab = ECONOMY.tagesziele.abTag;
  assert.ok(ab >= 2, 'abTag in data/economy.js');
  state.day = 1;
  delete state.modules.ziele;
  assert.equal(tageswechsel(state, ctx), true);
  assert.equal(zielState(state).karten.length, 0, 'Tag 1: keine Karten');
  assert.equal(zielState(state).woche, null, 'Tag 1: kein Stern der Woche');
  for (let tag = 2; tag < ab; tag++) {
    state.day = tag;
    tageswechsel(state, ctx);
    assert.equal(zielState(state).karten.length, 0, `Tag ${tag}: keine Karten`);
  }
  state.day = ab;
  tageswechsel(state, ctx);
  assert.equal(zielState(state).karten.length, 3, `Tag ${ab}: drei Karten`);
  assert.equal(zielState(state).woche?.tage, ECONOMY.tagesziele.woche.tage, 'die Woche beginnt mit den ersten Karten');
  // Ab Stufe 2 gilt die Grenze nicht (Spiele mit ?stufe=, alte Stände)
  const zwei = neu(5, 2);
  zwei.state.day = 1;
  delete zwei.state.modules.ziele;
  tageswechsel(zwei.state, zwei.ctx);
  assert.equal(zielState(zwei.state).karten.length, 3, 'Stufe 2, Tag 1: Karten');
});
