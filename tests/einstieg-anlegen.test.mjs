// W2-20 "Einstieg erklärt Anlegen und Liegegeld" (Welle 1: einstieg A1, A2, B1 bis B6; hoch C8; quer C9;
// barriere B2; s23 B6; anlegen C2): Regeln ohne Browser. Browser: tests/specs/einstieg-anlegen.spec.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../web/js/state.js';
import { ECONOMY, rulesFromEconomy } from './regeln.mjs';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import * as sim from '../web/js/sim.js';
import * as A from '../web/js/features/anfang-regeln.js';
import { naechsterSchritt, erledige, einstiegState, schritteFuer, tempoText, TEXTE, REIHENFOLGE } from '../web/js/features/einstieg.js';
import { ortText, stufe0Karten, zeitText, KARTEN } from '../web/js/features/hilfe.js';

function welt(seed = 1) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: rulesFromEconomy(ECONOMY) });
  A.haengeEin((n, f) => sim.addHook(ctx, n, f));
  const state = createState({ seed, rules: ctx.rules });
  A.starteStufe0(state);
  return { ctx, state };
}

const lage = (x = {}) => ({ tag: 1, bootImBild: false, willkommenSek: 0, abend: false, muenzen: false,
  bauenSichtbar: true, tafelSichtbar: true, ohneZiele: false, karteOffen: false, ...x });

test('A1: Die erste Box bringt noch heute ein Gastboot (vorher erst am nächsten Morgen)', () => {
  for (const seed of [1, 2, 3, 4, 5]) for (const boxBei of [20, 60, 110, 180, 240]) {
    const { state, ctx } = welt(seed);
    let box = null, boot = null;
    for (let t = 1; t <= 600 && boot == null; t++) {
      sim.tick(state, ctx, 1);
      if (t === boxBei) {
        state.money = 1000;
        let k;
        while ((k = A.kaufen(state)).ok) if (k.art === 'box') { box = t; break; }
      }
      if (box != null && Object.values(state.boats).some((b) => !b.stationed)) boot = t;
    }
    assert.ok(box != null, `Seed ${seed}: Box gekauft`);
    assert.equal(state.day, 1, `Seed ${seed}, Box bei ${boxBei} s: Boot am selben Tag`);
    assert.ok(boot - box <= 15, `Seed ${seed}, Box bei ${boxBei} s: Boot nach ${boot - box} s`);
  }
});

test('A1: Eine Box am Abend bestellt keinen Gast in die Nacht', () => {
  const { state, ctx } = welt(3);
  while (state.phase === 'day') sim.tick(state, ctx, 1);
  state.money = 1000;
  let k;
  while ((k = A.kaufen(state)).ok) if (k.art === 'box') break;
  for (let i = 0; i < 20; i++) sim.tick(state, ctx, 1);
  assert.equal(Object.values(state.boats).filter((b) => !b.stationed).length, 0);
  assert.equal(state.modules.anfang.gastFaellig, undefined, 'die Bestellung verfällt');
});

test('A1: Nie mehr Gastboote als Boxen, auch mit der Bestellung', () => {
  const { state, ctx } = welt(5);
  state.money = 1000;
  let k;
  while ((k = A.kaufen(state)).ok) if (k.art === 'box') break;
  let mehr = 0;
  for (let t = 0; t < 1500; t++) {
    sim.tick(state, ctx, 1);
    if (Object.values(state.boats).filter((b) => !b.stationed).length > 1) mehr++;
    for (const b of sim.waitingBoats(state)) {
      const f = sim.fittingBerths(state, ctx, b.id);
      if (f.length) sim.assign(state, ctx, b.id, f[0].id ?? f[0]);
    }
  }
  assert.equal(mehr, 0);
});

test('A1/B4: Der Einstieg zählt seinen Tag ab dem ersten Boot im Bild', () => {
  // Box spät am Tag 1, das Boot ist erst am Morgen von Tag 2 im Bild: der Einstieg beginnt dann, statt zu enden
  const e = einstiegState({});
  assert.equal(naechsterSchritt(e, lage({ tag: 1 })), 'willkommen');
  assert.equal(naechsterSchritt(e, lage({ tag: 1, abend: true })), null);
  assert.equal(naechsterSchritt(e, lage({ tag: 2 })), 'willkommen', 'Tag 2 ohne Boot: läuft weiter');
  assert.equal(naechsterSchritt(e, lage({ tag: 2, bootImBild: true, willkommenSek: 9 })), 'anlegen');
  assert.equal(e.fertig, false);
  assert.equal(naechsterSchritt(e, lage({ tag: 3, bootImBild: true })), null, 'einen Tag nach dem ersten Boot ist Schluss');
  assert.equal(e.fertig, true);
  // Kommt nie ein Boot ins Bild, schließt er spätestens nach zwei Tagen
  const f = einstiegState({});
  naechsterSchritt(f, lage({ tag: 4 }));
  naechsterSchritt(f, lage({ tag: 5 }));
  assert.equal(f.fertig, false);
  naechsterSchritt(f, lage({ tag: 6 }));
  assert.equal(f.fertig, true);
});

