// Tests für W2-33 "Spielstand sicher": schlanker Stand (save/verdichten.js), Version 5, Speicher voll,
// Hafen mitnehmen als Text, Tab-Sperre, gleicher Hafen beim Import, Hafen-Code mit Strand, Prüfung beim Laden,
// ?stufe= säubern, regelnBereit auf 'sim:bereit'.
// Ausführen im Repo-Ordner:  node --test tests/spielstand-sicher.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState, deserialize } from '../web/js/state.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { typesFromModule, mergeTypes } from '../web/js/bridge.js';
import { makeBoat } from '../web/js/regeln/ankuenfte.js';
import { verdichter } from '../web/js/save/verdichten.js';
import {
  _setStore, saveGame, loadGame, wrap, unwrap, SAVE_VERSION, SAVE_FORMAT, setzeVerdichter, speicherFehler,
  mitnehmenText, importInhaltText, istMitnehmenText, KEY_SAVE, KEY_BACKUP,
} from '../web/js/save/storage.js';
import * as P from '../web/js/save/plaetze.js';
import { codeAus, codeLesen, hafenAusStand } from '../web/js/data/hafencode.js';
import { regelnBereit } from '../web/js/features/regeln-bereit.js';

const boote = await Promise.all(['s', 'm', 'l', 'xl', 'xxl'].map((x) => import(`../web/js/data/boats/${x}.js`)));
const boatTypes = mergeTypes(BOAT_CATALOG, boote.flatMap(typesFromModule));
const ctx = sim.createContext({ boatTypes, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) });

function memoryStore({ quota = Infinity } = {}) {
  const m = new Map();
  return {
    m,
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      const size = [...m].reduce((n, [kk, vv]) => n + (kk === k ? 0 : vv.length), 0) + String(v).length;
      if (size > quota) { const e = new Error('voll'); e.name = 'QuotaExceededError'; throw e; }
      m.set(k, String(v));
    },
    removeItem: (k) => m.delete(k),
  };
}

let aktuellerStore = null;
const _store = () => aktuellerStore;
function setStore(s) { aktuellerStore = s; _setStore(s); }

// Ein Hafen mit vielen Booten: Stufe 5, einige Tage ohne Ansicht gespielt (alle Boote fahren selbst ein)
function vollerHafen(seed = 7, tage = 4) {
  const st = sim.applyTestStage(createState({ seed, rules: ctx.rules }), ctx, 5);
  delete st.testmodus;
  for (let i = 0; i < tage * 40; i++) sim.tick(st, ctx, (ctx.rules.dayLength + ctx.rules.eveningLength) / 40);
  return JSON.parse(JSON.stringify(st));
}

test('verdichten: Boote verlustfrei, auch mit fehlenden Feldern und Sonderwerten', () => {
  const v = verdichter(ctx, makeBoat);
  const st = vollerHafen();
  const anzahl = Object.keys(st.boats).length + st.upcoming.length;
  assert.ok(anzahl > 10, `genug Boote im Hafen (${anzahl})`);
  // Sonderfälle: Feld fehlt ganz (paid undefined heißt bezahlt), Wert weicht vom Katalog ab, unbekannte Art
  const ids = Object.keys(st.boats);
  delete st.boats[ids[0]].paid;
  st.boats[ids[1]].name = 'Eigener Name';
  st.boats[ids[2]].typeId = 'GIBT-ES-NICHT';
  const gepackt = v.packen(st);
  assert.notDeepEqual(gepackt, st);
  assert.deepEqual(v.entpacken(JSON.parse(JSON.stringify(gepackt))), st);
  assert.equal(st.boats[ids[0]].paid, undefined, 'Original unverändert');
  // nur ausgeschriebene Boote (ohne Marke) bleiben beim Entpacken, wie sie sind
  assert.deepEqual(v.entpacken(st), st);
  // Länge, Breite, Tiefgang, id, status, typeId bleiben immer im Stand
  for (const b of Object.values(gepackt.boats)) for (const k of ['id', 'status', 'typeId', 'length', 'beam', 'draft']) assert.ok(k in b, k);
  const vorher = JSON.stringify(st).length, nachher = JSON.stringify(gepackt).length;
  assert.ok(nachher < vorher * 0.85, `Stand kleiner (${vorher} -> ${nachher} Zeichen)`);
});

