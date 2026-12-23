// Kreativmodus (P45, features/kreativ.js, docs/kreativ.md): eigener Spielstand ohne Geld und Zeitdruck,
// Ausbau ohne Gäste- und Rufziel, frei gesetzte Stücke, Erfolge und Nordsee bleiben außen vor.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState, deserialize, serialize } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { RULES } from '../web/js/data/rules.js';
import { erstelleRegeln } from '../web/js/services/rules.js';
import { WAHLPLAETZE, SERVICES } from '../web/js/data/services.js';
import {
  KREATIV, STUECKE, START_STUFEN, istKreativ, kreativState, kreativStart, kasseAuffuellen,
  stueckSetzen, stueckEntfernen, stueckDrehen, stueckVerschieben, naechstesStueck,
} from '../web/js/features/kreativ.js';
import { infoAus } from '../web/js/save/plaetze.js';
import * as reviere from '../web/js/save/reviere.js';
import { infoText } from '../web/js/save/save-panel.js';

const ctxNeu = () => sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN, rules: sim.rulesFromEconomy(ECONOMY) });
function kreativ(stufe = 1) {
  const ctx = ctxNeu();
  const state = kreativStart(createState({ seed: 7, rules: ctx.rules }), RULES, stufe);
  return { ctx, state };
}
function speicherAttrappe() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}

