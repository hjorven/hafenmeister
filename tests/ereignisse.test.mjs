// Tests für den Ereignis-Planer. Aufruf: node --test tests/ereignisse.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createScheduler, seasonOf } from '../web/js/events/scheduler.js';
import { EVENTS, DEFAULT_MODS, imRevier } from '../web/js/data/events.js';
import { ECONOMY } from '../web/js/data/economy.js';

// Saison und Winter aus economy.js (P17: 16 + 2 Tage)
const S = ECONOMY.zeit.saisonTage, W = ECONOMY.zeit.winterTage, Y = S + W;
const EV = ECONOMY.ereignisse;

function run(seed, days, ctx, revier) {
  const s = createScheduler({ seed, revier });
  const log = [];
  for (let d = 1; d <= days; d++) {
    const c = typeof ctx === 'function' ? ctx(d) : ctx;
    for (const ch of s.advanceTo(d, c)) log.push(ch);
  }
  return { s, log };
}

test('Jahreslauf: Saison und Winter wie in economy.js', () => {
  const j = ECONOMY.zeit.jahreszeiten;
  assert.equal(seasonOf(1).part, 'fruehling');
  assert.equal(seasonOf(j.sommer[0]).part, 'sommer');
  assert.equal(seasonOf(S).part, 'herbst');
  assert.equal(seasonOf(S + 1).winter, true);
  assert.equal(seasonOf(Y).winterDay, W);
  assert.deepEqual([seasonOf(Y + 1).year, seasonOf(Y + 1).seasonDay], [2, 1]);
});

test('ohne Ereignis gelten die Standardwerte', () => {
  const s = createScheduler({ seed: 1 });
  s.advanceTo(1, { stage: 1 });
  assert.deepEqual(s.modifiers(), { ...DEFAULT_MODS, sizeFactor: { ...DEFAULT_MODS.sizeFactor }, kindFactor: {}, satisfaction: { ...DEFAULT_MODS.satisfaction } });
});

test('jedes Ereignis wird vorher angekündigt, nie zwei gleichzeitig, nie im Winter', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const { log } = run(seed, Y * 10, { stage: 6, buildings: { segelclub: 1, raeucherei: 1 } });
    const announced = new Map();
    let active = null;
    for (const c of log) {
      if (c.type === 'announce') {
        assert.ok(c.startDay > c.day, 'Ankündigung vor dem Start');
        // höchstens eine kleine und eine große Ankündigung (Hanse-Woche, zehn Tage vorher) offen
        assert.equal([...announced.values()].filter((a) => !!a.event.gross === !!c.event.gross).length, 0, 'nur eine Ankündigung je Art offen');
        announced.set(c.event.id, c);
      }
      if (c.type === 'start') {
        assert.equal(active, null, 'nie zwei Ereignisse gleichzeitig');
        const a = announced.get(c.event.id);
        assert.ok(a && a.startDay === c.day, 'Start wie angekündigt');
        announced.delete(c.event.id);
        for (let d = c.day; d <= c.endDay; d++) assert.equal(seasonOf(d).winter, false, 'nicht im Winter');
        active = c;
      }
      if (c.type === 'end') { assert.equal(active?.event.id, c.event.id); active = null; }
    }
  }
});

test('Stufen und Bauwerke schalten Ereignisse frei', () => {
  const { log } = run(7, 200, { stage: 2, buildings: {} });
  const ids = new Set(log.filter((c) => c.type === 'start').map((c) => c.event.id));
  assert.ok(!ids.has('sturm') && !ids.has('regatta') && !ids.has('hafenfest'));
  assert.ok(ids.has('nebel') || ids.has('sommertag'));

  const r3 = run(7, 200, { stage: 3, buildings: {} });
  const ids3 = new Set(r3.log.filter((c) => c.type === 'start').map((c) => c.event.id));
  assert.ok(ids3.has('sturm'));
  assert.ok(!ids3.has('regatta'), 'Regatta erst mit Segelclub');

  const r3b = run(7, 200, { stage: 3, buildings: { segelclub: 1 } });
  assert.ok(r3b.log.some((c) => c.type === 'start' && c.event.id === 'regatta'));
});

