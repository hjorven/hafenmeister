// Gretes Geschichte „Hin und Her“ (P148, Issue 610, docs/hin-und-her.md): Regeln ohne Browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import * as stamm from '../web/js/features/stammgaeste.js';
import * as post from '../web/js/features/gaestepost.js';
import * as hh from '../web/js/features/hin-und-her-regeln.js';
import { BRIEFE, ABSENDER, ENDE_OHNE_PASS, GRETE_SAGT } from '../web/js/data/hin-und-her.js';
import { merke, saetze, kurz, PERSON } from '../web/js/ui/abendzeile.js';

function neu(seed = 7, stufe = 1, { mitGeschichte = true } = {}) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN });
  stamm.haengeEin((n, f) => sim.addHook(ctx, n, f));
  post.haengeEin((n, f) => sim.addHook(ctx, n, f));
  if (mitGeschichte) hh.haengeEin((n, f) => sim.addHook(ctx, n, f));
  const state = createState({ seed });
  state.stage = stufe;
  for (const b of ctx.berths) if (b.requires) state.buildings[b.requires] = 1;
  return { ctx, state };
}

/** Einen Tag mit Spieler: alle wartenden Boote einweisen, abends kassieren. Gibt die Ereignisse der Nacht zurück. */
function tag(state, ctx) {
  const ev = [];
  const start = state.day;
  for (let i = 0; i < 4000 && state.day === start; i++) {
    for (const e of sim.tick(state, ctx, 1)) ev.push(e);
    for (const id of [...state.queue]) {
      const b = state.boats[id];
      const platz = b && sim.availableBerths(state, ctx).find((p) => sim.isFree(state, ctx, p.id) && sim.fits?.(b, p) !== false);
      if (platz) { try { for (const e of sim.assign(state, ctx, id, platz.id)) ev.push(e); } catch { /* passt nicht */ } }
    }
    if (state.phase !== 'day') sim.collectAll(state, ctx, true);
  }
  return ev;
}

/** Nur die Nacht laufen lassen (Hook direkt), mit angelegten Gästen des Tages. */
function nacht(state, ctx, angelegt = 0) {
  const events = [];
  state.stats.heute = { tag: state.day, angelegt, einnahmen: {}, details: {}, ausgaben: {}, abgereist: 0, bewertungen: [], weggefahren: {} };
  hh.nachtHook({ state, ctx, events });
  state.day++;
  return events.filter((e) => e.type === 'postNeu' || e.type === 'hinUndHer');
}

test('Texte: sieben Briefe mit Absender, Sätze zu jedem Stand, festgelegte Namen', () => {
  for (let n = 1; n <= 7; n++) {
    assert.ok(BRIEFE[n]?.text?.length > 20, `Brief ${n}`);
    assert.ok(ABSENDER[BRIEFE[n].von], `Absender ${n}`);
  }
  for (const k of [0, 1, 2, 3, 4, 5, 6, 'hin']) assert.ok(GRETE_SAGT[k], `Satz ${k}`);
  assert.match(BRIEFE[4].text, /Her ist meins, Hin war seins, bis zum Eiswinter/);
  assert.match(BRIEFE[1].text, /Platz eins ist meiner, Platz zwei bleibt leer/);
  // Was nur Helling verrät, steht hier nirgends
  const alles = JSON.stringify({ BRIEFE, GRETE_SAGT });
  assert.doesNotMatch(alles, /nur fragen müssen/);
});

test('Brief 1 erst nach zehn Gästen in Stufe 1, Brief 2 nach zehn in Stufe 2, nie zwei an einem Tag', () => {
  const { ctx, state } = neu(3, 1);
  state.day = 1;
  assert.deepEqual(nacht(state, ctx, 4), []);
  assert.deepEqual(nacht(state, ctx, 5), []);
  const e1 = nacht(state, ctx, 1);
  assert.equal(e1.length, 1);
  assert.equal(e1[0].nr, 1);
  assert.equal(e1[0].von, 'Grete');
  // Aufstieg: Zähler beginnt neu
  state.stage = 2;
  assert.deepEqual(nacht(state, ctx, 9), []);
  const e2 = nacht(state, ctx, 30);
  assert.deepEqual(e2.map((e) => e.nr), [2]);
  // Stufe 5 auf einen Schlag (alter Spielstand): 3, 4, 5 an drei Tagen nacheinander
  state.stage = 5;
  const nrn = [];
  for (let i = 0; i < 5; i++) for (const e of nacht(state, ctx, 0)) nrn.push([e.nr, state.day]);
  assert.deepEqual(nrn.map((x) => x[0]), [3, 4, 5]);
  assert.deepEqual(nrn.map((x) => x[1]), [nrn[0][1], nrn[0][1] + 1, nrn[0][1] + 2], 'einer am Tag');
  const p = post.postState(state);
  assert.deepEqual(p.karten.filter((k) => k.art === 'drueben').map((k) => k.nr), [5, 4, 3, 2, 1]);
  assert.equal(post.kartenText(p.karten[0], state.day), BRIEFE[5].text);
  assert.equal(post.kartenKopf(p.karten[0]).wer, 'Grete');
  assert.equal(post.kartenKopf(p.karten.find((k) => k.nr === 3)).wer, 'Werft gegenüber');
});

