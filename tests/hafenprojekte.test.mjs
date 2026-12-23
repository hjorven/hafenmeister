// Hafenprojekte (W2-25, docs/hafenprojekte.md): Regeln ohne Browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState, serialize, deserialize } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { angebote, kaufen, bonus, gebaut, haengeEin, preis, IDS, TEXTE, ZAHLEN } from '../web/js/features/hafenprojekte-regeln.js';
import { tageswert } from '../web/js/features/saisonziele-regeln.js';

function neu() {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) });
  const state = createState({ seed: 3 });
  haengeEin((n, f) => sim.addHook(ctx, n, f), () => state);
  return { ctx, state };
}

test('Jedes Projekt hat Texte für jeden Abschnitt und Preise in Tageswerten', () => {
  assert.ok(IDS.length >= 4);
  for (const id of IDS) {
    const z = ZAHLEN.projekte[id];
    assert.ok(TEXTE[id]?.name, id);
    assert.equal(TEXTE[id].abschnitte.length, z.kosten.length, `${id}: ein Text je Abschnitt`);
    assert.ok(z.anker > 0, `${id}: jeder Abschnitt wirkt`);
  }
  const s = { stage: 9 };
  assert.equal(preis(s, 'museum', 1), Math.round((ZAHLEN.projekte.museum.kosten[0] * tageswert(9)) / 1000) * 1000);
  assert.ok(preis({ stage: 9 }, 'museum', 1) > preis({ stage: 7 }, 'museum', 1), 'wächst mit der Stufe');
});

test('Erst nach dem Regionsabschluss, nicht im Kreativmodus', () => {
  const { state } = neu();
  state.stage = 6;
  assert.deepEqual(angebote(state), []);
  state.regionDone = true;
  assert.equal(angebote(state).length, IDS.length);
  state.modules.kreativ = { an: true };
  assert.deepEqual(angebote(state), []);
});

test('Ein Bautrupp: ein Abschnitt zur Zeit, über Nacht fertig, wirkt auf die Bewertung', () => {
  const { ctx, state } = neu();
  state.stage = 9;
  state.regionDone = true;
  state.money = 10_000_000;
  const id = IDS[0];
  const a = angebote(state).find((x) => x.id === id);
  assert.equal(a.nr, 1);
  const geld = state.money;
  assert.equal(kaufen(state, id).ok, true);
  assert.equal(state.money, geld - a.kosten);
  // Während der Bautrupp arbeitet, sind alle anderen gesperrt
  for (const b of angebote(state)) assert.ok(b.gesperrt, b.id);
  assert.equal(kaufen(state, IDS[1]).grund, 'bautrupp');
  assert.equal(bonus(state), 0);
  // Nacht: fertig
  const events = [];
  for (const fn of ctx.hooks.night) fn({ state, ctx, events });
  assert.equal(gebaut(state, id), 1);
  assert.ok(events.some((e) => e.type === 'projektFertig' && e.id === id && e.nr === 1 && !e.fertig));
  assert.equal(bonus(state), ZAHLEN.projekte[id].anker);
  // Hook 'schoen' hebt die Bewertung (regeln/ruf.js)
  let schoen = 0;
  for (const fn of ctx.hooks.schoen) schoen += fn({ ctx });
  assert.equal(schoen, ZAHLEN.projekte[id].anker);
  // nächster Abschnitt
  state.day++;
  assert.equal(angebote(state).find((x) => x.id === id).nr, 2);
});

test('Ohne Geld kein Abschnitt, fertige Projekte verschwinden aus der Liste, Spielstand bleibt', () => {
  const { ctx, state } = neu();
  state.stage = 9;
  state.regionDone = true;
  state.money = 0;
  assert.equal(kaufen(state, IDS[0]).grund, 'geld');
  state.money = 1e9;
  const id = IDS[0];
  for (let i = 0; i < ZAHLEN.projekte[id].kosten.length; i++) {
    assert.equal(kaufen(state, id).ok, true, `Abschnitt ${i + 1}`);
    const ev = [];
    for (const fn of ctx.hooks.night) fn({ state, ctx, events: ev });
    state.day++;
    if (i === ZAHLEN.projekte[id].kosten.length - 1) assert.ok(ev.some((e) => e.type === 'projektFertig' && e.fertig));
  }
  assert.ok(!angebote(state).some((x) => x.id === id));
  const geladen = deserialize(serialize(state));
  assert.equal(gebaut(geladen, id), ZAHLEN.projekte[id].kosten.length);
  assert.equal(bonus(geladen), bonus(state));
});
