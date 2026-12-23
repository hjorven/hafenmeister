// Hafensignal mit Reede (P91): Regeln ohne Browser (features/hafensignal-regeln.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Signalsteuerung, FARBE } from '../web/js/features/hafensignal-regeln.js';
import { signalSatz } from '../web/js/features/hafensignal.js';
import { ECONOMY } from '../web/js/data/economy.js';

const cfg = { konvoi: 3, rotHoechstensS: 45, einPhaseS: 30, ausPhaseS: 20, unterwegsHoechstensS: 240 };

test('Zahlen stehen in economy.js', () => {
  const h = ECONOMY.hafensignal;
  assert.equal(h.abStufe, 5);
  for (const k of ['konvoi', 'ausNahM', 'ausDraussenM', 'grossNahM', 'rotHoechstensS', 'einPhaseS', 'ausPhaseS', 'unterwegsHoechstensS']) assert.ok(h[k] > 0, k);
});

test('frei: höchstens freiHoechstens Boote unterwegs, der Rest wartet in der Reihenfolge der Ankunft', () => {
  const s = new Signalsteuerung({ ...cfg, freiHoechstens: 3 });
  s.takt(0, { aus: 0 });
  assert.equal(s.anfrage('a', 0), true);
  assert.equal(s.anfrage('b', 1), true);
  assert.equal(s.anfrage('c', 2), true);
  assert.equal(s.anfrage('d', 3), false);
  assert.equal(s.anfrage('e', 4), false);
  assert.equal(s.zustand.grund, 'voll');
  assert.equal(s.zustand.farbe, FARBE.rot);
  s.fertig('a');
  s.takt(5, { aus: 0 });
  assert.equal(s.darf('d'), true, 'd kam vor e');
  assert.equal(s.darf('e'), false);
});

test('rot, solange Boote auslaufen; danach grün', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 2 });
  assert.equal(s.anfrage('a', 0), false);
  assert.equal(s.zustand.farbe, FARBE.rot);
  assert.equal(s.zustand.grund, 'auslaufen');
  s.takt(10, { aus: 0 });
  s.anfrage('a', 10);
  assert.equal(s.darf('a'), true);
  assert.equal(s.zustand.farbe, FARBE.gruen);
});

test('Großschiff vor der Einfahrt: rot für alle, auch in der Einlauf-Phase', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 0, gross: true });
  assert.equal(s.anfrage('a', 0), false);
  assert.equal(s.zustand.grund, 'grossschiff');
  for (let t = 1; t < 120; t++) { s.anfrage('a', t); s.takt(t, { aus: 0, gross: true }); }
  assert.equal(s.darf('a'), false);
});

test('niemand wartet ewig: nach rotHoechstensS eine Einlauf-Phase, danach wieder Auslaufen', () => {
  const s = new Signalsteuerung(cfg);
  let t = 0;
  for (; t < 44; t++) { s.takt(t, { aus: 3 }); s.anfrage('a', t); }
  assert.equal(s.darf('a'), false);
  for (; t < 46; t++) { s.takt(t, { aus: 3 }); s.anfrage('a', t); }
  assert.equal(s.darf('a'), true, 'nach 45 s darf das älteste Boot');
  assert.equal(s.imVorrang('a'), true, 'in der Einfahrt mit Vorrang vor Auslaufenden');
  assert.equal(s.zustand.einPhase, true);
  // nach der Phase hat das Auslaufen wieder Vorrang, ein neu Wartender wartet
  for (; t < 46 + 30; t++) s.takt(t, { aus: 3 });
  s.anfrage('b', t);
  s.takt(t, { aus: 3 });
  assert.equal(s.darf('b'), false);
  assert.equal(s.zustand.grund, 'auslaufen');
});

test('Vorrang vom Spieler: läuft als Nächstes ein, auch vor älteren und bei Auslaufenden', () => {
  const s = new Signalsteuerung(cfg);
  s.takt(0, { aus: 1 });
  s.anfrage('alt', 0);
  s.anfrage('alt', 4);
  s.anfrage('neu', 5);
  assert.equal(s.vorrang('neu', 6), true);
  assert.equal(s.darf('neu'), true);
  assert.equal(s.darf('alt'), true, 'in der Einlauf-Phase darf auch das ältere mit');
  assert.equal(s.vorrang('weg', 6), false, 'nur Wartende');
});

test('Vorrang ordnet die Reihe, wenn die Einfahrt voll ist', () => {
  const s = new Signalsteuerung({ ...cfg, konvoi: 1, freiHoechstens: 1 });
  s.takt(0, { aus: 0 });
  s.anfrage('x', 0);
  s.anfrage('a', 1); s.anfrage('b', 2);
  s.vorrang('b', 3);
  assert.deepEqual(s.zustand.wartend.map((w) => w.k), ['b', 'a']);
  s.fertig('x');
  s.takt(4, { aus: 0 });
  assert.equal(s.darf('b'), true);
  assert.equal(s.darf('a'), false);
});

