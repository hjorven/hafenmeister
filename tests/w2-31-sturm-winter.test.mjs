// W2-31 Sturm, Winter und Wetterberichte (docs/ereignisse.md, docs/winter.md): Regeln ohne Browser.
// Sturm lässt kaum Gäste ein, Gäste bleiben nie über den Winter, kein Ereignis läuft im Winter, Texte
// versprechen, was die Zahlen tun, Windstau zählt in den Regeln, Havarie-Box bleibt gehalten, Großschiff-
// Besuche stauen sich nicht am ersten Frühlingstag, Wind je Jahreszeit ausgeglichener.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState } from '../web/js/state.js';
import { echterHafen, ECONOMY } from './regeln.mjs';
import { EVENTS, DEFAULT_MODS, YEAR } from '../web/js/data/events.js';
import { createScheduler, mergeMods } from '../web/js/events/scheduler.js';
import * as G from '../web/js/features/gezeiten-regeln.js';
import * as hav from '../web/js/features/havarie.js';
import { erstelleRegeln, neuerZustand } from '../web/js/services/rules.js';
import { niedrigwasserCm } from '../web/js/events/banner.js';

const STURM = EVENTS.find((e) => e.id === 'sturm');

function hafen({ seed = 3, stufe = 4 } = {}) {
  const ctx = echterHafen();
  const state = sim.applyTestStage(createState({ seed, rules: ctx.rules }), ctx, stufe);
  state.money = 100000;
  return { ctx, state };
}

// ---------------------------------------------------------------------------- Sturm
test('Sturm: deutlich weniger Gäste, keine Großschiffe, Flottillen oder Spätankömmlinge', () => {
  let normal = 0, sturm = 0;
  for (let seed = 1; seed <= 25; seed++) {
    for (const istSturm of [false, true]) {
      const { ctx, state } = hafen({ seed, stufe: 5 });
      if (istSturm) sim.addHook(ctx, 'modifiers', () => mergeMods(DEFAULT_MODS, STURM.mods));
      // Tag 5 (Frühling, nach dem ersten Tag): Ankünfte des Tages neu würfeln
      state.day = 5;
      state.scheduledDay = 0;
      sim.tick(state, ctx, 0);
      const liste = state.upcoming.filter((b) => !b.stationed);
      if (istSturm) {
        sturm += liste.length;
        assert.ok(liste.every((b) => !ctx.typeById[b.typeId]?.fromSea), 'kein Großschiff oder Besucher von See');
        assert.ok(liste.every((b) => !b.flotte), 'keine Flottille');
        assert.ok(liste.every((b) => !b.spaet), 'kein Spätankömmling');
      } else normal += liste.length;
    }
  }
  assert.ok(normal > 100, `normale Tage bringen Gäste (${normal})`);
  assert.ok(sturm <= normal * 0.3, `Sturm höchstens 30 % (${sturm} von ${normal})`);
  assert.ok(sturm > 0, 'ein paar suchen Schutz');
});

test('Texte versprechen, was die Zahlen tun', () => {
  const zahl = { ein: 1, einen: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 };
  for (const e of EVENTS) {
    for (const [feld, t] of [['text', e.text], ['teaser', e.teaser], ...Object.entries(e.fassung ?? {}).map(([r, f]) => [`${r}.text`, f.text])]) {
      if (!t) continue;
      // "Zwei Tage lang ..." / "Einen Tag lang ..." / "Ein Tag ..." am Satzanfang: Dauer des Ereignisses
      const d = t.match(/(?:^|\. )(Ein|Einen|Zwei|Drei) Tage?\b/);
      if (d) assert.equal(e.duration, zahl[d[1].toLowerCase()], `${e.id} ${feld}: "${t}" bei dauer ${e.duration}`);
      // "In fünf Tagen ..." in der Ankündigung: Tage der Ankündigung
      const a = t.match(/^In (\w+) Tagen/);
      if (a) assert.equal(e.announceDays ?? 1, zahl[a[1].toLowerCase()], `${e.id} ${feld}: "${t}"`);
      // "niemand läuft ein" nur, wenn wirklich niemand kommt
      if (/niemand läuft ein|läuft niemand ein/i.test(t)) assert.equal(e.mods.arrivalFactor, 0, `${e.id} ${feld}: "${t}"`);
    }
  }
  assert.ok(STURM.mods.arrivalFactor > 0 && STURM.mods.arrivalFactor <= 0.3);
  assert.equal(STURM.mods.seaArrivals, false);
});