test('Häufigkeit: alle Ereignisse des Reviers kommen vor, keins dominiert, keins aus dem anderen Revier', () => {
  for (const revier of ['ostsee', 'nordsee']) {
    const count = {};
    for (let seed = 1; seed <= 20; seed++) {
      const { log } = run(seed, Y * 10, { stage: 6, buildings: { segelclub: 1, raeucherei: 1 } }, revier);
      for (const c of log) if (c.type === 'start') count[c.event.id] = (count[c.event.id] ?? 0) + 1;
    }
    // Das Hafenfest setzt der Spieler selbst an (P38, tests/hafenfest.test.mjs)
    for (const def of EVENTS.filter((d) => !d.selbst)) {
      if (imRevier(def, revier)) assert.ok((count[def.id] ?? 0) > 0, `${revier}: ${def.id} kommt vor`);
      else assert.equal(count[def.id] ?? 0, 0, `${revier}: ${def.id} kommt nicht vor`);
    }
    assert.equal(count.hafenfest ?? 0, 0, 'Hafenfest kommt nicht von selbst');
    const perSeason = Object.values(count).reduce((a, b) => a + b, 0) / 20 / 10;
    assert.ok(perSeason >= 4 && perSeason <= 10, `${revier}: Ereignisse pro Saison: ${perSeason}`);
  }
});

test('Nordsee (P89): Krabbenfest, Matjestage und Kutterkorso statt Mittsommer, Heringstage und Hanse-Woche', () => {
  const nord = EVENTS.filter((d) => d.revier === 'nordsee');
  assert.deepEqual(nord.map((d) => d.id).sort(), ['krabbenfest', 'kutterkorso', 'matjestage']);
  for (const d of nord) {
    const gegen = EVENTS.find((e) => e.id === d.statt);
    assert.equal(gegen.revier, 'ostsee', `${d.id} ersetzt ein Ostsee-Ereignis`);
    // gleiche Zahlen wie das Gegenstück: das Balancing bleibt gleich
    for (const k of ['stage', 'every', 'duration', 'weight', 'amTag', 'requires', 'announceDays', 'gross']) assert.deepEqual(d[k], gegen[k], `${d.id}.${k}`);
    assert.deepEqual(d.mods, gegen.mods, `${d.id}: Wirkung`);
    assert.deepEqual(d.season, gegen.season, `${d.id}: Saison`);
  }
  // Krabbenfest am festen Tag wie Mittsommer, Kutterkorso lange vorher angekündigt
  const { log } = run(4, Y * 2, { stage: 6, buildings: { raeucherei: 1 } }, 'nordsee');
  const start = (id) => log.filter((c) => c.type === 'start' && c.event.id === id).map((c) => seasonOf(c.day).seasonDay);
  assert.deepEqual(start('krabbenfest'), [7, 7]);
  assert.deepEqual(start('matjestage'), [3, 3]);
  const k = log.find((c) => c.type === 'announce' && c.event.id === 'kutterkorso');
  assert.ok(k && k.startDay - k.day >= 5, 'Kutterkorso lange vorher angekündigt');
});

test('Nordsee (P89): Sturm mit Windstau-Text, Revier wechseln streicht fremde Ankündigungen', () => {
  const s = createScheduler({ seed: 3, revier: 'nordsee' });
  let sturm = null;
  for (let d = 1; d < 400 && !sturm; d++) for (const c of s.advanceTo(d, { stage: 3 })) if (c.type === 'start' && c.event.id === 'sturm') sturm = c.event;
  assert.ok(sturm, 'Sturm kommt');
  assert.equal(sturm.title, 'Sturm mit Windstau');
  assert.equal(s.current.event.title, 'Sturm mit Windstau');
  assert.equal(EVENTS.find((e) => e.id === 'sturm').title, 'Sturm', 'Ostsee-Text bleibt');
  // Ostsee-Planer mit angekündigter Hanse-Woche wechselt an die Nordsee: die Hanse-Woche fällt weg
  const o = createScheduler({ seed: 5 });
  for (let d = 1; d < 400 && o.gross?.id !== 'hansewoche'; d++) o.advanceTo(d, { stage: 6 });
  assert.equal(o.gross?.id, 'hansewoche');
  assert.equal(o.setRevier('nordsee'), true);
  assert.equal(o.gross, null);
  assert.equal(o.revier, 'nordsee');
  const geladen = createScheduler({ seed: 5 });
  geladen.load(o.save());
  assert.equal(geladen.revier, 'nordsee', 'Revier wird gespeichert');
});