test('großes Schiff allein; kleine Boote überholen es nur bis grossVorlaufS (W2-08)', () => {
  const s = new Signalsteuerung({ ...cfg, grossVorlaufS: 20 });
  s.takt(0, { aus: 0 });
  assert.equal(s.anfrage('m', 0), true);
  assert.equal(s.anfrage('xl', 1, { gross: true }), false, 'wartet, bis die Einfahrt leer ist');
  assert.equal(s.anfrage('s', 2), true, 'ein kleines Boot darf vorbei, solange das große noch nicht lange wartet');
  for (let t = 3; t <= 25; t += 2) { s.anfrage('xl', t, { gross: true }); s.takt(t, { aus: 0 }); }
  assert.equal(s.anfrage('t', 25), false, 'nach grossVorlaufS überholt niemand mehr');
  assert.equal(s.zustand.grund, 'grosswartet', 'die Tafel sagt, warum alle warten');
  s.fertig('m'); s.fertig('s');
  s.anfrage('xl', 26, { gross: true });
  s.takt(26, { aus: 0 });
  assert.equal(s.darf('xl'), true);
  assert.equal(s.zustand.grund, 'grossschiff', 'großes Schiff läuft ein: rot für die anderen');
  assert.equal(s.anfrage('t', 27), false, 'hinter dem großen Schiff erst, wenn es durch ist');
  s.fertig('xl');
  s.takt(28, { aus: 0 });
  assert.equal(s.anfrage('t', 28), true);
});

test('wer nicht mehr fragt, fällt aus der Reihe; Unterwegs zählt nach unterwegsHoechstensS nicht mehr', () => {
  const s = new Signalsteuerung({ ...cfg, konvoi: 1, freiHoechstens: 1 });
  s.takt(0, { aus: 0 });
  s.anfrage('a', 0);
  s.anfrage('b', 0);
  s.takt(10, { aus: 0 });
  assert.equal(s.wartet('b'), false, 'b fragte seit 10 s nicht mehr');
  assert.equal(s.anfrage('c', 10), false, 'a ist noch unterwegs');
  s.takt(241, { aus: 0 });
  assert.equal(s.anfrage('c', 241), true, 'a zählt nach 240 s nicht mehr');
});

test('Konvoi zählt erst nahe der Einfahrt; wer weit draußen still steht, gibt seinen Platz frei (W2-08)', () => {
  const s = new Signalsteuerung({ ...cfg, konvoi: 2, freiHoechstens: 4, stehtHoechstensS: 40 });
  s.takt(0, { aus: 0 });
  for (const k of ['a', 'b', 'c', 'd']) assert.equal(s.anfrage(k, 0), true, `${k} auf dem Weg von der Reede`);
  assert.equal(s.anfrage('e', 0), false, 'höchstens freiHoechstens unterwegs');
  // a und b sind an der Einfahrt: der Konvoi ist voll, auch wenn weniger als freiHoechstens unterwegs sind
  s.fertig('c'); s.fertig('d');
  s.takt(1, { aus: 0, nah: new Set(['a', 'b']) });
  assert.equal(s.anfrage('e', 1), false, 'konvoi nahe der Einfahrt voll');
  assert.equal(s.zustand.grund, 'voll');
  // b steht weit draußen fest: nach stehtHoechstensS zählt es nicht mehr
  s.takt(50, { aus: 0, nah: new Set(['a']), steht: new Map([['b', 45]]) });
  assert.equal(s.anfrage('e', 50), true, 'stehender Freigegebener gibt seinen Platz frei');
});

test('wer an der Boje noch nicht abgelegt hat, hält nur seinen Platz in der Reihe (W2-08)', () => {
  const s = new Signalsteuerung({ ...cfg, freiHoechstens: 1 });
  s.takt(0, { aus: 0 });
  assert.equal(s.anfrage('a', 0, { bereit: false }), true, 'a wäre dran');
  assert.equal(s.darf('a'), false, 'aber noch nicht freigegeben, zählt nicht als unterwegs');
  assert.equal(s.anfrage('b', 1), true, 'b ist bereit und darf vorbei');
  assert.equal(s.anfrage('a', 2, { bereit: false }), false, 'jetzt ist die Einfahrt voll, a ist nicht mehr dran');
  s.fertig('b');
  s.takt(3, { aus: 0 });
  assert.equal(s.anfrage('a', 3), true);
});

test('Ablegen aus dem Hafen wartet, solange Einlaufende von der Reede kommen; nicht länger als ausWarteS (W2-08)', () => {
  const s = new Signalsteuerung({ ...cfg, ausWarteS: 20 });
  s.takt(0, { aus: 0 });
  assert.equal(s.ablegen('box', 0), true, 'niemand unterwegs: ablegen');
  assert.equal(s.anfrage('a', 0), true);
  assert.equal(s.ablegen('box2', 1), false, 'a kommt von der Reede: in der Box warten');
  for (let t = 2; t <= 21; t++) { s.ablegen('box2', t); s.takt(t, { aus: 0 }); }
  assert.equal(s.anfrage('b', 21), false, 'nach ausWarteS ist das Auslaufen dran');
  assert.equal(s.zustand.grund, 'auslaufen');
});