test('B1: Liegegeld erst nach dem eigenen Anlegen', () => {
  const e = einstiegState({});
  erledige(e, 'willkommen');
  assert.equal(naechsterSchritt(e, lage({ muenzen: true })), null, 'Münze an einem Boot, das von selbst kam, zählt nicht');
  assert.equal(naechsterSchritt(e, lage({ muenzen: true, bootImBild: true })), 'anlegen');
  erledige(e, 'anlegen');
  assert.equal(naechsterSchritt(e, lage({ muenzen: true })), 'muenzen');
  assert.equal(naechsterSchritt(e, lage()), null, 'Vorspulen erst nach der eigenen Münze');
});

test('B2: Stufe 0 zählt vier Schritte, der klassische Start vor den Tageszielen fünf', () => {
  assert.deepEqual(schritteFuer({ ohneBauen: true, ohneZiele: true }), ['willkommen', 'anlegen', 'muenzen', 'tempo']);
  assert.equal(schritteFuer({ ohneZiele: true }).length, 5);
  assert.deepEqual(schritteFuer({}), REIHENFOLGE);
  assert.ok(TEXTE.willkommenStufe0.titel && TEXTE.willkommenStufe0.text && TEXTE.willkommenStufe0.kurz);
  assert.doesNotMatch(TEXTE.willkommenStufe0.text, /schon unterwegs/);
  const t0 = tempoText({ stufe0: true });
  assert.doesNotMatch(t0.text, /Bis zum Abend kommen weitere Boote/);
  assert.match(t0.text, /Jede neue Box/);
});

test('B4: Wiederholt am Abend oder in Stufe 0 ohne Box: eine Vorab-Blase, dann wartet er', () => {
  const e = einstiegState({});
  e.neu = true;
  assert.equal(naechsterSchritt(e, lage({ wartet: true })), 'vorab');
  e.vorab = true;
  assert.equal(naechsterSchritt(e, lage({ wartet: true })), null);
  const f = einstiegState({});
  f.neu = true;
  assert.equal(naechsterSchritt(f, lage({ abend: true })), 'vorab');
  f.vorab = true;
  assert.equal(naechsterSchritt(f, lage({ abend: true })), null);
  assert.equal(naechsterSchritt(f, lage({ tag: 2 })), 'willkommen', 'am Morgen beginnt er');
  assert.equal(f.fertig, false);
  for (const id of ['vorabMorgen', 'vorabBox']) assert.ok(TEXTE[id].titel && TEXTE[id].text && TEXTE[id].kurz, id);
  // Ohne "wiederholen" bleibt alles wie bisher: keine Vorab-Blase
  assert.equal(naechsterSchritt(einstiegState({}), lage({ wartet: true })), null);
});

test('barriere B2 und quer C9: Vorspul-Text kennt "Nie selbst einfahren" und den Ort der Zeit', () => {
  assert.match(tempoText({ selbst: true }).text, /fährt selbst ein/);
  assert.doesNotMatch(tempoText({ selbst: false }).text, /selbst ein/);
  assert.doesNotMatch(tempoText({ selbst: false, stufe0: true }).text, /selbst/);
  assert.match(tempoText({ ort: 'Unten rechts' }).text, /Unten rechts hältst du/);
  assert.match(tempoText({ ort: 'Unten rechts' }).kurz, /unten rechts/);
  assert.match(zeitText('Links'), /^Links: Pause/);
  assert.equal(ortText({ left: 10, top: 780, width: 200, height: 80 }, 390, 844), 'Unten links');
  assert.equal(ortText({ left: 180, top: 780, width: 200, height: 80 }, 390, 844), 'Unten rechts');
  assert.equal(ortText({ left: 10, top: 150, width: 200, height: 80 }, 844, 390), 'Links', 'Handy quer: Zeit in der linken Spalte');
  assert.equal(ortText(null, 390, 844), 'Unten links');
});

test('B3: Die Hilfe kennt Stufe 0: Strand statt Bauen und Tagesziele', () => {
  const k = stufe0Karten();
  assert.equal(k.length, KARTEN.length, 'gleich viele Karten');
  const titel = k.map((x) => x.titel);
  for (const t of ['Ruderboot verleihen', 'Planke für Planke', 'Kleine Käufe', 'Die ersten Gäste', 'Zeit', 'Ziel von Stufe 0']) assert.ok(titel.includes(t), t);
  assert.ok(!titel.includes('Bauen') && !titel.includes('Tagesziele und Ausbau'));
  const plank = k.find((x) => x.titel === 'Planke für Planke').text;
  assert.ok(plank.includes(`Nach ${ECONOMY.anfang.planken[0]} Planken`), plank);
  assert.ok(plank.includes(`${ECONOMY.anfang.box} €`), plank);
  assert.ok(k.find((x) => x.titel === 'Ziel von Stufe 0').text.includes(String(ECONOMY.anfang.ziel.gaeste)));
});