test('Version 5: verdichteter Stand über storage, alte Version 4 lädt unverändert', () => {
  setStore(memoryStore());
  P._reset();
  setzeVerdichter(verdichter(ctx, makeBoat));
  try {
    assert.equal(SAVE_VERSION, 5);
    const st = vollerHafen(11, 3);
    assert.ok(saveGame(st));
    const roh = JSON.parse(_store().getItem(KEY_SAVE));
    assert.equal(roh.version, 5);
    assert.ok(Object.values(roh.spiel.boats).every((b) => b._v === 1), 'Boote verdichtet');
    const r = loadGame({ pruefen: (g) => deserialize(JSON.stringify(g)) });
    assert.deepEqual(r.game, st);
    // Version 4 (ausgeschrieben) lädt
    const alt = { format: SAVE_FORMAT, version: 4, gespeichert: new Date().toISOString(), spiel: st };
    assert.deepEqual(unwrap(alt).game, st);
    // ohne Verdichter (Werkzeuge): ausgeschrieben gespeichert, trotzdem lesbar
    setzeVerdichter(null);
    const w = wrap(st);
    assert.ok(Object.values(w.spiel.boats).every((b) => !('_v' in b)));
  } finally { setzeVerdichter(null); }
});

test('Speicher voll: Grund "voll", Sicherung wird geopfert, laufender Stand geht vor', () => {
  const st = createState({ seed: 3 });
  const store = memoryStore({ quota: 3 * JSON.stringify(wrap(st)).length });
  setStore(store);
  P._reset();
  assert.ok(saveGame({ ...st, day: 1 }));
  assert.ok(saveGame({ ...st, day: 2 }));   // Sicherung (Tag 1) passt noch
  assert.equal(speicherFehler(), null);
  // Jetzt etwas Großes in den Speicher, damit nur noch der Stand selbst passt
  store.m.set('hafenmeister.bild.p9', 'x'.repeat(JSON.stringify(wrap(st)).length));
  assert.ok(saveGame({ ...st, day: 3 }), 'ohne Sicherung gespeichert');
  assert.equal(JSON.parse(store.getItem(KEY_SAVE)).spiel.day, 3);
  assert.equal(store.getItem(KEY_BACKUP), null);
  store.m.set('hafenmeister.bild.p8', 'x'.repeat(3 * JSON.stringify(wrap(st)).length));
  assert.equal(saveGame({ ...st, day: 4 }), false);
  assert.equal(speicherFehler(), 'voll');
  setStore(null);
  assert.equal(saveGame(st), false);
  assert.equal(speicherFehler(), 'kein-speicher');
});

test('Hafen mitnehmen: Text hin und zurück (gepackt und ungepackt), mit Zeilenumbrüchen', async () => {
  const st = vollerHafen(21, 2);
  const text = await mitnehmenText(st);
  assert.ok(text.startsWith('HM2:g'), 'Node kann gzip');
  assert.ok(istMitnehmenText(text));
  assert.ok(text.length < JSON.stringify(st).length / 2, `kurz (${text.length})`);
  const [{ spiel }] = await importInhaltText(`  ${text.replace(/(.{60})/g, '$1\n')}  `);
  assert.deepEqual(spiel, st);
  // ohne CompressionStream: HM2:j
  const cs = globalThis.CompressionStream;
  globalThis.CompressionStream = undefined;
  try {
    const t2 = await mitnehmenText(st);
    assert.ok(t2.startsWith('HM2:j'));
    assert.deepEqual((await importInhaltText(t2))[0].spiel, st);
  } finally { globalThis.CompressionStream = cs; }
  // Datei-Inhalt geht im selben Feld
  assert.deepEqual((await importInhaltText(JSON.stringify(wrap(st))))[0].spiel, st);
  await assert.rejects(importInhaltText('HM2:gAAAA'), /unvollständig|Hafenmeister/);
  await assert.rejects(importInhaltText(''), /Füge/);
});

test('Tab-Sperre: ein jüngerer Tab übernimmt, der ältere speichert nicht mehr', () => {
  const store = memoryStore();
  setStore(store);
  P._reset();
  P.einrichten({ namensVorschlag: () => 'Möwenhafen' });
  P.tabAnmelden();
  assert.equal(P.tabFremd(), false);
  assert.ok(P.speichernAktiv(createState({ seed: 1 })));
  // anderer Tab meldet sich an (wie ein zweites Fenster mit demselben Hafen)
  store.setItem(P.KEY_TAB, JSON.stringify({ id: 'anderer', zeit: new Date().toISOString() }));
  assert.equal(P.tabFremd(), true);
  assert.equal(P.diesesTabAktiv(), false);
  assert.equal(P.speichernAktiv(createState({ seed: 2 })), false);
  assert.equal(JSON.parse(store.getItem(KEY_SAVE)).spiel.seed, 1, 'Stand des anderen Tabs bleibt');
  // Hier weiterspielen: dieser Tab übernimmt wieder
  P.tabAnmelden();
  assert.equal(P.tabFremd(), false);
  assert.ok(P.speichernAktiv(createState({ seed: 3 })));
  // Ein Tab, der sich nie angemeldet hat (Testmodus), speichert nicht in einen fremden Hafen
  P._reset();
  assert.equal(P.tabFremd(), true);
});