test('Satz auf der Tafel', () => {
  assert.match(signalSatz({ grund: 'auslaufen', wartend: [1, 2], einPhase: false }), /Ausfahrende haben Vorrang\. 2 Boote warten draußen/);
  assert.match(signalSatz({ grund: 'grossschiff', wartend: [1], einPhase: false }), /großes Schiff.*Ein Boot wartet/);
  assert.match(signalSatz({ grund: 'grosswartet', wartend: [1, 2, 3], einPhase: false }), /großes Schiff ist als Nächstes dran/);
  assert.equal(signalSatz({ grund: null, wartend: [], einPhase: false }), 'Frei: Boote dürfen einlaufen.');
});

// ---- W2-08: Liegegeld beim Festmachen, Reede wie eine Boje (regeln/hafengeld.js)
import * as sim from '../web/js/sim.js';
import { boatTypes, berths } from './fixtures.mjs';
import { testBoot, ruhigerStand } from './regeln.mjs';
import { warteplaetze } from '../web/js/render/landschaft/gelaende.js';
import { zeit } from '../web/js/features/hafensignal.js';
import { gruendeAusAbreise, GRUND } from '../web/js/ui/gaestebuch-daten.js';

function reedeStand() {
  const ctx = sim.createContext({ boatTypes, berths });
  ctx.rules.queue.selfEnterAfter = null;
  ctx.rules.queue.buoyFee = 0.2;
  ctx.rules.office.autoCollect = Infinity;
  let draussen = true;
  ctx.gebuehrBeimFest = () => draussen;
  const s = ruhigerStand({ stage: 3 });
  return { ctx, s, rein: () => { draussen = false; } };
}

test('Reede: Liegegeld erst beim Festmachen, Bojengeld geht davon ab', () => {
  const { ctx, s, rein } = reedeStand();
  const b = testBoot(s, { wishes: ['strom'] });
  const r = sim.assign(s, ctx, b.id, 'C1');
  assert.equal(r.ok, true);
  assert.equal(r.events.some((e) => e.type === 'feeReady'), false, 'noch draußen: nichts fällig');
  assert.ok(b.reede, 'vorgemerkt');
  const geld = s.money;
  const ev = sim.reedeWartet(s, ctx, b.id);
  const bg = ev[0]?.amount;
  assert.ok(bg >= 1 && s.money === geld + bg, 'Bojengeld sofort in der Kasse');
  assert.equal(sim.reedeWartet(s, ctx, b.id).length, 0, 'nur einmal');
  rein();
  const fest = sim.reedeFest(s, ctx, b.id);
  const fee = fest.find((e) => e.type === 'feeReady');
  assert.ok(fee, 'in der Box: Liegegeld fällig');
  assert.equal(fee.amount, sim.nightlyFee(s, ctx, b, 1) - bg, 'abzüglich Bojengeld');
  assert.equal(b.reede, undefined);
  assert.equal(b.missed?.reede, undefined, 'kein Reede-Grund mehr');
  assert.equal(b.wishesTotal, 1, 'Wunsch einmal gezählt');
});

test('Reede: wer nie in die Box kommt, bewertet wie ein Bojenlieger und schreibt es ins Gästebuch', () => {
  const { ctx, s } = reedeStand();
  sim.addHook(ctx, 'rating', sim.reedeBewertung);
  const b = testBoot(s, { wishes: ['strom'] });
  sim.assign(s, ctx, b.id, 'C1');
  const parts = sim.ratingParts(ctx, b);
  assert.equal(parts.wishesMet, 0, 'Strom am Platz fehlt');
  assert.equal(parts.missed.reede, 1);
  assert.ok(parts.comfort <= 0, 'kein Komfort der Box');
  const { gruende } = gruendeAusAbreise({ type: 'departed', parts });
  assert.ok(gruende.some((g) => g.key === 'reede') && GRUND.reede.lang.includes('Reede'));
});

test('Wartebojen: nie weniger als in der Stufe davor, und so viele Warteplätze, wie Bojen gezeichnet sind', () => {
  let vorher = 0;
  for (let stufe = 1; stufe <= 9; stufe++) {
    const n = warteplaetze(stufe, 'ostsee').bojen.length;
    assert.ok(n >= vorher, `Stufe ${stufe}: ${n} < ${vorher}`);
    const plaetze = ECONOMY.warten.plaetze[stufe] ?? ECONOMY.warten.plaetze[7];
    assert.ok(plaetze <= n, `Stufe ${stufe}: ${plaetze} Plätze, ${n} Bojen`);
    vorher = n;
  }
});

test('Wartezeit auf der Tafel in Spieluhr-Zeit', () => {
  assert.equal(zeit(5), '10 Min.');
  assert.equal(zeit(13), '40 Min.');
  assert.equal(zeit(65), '3 Std.');
  assert.equal(zeit(70), '3 Std.');
  assert.equal(zeit(80), '3,5 Std.');
});