// ---------------------------------------------------------------------------- Winter
test('Saisonschluss: am letzten Saisontag bleibt niemand über den Winter', () => {
  const { ctx, state } = hafen({ seed: 4, stufe: 3 });
  const n = ctx.rules.seasonDays;
  // vorletzter Saisontag, Gäste mit vielen Nächten in den Boxen
  state.day = n - 1;
  state.scheduledDay = 0;
  sim.tick(state, ctx, 0);
  const frei = sim.availableBerths(state, ctx).filter((b) => sim.isFree(state, b.id) && !b.reserved && !sim.isRaftBerth(b.id));
  const ids = [];
  for (const b of frei.slice(0, 4)) {
    const boat = { id: state.nextId++, typeId: 'S1', modelId: null, name: 'Gast', size: 'S', length: 4, beam: 1.4, draft: 0.3, motor: false,
      special: false, dayVisitors: 0, stationed: false, wishes: [], nights: 6, status: 'waiting', arriveAt: 0, waitingSince: 0, berthId: null,
      atBuoy: true, atBuoySince: 0, wishesMet: 0, wishesTotal: 0, pendingFee: 0, penalty: 0 };
    state.boats[boat.id] = boat;
    state.queue.push(boat.id);
    if (sim.assign(state, ctx, boat.id, b.id, { hand: true }).ok) ids.push(boat.id);
  }
  assert.ok(ids.length >= 2, 'Testgäste liegen');
  sim.runDay(state, ctx);                         // Nacht: weiter zum letzten Saisontag
  assert.equal(sim.season(state, ctx).day, n);
  for (const id of ids) assert.ok(!state.boats[id] || state.boats[id].nights <= 1, 'höchstens noch die letzte Saisonnacht');
  // Ein Gast, der am letzten Tag noch mit mehr Nächten festmacht (Werft hängt Nächte an), legt am Wintermorgen ab
  const spaet = frei.find((b) => sim.isFree(state, b.id));
  let spaetId = null;
  if (spaet) {
    const boat = { id: state.nextId++, typeId: 'S1', modelId: null, name: 'Werftgast', size: 'S', length: 4, beam: 1.4, draft: 0.3, motor: false,
      special: false, dayVisitors: 0, stationed: false, wishes: [], nights: 1, status: 'waiting', arriveAt: 0, waitingSince: 0, berthId: null,
      atBuoy: true, atBuoySince: 0, wishesMet: 0, wishesTotal: 0, pendingFee: 0, penalty: 0 };
    state.boats[boat.id] = boat;
    state.queue.push(boat.id);
    if (sim.assign(state, ctx, boat.id, spaet.id, { hand: true }).ok) { spaetId = boat.id; state.boats[boat.id].nights = 4; }
  }
  sim.runDay(state, ctx);                         // Nacht: erster Wintertag
  assert.ok(sim.season(state, ctx).winter);
  const gaeste = sim.mooredBoats(state).filter((b) => !b.stationed);
  assert.deepEqual(gaeste.map((b) => b.id), [], 'keine Gäste im Winter');
  for (const id of [...ids, spaetId].filter((x) => x != null)) {
    assert.ok(Object.values(state.leaving ?? {}).some((l) => l.boatId === id), `Gast ${id} legt am Wintermorgen ab`);
  }
  assert.equal(state.upcoming.length, 0, 'im Winter kommt niemand');
});

test('Kein Ereignis läuft im Winter, auch nicht aus einem alten Spielstand', () => {
  const n = YEAR.seasonDays;
  const s = createScheduler({ seed: 3 });
  s.advanceTo(n - 1, { stage: 5, buildings: {} });
  s.load({ ...s.save(), current: { id: 'hansewoche', startDay: n, endDay: n + 1 }, planned: null, gross: null });
  let ch = s.advanceTo(n, { stage: 5 });
  assert.equal(s.current?.id, 'hansewoche');
  ch = s.advanceTo(n + 1, { stage: 5 });
  assert.equal(s.current, null, 'endet am ersten Wintertag');
  assert.ok(ch.some((c) => c.type === 'end' && c.event.id === 'hansewoche'));
  assert.equal(s.nachspiel, null, 'kein Nachspiel im Winter');
  // Spielstand im Winter mit laufendem Ereignis geladen: gleich vorbei
  const t = createScheduler({ seed: 3 });
  t.load({ ...s.save(), day: n + 1, current: { id: 'sturm', startDay: n + 1, endDay: n + 1 } });
  assert.equal(t.current, null);
  assert.equal(t.modifiers().winter, true);
});

test('Wind je Jahreszeit: auch im Sommer frische Tage, Herbst nicht fast immer Starkwind', () => {
  const zahl = {};
  for (let seed = 1; seed <= 30; seed++) {
    const s = createScheduler({ seed });
    for (let d = 1; d <= 3 * (YEAR.seasonDays + YEAR.winterDays); d++) {
      s.advanceTo(d, { stage: 1, buildings: {} });
      const w = s.weather(d);
      if (w.event || w.part === 'winter') continue;
      const z = (zahl[w.part] ??= [0, 0]);
      z[1]++;
      if (w.wind >= ECONOMY.wind.stark) z[0]++;
    }
  }
  const anteil = (p) => zahl[p][0] / zahl[p][1];
  assert.ok(anteil('sommer') > 0.02 && anteil('sommer') < 0.15, `Sommer ${anteil('sommer')}`);
  assert.ok(anteil('herbst') < 0.6, `Herbst ${anteil('herbst')}`);
  assert.ok(anteil('herbst') > anteil('fruehling') && anteil('fruehling') > anteil('sommer'), 'Herbst am windigsten, Sommer am ruhigsten');
});