test('Brief 6 nach fünf Tagen, Hin am Morgen danach, ohne Pass endet es mit dem Satz an der Pinnwand', () => {
  const { ctx, state } = neu(5, 5);
  state.day = 10;
  const h = hh.hhState(state);
  Object.assign(h, { brief: 4, tag: 3 });
  assert.deepEqual(nacht(state, ctx).map((e) => e.nr), [5]);
  const tag5 = h.brief5;
  assert.equal(tag5, 11);
  for (let i = 0; i < 4; i++) assert.deepEqual(nacht(state, ctx), [], `Tag ${state.day}`);
  const e6 = nacht(state, ctx);
  assert.deepEqual(e6.map((e) => e.nr), [6]);
  assert.equal(state.day, tag5 + 5);
  assert.equal(hh.hinDa(state), false);
  const eHin = nacht(state, ctx);
  assert.deepEqual(eHin.map((e) => e.was), ['hinKommt'], 'Hin kommt am Morgen nach Brief 6, kein Brief am selben Morgen');
  assert.equal(h.hinDa, state.day);
  assert.equal(hh.hinDa(state), true);
  assert.equal(hh.endeOhnePass(state), true);
  for (let i = 0; i < 5; i++) assert.deepEqual(nacht(state, ctx), [], 'ohne Pass kein Brief 7');
  assert.ok(ENDE_OHNE_PASS.includes('Werft gegenüber'));
});

test('Mit Pass (Paket B): Pass „Hin“ holt Brief 6 vor, Brief 7 am Tag nach Hins Ankunft', () => {
  const { ctx, state } = neu(5, 5);
  state.day = 20;
  Object.assign(hh.hhState(state), { brief: 4, tag: 2 });
  nacht(state, ctx);                       // Brief 5
  hh.passGekommen(state, { name: ' hin ' });
  assert.deepEqual(nacht(state, ctx).map((e) => e.nr), [6], 'gleich am nächsten Tag');
  assert.deepEqual(nacht(state, ctx).map((e) => e.was), ['hinKommt']);
  assert.deepEqual(nacht(state, ctx).map((e) => e.nr), [7]);
  assert.equal(post.kartenKopf(post.postState(state).karten[0]).wer, 'Fischer Hinrichs');
  assert.equal(hh.endeOhnePass(state), false);
  assert.deepEqual(nacht(state, ctx), [], 'danach ist Schluss');
});

test('Im Winter läuft Hin nicht ein, sondern zur neuen Saison', () => {
  const { ctx, state } = neu(5, 5);
  const L = ctx.rules.seasonLength ?? ctx.rules.season?.length;
  // Einen Wintertag suchen
  let w = null;
  for (let d = 1; d < 400 && w == null; d++) { state.day = d; if (sim.season(state, ctx).winter) w = d; }
  assert.ok(w, `Winter gefunden (Saisonlänge ${L})`);
  state.day = w;
  Object.assign(hh.hhState(state), { brief: 6, tag: w - 1, brief5: w - 6, hinTag: w });
  let tage = 0;
  while (!hh.hinDa(state) && tage < 200) { nacht(state, ctx); tage++; }
  assert.ok(hh.hinDa(state));
  state.day = hh.hhState(state).hinDa;
  assert.equal(sim.season(state, ctx).winter, false, 'Hin kommt nicht im Winter');
});

test('Nur Ostsee, kein Kreativmodus, kein Wochenhafen', () => {
  const { ctx, state } = neu(5, 3);
  state.region = 'nordsee';
  assert.equal(hh.aktiv(state), false);
  assert.deepEqual(nacht(state, ctx), []);
  state.region = 'ostsee';
  state.modules.kreativ = { an: true };
  assert.equal(hh.aktiv(state), false);
  delete state.modules.kreativ;
  state.modules.wochenhafen = { jahr: 2026, woche: 50 };
  assert.equal(hh.aktiv(state), false);
  delete state.modules.wochenhafen;
  assert.equal(hh.aktiv(state), true);
});