test('gleicher Hafen beim Import wird erkannt (Seed, Revier, Küste)', () => {
  setStore(memoryStore());
  P._reset();
  const a = { ...createState({ seed: 4242 }), modules: { gelaende: { nr: 3, seed: 77 } } };
  P.einrichten({ namensVorschlag: () => 'Schilfdeich' });
  P.speichernAktiv(a);
  const b = { ...createState({ seed: 5 }), modules: { gelaende: { nr: 3, seed: 77 } } };
  P.importieren(b, 'Anderer');
  assert.equal(P.gleicherHafen({ ...a, day: 6 })?.name, 'Schilfdeich');
  assert.equal(P.gleicherHafen({ ...b, day: 2 })?.name, 'Anderer');
  assert.equal(P.gleicherHafen({ ...a, modules: { gelaende: { nr: 4, seed: 77 } } }), null);
  assert.equal(P.gleicherHafen({ ...a, region: 'nordsee' }), null);
});

test('Hafen-Code: Strand-Bit aus Stufe 0, nur an der Ostsee', () => {
  const st = createState({ seed: 99 });
  st.modules = { gelaende: { nr: 2, seed: 5 }, stegbild: { nr: 1 }, anfang: { an: true } };
  const h = hafenAusStand(st);
  assert.equal(h.strand, true);
  const r = codeLesen(codeAus(h));
  assert.ok(r.ok);
  assert.equal(r.hafen.strand, true);
  // ohne Stufe 0: kein Bit, alte Codes lesen strand false
  delete st.modules.anfang;
  assert.equal(codeLesen(codeAus(hafenAusStand(st))).hafen.strand, false);
  // Kreativ zählt nicht
  st.modules.anfang = { an: false };
  st.modules.kreativ = { an: true };
  assert.equal(hafenAusStand(st).strand, false);
});

test('Laden prüft Bauwerke und Module (kaputte Stufe wirft keine Gäste)', () => {
  const st = createState({ seed: 1 });
  st.buildings = { 'steg-d': 'x', mole: '2', kai: 2.6, alt: true, gut: 3, zuviel: 99 };
  st.modules = { ereignisse: 'quatsch', liste: [1, 2], ok: { a: 1 }, leer: null };
  const d = deserialize(JSON.stringify(st));
  assert.deepEqual(d.buildings, { 'steg-d': 1, mole: 2, kai: 3, alt: 1, gut: 3, zuviel: 20 });
  assert.deepEqual(d.modules.ereignisse, {});
  assert.deepEqual(d.modules.liste, {});
  assert.deepEqual(d.modules.ok, { a: 1 });
});

test('?stufe= in der Adresse: nur 1 bis letzte Stufe, sonst weg', async () => {
  const { teststufeSaeubern } = await import('../web/js/save/index.js').catch(() => ({}));
  if (!teststufeSaeubern) return; // index.js braucht den Browser zum Import (Rückfall: Browser-Test)
  const fall = (search) => {
    let neu = null;
    const r = teststufeSaeubern({ search, pathname: '/h/', hash: '' }, { state: null, replaceState: (s, t, u) => { neu = u; } }, 9);
    return { r, neu };
  };
  assert.deepEqual(fall('?stufe=-3'), { r: null, neu: '/h/' });
  assert.deepEqual(fall('?stufe=12&x=1'), { r: '9', neu: '/h/?stufe=9&x=1' });
  assert.deepEqual(fall('?stufe=4'), { r: '4', neu: null });
  assert.deepEqual(fall('?stufe=abc'), { r: null, neu: '/h/' });
});

test('regelnBereit: auf sim:bereit sofort, nicht erst nach 50 ms', async () => {
  const hoerer = new Map();
  const game = { on: (n, fn) => { hoerer.set(n, fn); return () => hoerer.delete(n); } };
  let fertig = false;
  const p = regelnBereit(game).then(() => { fertig = true; });
  game.sim = { ok: true };
  hoerer.get('sim:bereit')();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(fertig, true, 'vor dem nächsten Takt');
  await p;
  assert.equal(hoerer.has('sim:bereit'), false, 'abgemeldet');
});