test('Ostsee: Verlauf ohne Revierangabe wie mit revier ostsee (alte Spielstände, Balancing)', () => {
  const a = run(7, Y * 3, { stage: 6, buildings: { segelclub: 1, raeucherei: 1 } }).log.map((c) => `${c.type}:${c.event.id}:${c.day}`);
  const b = run(7, Y * 3, { stage: 6, buildings: { segelclub: 1, raeucherei: 1 } }, 'ostsee').log.map((c) => `${c.type}:${c.event.id}:${c.day}`);
  assert.deepEqual(a, b);
});

test('Sturm: Seenotretter-Station mindert die Folgen', () => {
  const find = (buildings) => {
    const s = createScheduler({ seed: 3 });
    for (let d = 1; d < 400; d++) {
      s.advanceTo(d, { stage: 3, buildings });
      if (s.current?.id === 'sturm') return s.modifiers();
    }
    throw new Error('kein Sturm');
  };
  const ohne = find({});
  assert.equal(ohne.seaArrivals, false);
  assert.equal(ohne.extraNights, 1);
  assert.equal(ohne.satisfaction.outer, -1);
  assert.equal(find({ seenotretter: 1 }).satisfaction.outer, -0.5);
  assert.equal(find({ seenotretter: 2 }).satisfaction.outer, 0);
});

test('Winter liefert Wintermodifikatoren und Schnee', () => {
  const s = createScheduler({ seed: 1 });
  s.advanceTo(S + 1, { stage: 1 });
  assert.equal(s.modifiers().winter, true);
  assert.ok(s.modifiers().arrivalFactor < 0.5);
  assert.equal(s.weather(S + 1).snow, 1);
});

test('Speichern und Laden ergibt denselben Verlauf', () => {
  const ctx = { stage: 4, buildings: { segelclub: 1 } };
  const a = createScheduler({ seed: 99 });
  for (let d = 1; d <= 40; d++) a.advanceTo(d, ctx);
  const b = createScheduler({ seed: 5 });
  b.load(JSON.parse(JSON.stringify(a.save())));
  for (let d = 41; d <= 120; d++) {
    const ca = a.advanceTo(d, ctx).map((c) => `${c.type}:${c.event.id}`);
    const cb = b.advanceTo(d, ctx).map((c) => `${c.type}:${c.event.id}`);
    assert.deepEqual(cb, ca, `Tag ${d}`);
  }
});

test('Wetterbericht zeigt angekündigte Ereignisse', () => {
  const s = createScheduler({ seed: 11 });
  for (let d = 1; d < 200; d++) {
    const ch = s.advanceTo(d, { stage: 3 });
    const ann = ch.find((c) => c.type === 'announce');
    if (ann) {
      const fc = s.forecast(3);
      assert.equal(fc.find((e) => e.day === ann.startDay)?.event?.id, ann.event.id);
      return;
    }
  }
  assert.fail('keine Ankündigung');
});

// ---------------------------------------------------------------- P24 Teil 2: Nachspiel, feste Tage, große Ereignisse