// ---------------------------------------------------------------------------- Niedrigwasser, Windstau
test('Niedrigwasser steht vorher im Wetterbericht, an der Nordsee nicht', () => {
  const west = { wind: 1, richtung: 180, event: 'sturm', part: 'sommer' };
  const nw = ECONOMY.baggern.niedrigwasser;
  assert.ok(niedrigwasserCm(west, { stufe: nw.abStufe }) > 0);
  assert.equal(niedrigwasserCm(west, { stufe: nw.abStufe, revier: 'nordsee' }), 0);
  assert.equal(niedrigwasserCm({ ...west, richtung: 0 }, { stufe: nw.abStufe }), 0, 'Ostwind: kein Niedrigwasser');
});

test('Windstau zählt in den Regeln: am Sturmtag steht das Wasser höher', () => {
  const ctx = echterHafen();
  const state = createState({ seed: 2, rules: ctx.rules });
  state.region = 'nordsee';
  state.day = 6;
  const ohne = G.wasserstand(state, ctx, 40);
  state.modules.events = { current: { id: 'sturm', startDay: 6, endDay: 6 } };
  assert.equal(Math.round((G.wasserstand(state, ctx, 40) - ohne) * 100) / 100, ECONOMY.ereignisse.sturm.windstau);
  assert.equal(G.wasserstand(state, ctx, 40, 7), G.wasserstand({ ...state, modules: {} }, ctx, 40, 7), 'am Tag danach ohne');
  state.region = 'ostsee';
  assert.equal(G.windstau(state), 0, 'Ostsee ohne Tide');
});

// ---------------------------------------------------------------------------- Havarie
test('Havarie: die vorgeschlagene Box bleibt gehalten, solange die Frage steht', () => {
  const state = createState({ seed: 7 });
  state.modules.havarie = { heute: { tag: 1, phase: 'treibt', boot: { id: 900 }, platz: null } };
  const fremd = { id: 5 };
  assert.equal(hav.passHook({ state, boat: fremd, berth: { id: 'B03' } }), null);
  assert.ok(hav.halten(state, 'B03'));
  assert.equal(hav.passHook({ state, boat: fremd, berth: { id: 'B03' } }), 'havarie', 'andere Boote nehmen sie nicht');
  assert.equal(hav.passHook({ state, boat: { id: 900 }, berth: { id: 'B03' } }), null, 'der Havarist schon');
  assert.equal(hav.passHook({ state, boat: fremd, berth: { id: 'B04' } }), null);
  hav.halten(state, null);
  assert.equal(hav.passHook({ state, boat: fremd, berth: { id: 'B03' } }), null, 'Frage zu: Box wieder frei');
  // Nach dem Ablehnen hält niemand mehr
  hav.halten(state, 'B03');
  hav.ablehnen(state, 'abgelehnt');
  assert.equal(state.modules.havarie.heute.gehalten, null);
});

// ---------------------------------------------------------------------------- Großschiff-Kalender
test('Großschiff-Besuche stauen sich nicht am ersten Tag nach dem Winter', () => {
  const R = erstelleRegeln();
  const z = neuerZustand();
  const k = { stufe: 6, ruf: 5, tag: 2 };
  for (const id of ['fahrgastanleger', 'kreuzfahrtterminal', 'museumshafen', 'seenotretter', 'marineanleger']) R.bauen(z, id, k);
  const len = YEAR.seasonDays + YEAR.winterDays;
  const je = {};
  for (let tag = 3; tag <= 3 * len; tag++) {
    const inJahr = (tag - 1) % len;
    const winter = inJahr >= YEAR.seasonDays;
    const r = R.tagesabschluss(z, { tag, winter, saisonTag: winter ? null : inJahr + 1, boote: [] }, () => 0.5);
    je[tag] = r.besuche.filter((b) => b.art !== 'ausflugsfahrt' && b.art !== 'faehre').map((b) => b.art);
    if (winter) assert.equal(r.besuche.length, 0, 'im Winter kein Besuch');
  }
  for (const jahr of [1, 2]) {
    const fruehling = jahr * len + 1;
    for (let t = fruehling; t < fruehling + 4; t++) assert.ok((je[t] ?? []).length <= 1, `Tag ${t}: ${je[t]}`);
    const summe = [0, 1, 2, 3, 4, 5].reduce((a, i) => a + (je[fruehling + i] ?? []).length, 0);
    assert.ok(summe >= 2, 'die Besuche kommen nach dem Winter wieder');
  }
});