test('Zahlen stehen in economy.js: volle Kasse, Höchstzahl der Stücke', () => {
  assert.equal(KREATIV, ECONOMY.kreativ);
  assert.ok(KREATIV.kasse >= 100000, 'Kasse reicht für jeden Ausbau');
  assert.ok(KREATIV.maxStuecke >= 50 && KREATIV.maxStuecke <= 300);
  assert.deepEqual(START_STUFEN, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.equal(new Set(STUECKE.map((s) => s.id)).size, STUECKE.length);
  for (const s of STUECKE) assert.ok(s.r > 0 && s.r < 3 && s.name && s.kurz && ['deko', 'ziel'].includes(s.quelle), s.id);
});

test('Kreativ-Start: echter Spielstand (kein Testmodus), Stufe wie gewählt, alles bis dahin gebaut, Kasse voll', () => {
  for (const n of START_STUFEN) {
    const { ctx, state } = kreativ(n);
    assert.ok(istKreativ(state));
    assert.equal(state.stage, n);
    assert.equal(state.testmodus, undefined, 'wird gespeichert');
    assert.equal(state.money, KREATIV.kasse);
    assert.equal(state.modules.kreativ.startStufe, n);
    assert.equal(state.modules.einstieg.fertig, true, 'ohne Einführung');
    for (let k = 1; k < n; k++) {
      const p = ctx.rules.stageGoals[k]?.project;
      if (p) assert.equal(state.buildings[p], 1, `Stufe ${n}: Ausbau ${p} steht`);
    }
  }
  // Unbekannte Stufe: Stufe 1
  assert.equal(kreativ(10).state.stage, 1);
});

test('Kreativ-Start (Welle 1, kreativ B2): Hafenbüro und Services der früheren Stufen stehen, je Wahlplatz eine Option', () => {
  const R = erstelleRegeln();
  assert.equal(kreativ(1).state.office, 0);
  assert.deepEqual(kreativ(1).state.modules.services?.gebaut ?? {}, {}, 'Stufe 1: noch nichts');
  for (const n of START_STUFEN) {
    const { state } = kreativ(n);
    const z = state.modules.services ?? { gebaut: {}, besuche: {}, summe: {} };
    // Büro: jede Büro-Stufe, die vor Stufe n baubar war
    const buero = Object.keys(RULES.office.cost).map(Number).filter((k) => RULES.office.fromStage[k] < n);
    assert.equal(state.office, buero.length ? Math.max(...buero) : 0, `Stufe ${n}: Büro`);
    for (const s of SERVICES) {
      const lvl = z.gebaut[s.id] ?? 0;
      // nichts aus Stufe n oder später, außer Geschenken der Stufe (Fähre, Werft)
      for (let k = 0; k < lvl; k++) {
        const ab = s.stufen[k].abStufe ?? s.abStufe;
        assert.ok(ab < n || (s.geschenkt && k === 0 && s.abStufe <= n), `Stufe ${n}: ${s.id} ${k + 1} zu früh`);
      }
      // was frei baubar war, steht (außer gesperrt durch die andere Option eines Wahlplatzes)
      const p = R.pruefe(z, s.id, { stufe: n - 1, ruf: 5, immer: true });
      assert.ok(!p.ok || p.umbau, `Stufe ${n}: ${s.id} fehlt`);
    }
    // Ein Wahlplatz trägt höchstens eine Option über ihrer Wahlstufe
    for (const w of WAHLPLAETZE) {
      const belegt = w.optionen.filter((o) => (z.gebaut[o.id] ?? 0) >= o.stufe);
      assert.ok(belegt.length <= 1, `Stufe ${n}: Wahlplatz ${w.id} doppelt`);
    }
    if (n >= 3) assert.ok(z.gebaut.hafencafe >= 1 && !z.gebaut.eisdiele, 'Café statt Eisdiele');
    if (n >= 8) assert.equal(z.gebaut.faehre >= 1, true, 'Fähre geschenkt');
    if (n === 9) assert.equal(z.gebaut.werft, 1, 'Werft geschenkt');
  }
  // Der Stand übersteht Speichern und Laden
  const { state } = kreativ(9);
  assert.deepEqual(deserialize(serialize(state)).modules.services.gebaut, state.modules.services.gebaut);
});

test('Ein normales Spiel ist kein Kreativ-Hafen und braucht weiter Gäste und Ruf', () => {
  const ctx = ctxNeu();
  const state = createState({ seed: 3, rules: ctx.rules });
  state.money = 1e6;
  assert.equal(istKreativ(state), false);
  const r = sim.canAdvanceStage(state, ctx);
  assert.equal(r.ok, false);
  assert.ok(r.missing.includes('guests'));
});

test('Ausbau im Kreativmodus: ohne Gäste- und Rufziel, bis zur höchsten Stufe (9), Kasse bleibt voll', () => {
  const { ctx, state } = kreativ(1);
  state.ratings = state.ratings.map(() => 1);   // schlechter Ruf zählt nicht
  for (let n = 1; n < ctx.rules.maxStage; n++) {
    const c = sim.canAdvanceStage(state, ctx);
    assert.equal(c.ok, true, `Stufe ${n}: ${c.missing}`);
    const r = sim.advanceStage(state, ctx);
    assert.equal(r.ok, true);
    assert.equal(state.stage, n + 1);
    kasseAuffuellen(state);
    assert.equal(state.money, KREATIV.kasse);
  }
  assert.deepEqual(sim.canAdvanceStage(state, ctx).missing, ['max']);
});

test('Kasse: nach Ausgaben und Einnahmen wieder genau auf der Kreativ-Kasse, im normalen Spiel unberührt', () => {
  const { state } = kreativ(2);
  assert.equal(sim.spend(state, 12345), true);
  assert.equal(kasseAuffuellen(state), true);
  assert.equal(state.money, KREATIV.kasse);
  sim.addIncome(state, 500);
  kasseAuffuellen(state);
  assert.equal(state.money, KREATIV.kasse);
  assert.equal(kasseAuffuellen(state), false, 'nichts zu tun');
  const normal = createState({ seed: 1 });
  normal.money = 42;
  assert.equal(kasseAuffuellen(normal), false);
  assert.equal(normal.money, 42);
});

test('Stücke setzen, drehen, verschieben, wegnehmen, nächstes finden', () => {
  const { state } = kreativ(3);
  assert.equal(stueckSetzen(state, 'baenke', 10.123, -4.567, 0.5).ok, true);
  assert.equal(stueckSetzen(state, 'tonne', 20, 5).index, 1);
  assert.deepEqual(state.modules.kreativ.deko[0], { a: 'baenke', x: 10.12, z: -4.57, d: 0.5 });
  assert.equal(stueckSetzen(state, 'schloss', 0, 0).grund, 'art');
  assert.equal(stueckSetzen(state, 'baeume', NaN, 0).grund, 'ort');
  // Drehen: Achteldrehung, bleibt zwischen 0 und 2π
  for (let i = 0; i < 9; i++) stueckDrehen(state, 1);
  assert.ok(Math.abs(state.modules.kreativ.deko[1].d - Math.PI / 4) < 0.01);
  assert.equal(stueckDrehen(state, 7).ok, false);
  // Nächstes Stück: innerhalb Halbmesser plus Abstand
  assert.equal(naechstesStueck(state, 10.5, -4.2, 0.6), 0);
  assert.equal(naechstesStueck(state, 30, 30, 0.6), -1);
  assert.equal(stueckVerschieben(state, 0, 1, 2).ok, true);
  assert.equal(naechstesStueck(state, 1, 2, 0.1), 0);
  assert.equal(state.modules.kreativ.deko[0].d, 0.5, 'Drehung bleibt beim Verschieben');
  assert.equal(stueckEntfernen(state, 0).stueck.a, 'baenke');
  assert.equal(state.modules.kreativ.deko.length, 1);
  assert.equal(stueckEntfernen(state, 5).ok, false);
  // Nur im Kreativ-Hafen
  const normal = createState({ seed: 1 });
  assert.equal(stueckSetzen(normal, 'baenke', 0, 0).grund, 'modus');
});

test('Höchstzahl: mehr als maxStuecke gehen nicht', () => {
  const { state } = kreativ(1);
  for (let i = 0; i < KREATIV.maxStuecke; i++) assert.equal(stueckSetzen(state, 'kuebel', i * 3, 0).ok, true);
  assert.equal(stueckSetzen(state, 'kuebel', -5, 0).grund, 'voll');
  stueckEntfernen(state, 0);
  assert.equal(stueckSetzen(state, 'kuebel', -5, 0).ok, true);
});

test('Spielstand: Kreativ-Hafen übersteht Speichern und Laden, kaputte Stücke fallen weg', () => {
  const { state } = kreativ(4);
  stueckSetzen(state, 'laternen', 3, 4, 1);
  const geladen = deserialize(serialize(state));
  assert.ok(istKreativ(geladen));
  assert.equal(geladen.stage, 4);
  assert.equal(geladen.modules.kreativ.deko.length, 1);
  geladen.modules.kreativ.deko.push({ a: 'ufo', x: 1, z: 1 }, { a: 'baenke', x: 'x', z: 1 }, null, { a: 'baeume', x: 1e9, z: 0 }, { a: 'anker', x: 2, z: 2, d: -1 });
  geladen.modules.kreativ.startStufe = 99;
  const m = kreativState(geladen);
  assert.deepEqual(m.deko.map((s) => s.a), ['laternen', 'anker']);
  assert.ok(m.deko[1].d > 0 && m.deko[1].d < Math.PI * 2, 'Winkel wieder zwischen 0 und 2π');
  assert.equal(m.startStufe, 1);
  // Zu viele Stücke (alter oder fremder Stand): auf die Höchstzahl gekürzt
  geladen.modules.kreativ.deko = Array.from({ length: KREATIV.maxStuecke + 20 }, (_, i) => ({ a: 'kuebel', x: i, z: 0, d: 0 }));
  assert.equal(kreativState(geladen).deko.length, KREATIV.maxStuecke);
});

test('Speicherplätze: Kreativ-Häfen sind in der Liste markiert und schalten die Nordsee nicht frei', () => {
  const { state } = kreativ(6);
  const info = infoAus(state);
  assert.equal(info.kreativ, true);
  assert.match(infoText(info), /^Kreativ · Stufe 6/);
  assert.doesNotMatch(infoText(info), /€/);
  assert.equal(infoAus(createState({ seed: 2 })).kreativ, undefined);
  // Verzeichnis mit einem Kreativ-Hafen auf Stufe 6: Nordsee bleibt zu
  const speicher = speicherAttrappe();
  const v = { plaetze: [{ id: 'a', info }] };
  assert.equal(reviere.nordseeFrei(speicher, v), false);
  assert.equal(reviere.merken(speicher, state, 4.8, v), false);
  assert.equal(reviere.lesen(speicher).ostsee, undefined, 'nichts gemerkt');
  // derselbe Hafen ohne Kreativ würde sie freischalten
  assert.equal(reviere.nordseeFrei(speicher, { plaetze: [{ id: 'a', info: { ...info, kreativ: undefined } }] }), true);
});