test('Nachspiel: nach dem Sturm einen Tag mehr Boote, mit Bonus nur wenn vorbereitet', () => {
  const s = createScheduler({ seed: 3 });
  let tag = 0;
  for (let d = 1; d < 400 && !tag; d++) {
    const ch = s.advanceTo(d, { stage: 3, buildings: {} });
    if (ch.some((c) => c.type === 'nachspiel' && c.event.id === 'sturm')) tag = d;
  }
  assert.ok(tag > 0, 'Nachspiel kommt');
  assert.equal(s.current, null);
  assert.equal(s.nachspiel?.id, 'sturm');
  assert.equal(s.modifiers().arrivalFactor, 2);   // W2-31: wer draußen gewartet hat, läuft doppelt so oft ein
  assert.equal(s.modifiers().ratingBonus, 0);
  assert.equal(s.modifiers({ vorbereitet: (id) => id === 'sturm' }).ratingBonus, 0.15);
  s.advanceTo(tag + 1, { stage: 3 });
  assert.equal(s.nachspiel, null, 'nach einem Tag vorbei');
  // Am Tag danach kann schon das nächste Ereignis laufen (kurze Saison, P17)
  if (!s.current) assert.equal(s.modifiers().arrivalFactor, 1);
});

test('Mittsommer kommt jedes Jahr genau an seinem Saisontag, Heringstage mit Räucherei an ihrem', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { log } = run(seed, Y * 5, { stage: 6, buildings: { segelclub: 1, raeucherei: 1 } });
    const ms = log.filter((c) => c.type === 'start' && c.event.id === 'mittsommer');
    assert.equal(ms.length, 5, `Mittsommer jedes Jahr (Samen ${seed})`);
    for (const c of ms) assert.equal(seasonOf(c.day).seasonDay, EV.mittsommer.amTag);
    const hering = log.filter((c) => c.type === 'start' && c.event.id === 'heringstage');
    assert.ok(hering.length >= 4, `Heringstage fast jedes Jahr (Samen ${seed}: ${hering.length})`);
    for (const c of hering) assert.equal(seasonOf(c.day).seasonDay, EV.heringstage.amTag);
  }
  const ohne = run(1, Y * 3, { stage: 6, buildings: { segelclub: 1 } });
  assert.ok(!ohne.log.some((c) => c.event?.id === 'heringstage'), 'Heringstage nur mit Räucherei');
});

test('Hanse-Woche: ab Stufe 5, lange vorher angekündigt, die anderen halten Abstand', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { s, log } = run(seed, Y * 4, { stage: 5, buildings: { segelclub: 1 } });
    const ann = log.filter((c) => c.type === 'announce' && c.event.id === 'hansewoche');
    const starts = log.filter((c) => c.type === 'start' && c.event.id === 'hansewoche');
    assert.ok(starts.length >= 3, `Hanse-Woche fast jedes Jahr (Samen ${seed})`);
    for (const a of ann) assert.equal(a.startDay - a.day, EV.hansewoche.ankuendigen, 'Tage vorher wie in economy.js');
    // Kein anderes Ereignis in der Hanse-Woche oder direkt davor/danach
    for (const h of starts) {
      for (const c of log.filter((x) => x.type === 'start' && x.event.id !== 'hansewoche')) {
        const ende = c.endDay;
        const ruhe = EV.ablauf.ruhigeTage;
        assert.ok(ende + ruhe < h.day || c.day > h.endDay + ruhe, `${c.event.id} an Tag ${c.day} zu nah an der Hanse-Woche ${h.day}`);
      }
    }
    assert.ok(s.save().gross === null || typeof s.save().gross === 'object');
  }
  const r4 = run(1, Y * 3, { stage: 4, buildings: { segelclub: 1 } });
  assert.ok(!r4.log.some((c) => c.event?.id === 'hansewoche'), 'erst ab Stufe 5');
});

test('Planer speichert großes Ereignis und Nachspiel und lädt alte Stände ohne sie', () => {
  const s = createScheduler({ seed: 5 });
  let d = 1;
  for (; d < 200 && !s.gross; d++) s.advanceTo(d, { stage: 6, buildings: {} });
  assert.ok(s.gross, 'Hanse-Woche angekündigt');
  const t = createScheduler({ seed: 99 });
  t.load(s.save());
  assert.deepEqual(t.gross, s.gross);
  const alt = s.save();
  delete alt.gross; delete alt.nachspiel;
  const u = createScheduler({ seed: 1 });
  u.load(alt);
  assert.equal(u.gross, null);
  assert.equal(u.nachspiel, null);
  u.advanceTo(d + 3, { stage: 6 });
});