test('Kaputter Spielstand wird aufgeräumt, Briefe fallen an der Pinnwand als letzte ab', () => {
  const { ctx, state } = neu(5, 2);
  state.modules.hinUndHer = { brief: 'x', tag: -3, gaeste: NaN, hinDa: 2.5, passDa: 'ja' };
  const h = hh.hhState(state);
  assert.deepEqual({ brief: h.brief, tag: h.tag, gaeste: h.gaeste, hinDa: h.hinDa, passDa: h.passDa }, { brief: 0, tag: undefined, gaeste: 0, hinDa: undefined, passDa: false });
  state.day = 4;
  assert.deepEqual(nacht(state, ctx).map((e) => e.nr), [1]);
  // 15 Gästekarten dazu: die Briefe bleiben hängen und nehmen den Gästen keinen Platz (eigene ids)
  const p = post.postState(state);
  assert.equal(p.naechsteId ?? 1, 1);
  for (let i = 0; i < 15; i++) post.anPinnwand(p, { id: p.naechsteId++, art: 'ankuendigung', stammId: 100 + i, bootsname: `B${i}`, stand: i % 2 ? 'da' : 'offen', ankunft: 4, besuchTag: 9, gelesen: false });
  assert.equal(p.karten.filter((k) => k.art !== 'drueben').length, post.POST.pinnwand);
  assert.equal(p.karten.filter((k) => k.art === 'drueben').length, 1);
  assert.equal(p.karten.length, post.POST.pinnwand + 1);
});

test('Abendzeile: Post von Grete ohne Anführungszeichen, Boote weiter mit', () => {
  let l = merke([], { art: 'post', name: `${PERSON}Grete` });
  assert.equal(saetze(l)[0].text, 'Post von Grete an der Pinnwand');
  l = merke(l, { art: 'post', name: 'Butt' });
  assert.equal(saetze(l)[0].text, '2 Briefe an der Pinnwand: Grete, „Butt“');
  assert.equal(kurz(l), '2 Briefe');
  assert.equal(saetze(merke([], { art: 'post', name: `${PERSON}der Werft gegenüber` }))[0].text, 'Post von der Werft gegenüber an der Pinnwand');
});

test('Ganzes Spiel: Geld, Ruf und Boote bleiben gleich, Brief 1 kommt in Stufe 1 nach zehn Gästen', () => {
  const mit = neu(11, 1);
  const ohne = neu(11, 1, { mitGeschichte: false });
  const tage = 18;
  let briefTag = null;
  let angelegt = 0;
  for (let i = 0; i < tage; i++) {
    for (const e of tag(mit.state, mit.ctx)) {
      if (e.type === 'moored' && !mit.state.boats[e.boatId]?.stationed) angelegt++;
      if (e.type === 'postNeu' && e.art === 'drueben') { assert.equal(briefTag, null, 'nur ein Brief in Stufe 1'); briefTag = mit.state.day; assert.ok(angelegt >= 10, `erst nach zehn Gästen (${angelegt})`); }
    }
    tag(ohne.state, ohne.ctx);
  }
  assert.ok(briefTag != null, 'Brief 1 kam');
  assert.ok(briefTag > 1 && angelegt > 10, `Brief am Tag ${briefTag}, ${angelegt} Gäste`);
  assert.equal(mit.state.money, ohne.state.money, 'Geld gleich');
  assert.equal(sim.reputation(mit.state), sim.reputation(ohne.state), 'Ruf gleich');
  assert.equal(mit.state.stats.totalIncome, ohne.state.stats.totalIncome);
  assert.equal(JSON.stringify(mit.state.rng ?? null), JSON.stringify(ohne.state.rng ?? null), 'Zufall unberührt');
});

test('Werfthafen (P150): Karte der Werft einmal, sobald der Lift steht, nie am Tag eines Briefs; Helling ohne Adresse', async () => {
  const { HELLING_URL, LIFT_KARTE } = await import('../web/js/data/hin-und-her.js');
  assert.equal(HELLING_URL, '', 'Helling ist noch privat: keine Adresse, kein Link');
  const { ctx, state } = neu(5, 9);
  state.modules.hinUndHer = { brief: 7, tag: 1, stufe: 9, gaeste: 0, hinDa: 2, passDa: true };
  state.day = 10;
  assert.deepEqual(nacht(state, ctx), [], 'ohne Lift keine Karte');
  state.modules.services = { gebaut: { werft: 1 }, besuche: {}, summe: {} };
  const ev = nacht(state, ctx);
  assert.equal(ev.length, 1);
  const k = post.postState(state).karten.find((x) => x.id === 'drueben-lift');
  assert.equal(post.kartenText(k, state.day), LIFT_KARTE.text);
  assert.equal(post.kartenStand(k, state.day), 'Karte');
  assert.equal(post.kartenKopf(k).wer, ABSENDER.werft.name);
  assert.deepEqual(nacht(state, ctx), [], 'nur einmal');
  // Mitten in der Geschichte: an einem Tag mit Brief kommt die Karte erst am nächsten
  const b = neu(5, 9);
  b.state.modules.services = { gebaut: { werft: 1 }, besuche: {}, summe: {} };
  b.state.day = 4;
  const erst = nacht(b.state, b.ctx);
  assert.deepEqual(erst.map((e) => e.nr), [1]);
});
