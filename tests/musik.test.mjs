// Prüft die Musik (P101) ohne Browser: Themen gehen auf, passen zum Akkord, die Maschine wählt das Thema
// nach Lage, baut die Besetzung nach Stufe auf, macht Pausen und kürzt sie bei einem Wechsel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { THEMEN, BESETZUNG, teilLesen, akkordBei, notenNummer, akkord } from '../web/js/audio/themen.js';
import { waehleThema, besetzung, planeStueck, dichteAus, tageszeitAus, zufall, MusikMaschine, PAUSE, tageszeitReihum } from '../web/js/audio/musik.js';

const TAGESZEITEN = ['morgen', 'mittag', 'abend', 'nacht', 'sturm', 'fest'];

test('Schreibweise: Noten und Akkorde', () => {
  assert.equal(notenNummer('A4'), 69);
  assert.equal(notenNummer('F#5'), 78);
  assert.equal(notenNummer('Bb4'), 70);
  assert.equal(notenNummer('r'), null);
  assert.deepEqual(akkord('Em').toene, [0, 3, 7]);
  assert.equal(akkord('Em').grund, 64);
  assert.deepEqual(akkord('D7').toene, [0, 4, 7, 10]);
  assert.equal(akkord('Bb').grund, 70);
  assert.throws(() => teilLesen({ akkorde: 'G', melodie: 'G5:5' }, 6), /5 statt 6/);
});

test('jedes Meer hat alle sechs Themen, jeder Takt geht auf', () => {
  for (const meer of ['ostsee', 'nordsee']) {
    for (const tz of TAGESZEITEN) {
      const t = THEMEN[meer][tz];
      assert.ok(t, `${meer}/${tz} fehlt`);
      assert.ok(t.name && [6, 8].includes(t.takt) && t.e > 0.1 && t.e < 0.4, `${meer}/${tz} Kopf`);
      for (const teil of ['A', 'B']) assert.equal(teilLesen(t[teil], t.takt).length, 8, `${meer}/${tz}/${teil}: 8 Takte`);
    }
  }
  // Themen heißen je Meer verschieden (eigene Musikfarbe, V48)
  const namen = Object.values(THEMEN).flatMap((x) => Object.values(x).map((t) => t.name));
  assert.equal(new Set(namen).size, namen.length);
});

test('betonte Melodienoten gehören zum Akkord, Lage passt zu Flöte, Fiddel und Gitarre', () => {
  for (const [meer, ts] of Object.entries(THEMEN)) {
    for (const [id, t] of Object.entries(ts)) {
      const betont = t.takt === 6 ? (t.art === 'walzer' ? [0] : [0, 3]) : [0, 4];
      let gut = 0;
      let alle = 0;
      for (const teil of ['A', 'B']) {
        for (const tk of teilLesen(t[teil], t.takt)) {
          for (const n of tk.noten) {
            assert.ok(n.midi >= 55 && n.midi <= 91, `${meer}/${id}: ${n.midi} außerhalb G3..G6`);
            if (!betont.includes(n.ab)) continue;
            const a = akkordBei(tk, n.ab);
            alle++;
            if (a.toene.includes(((n.midi - a.grund) % 12 + 12) % 12)) gut++;
          }
        }
      }
      assert.ok(gut / alle >= 0.9, `${meer}/${id}: nur ${gut}/${alle} betonte Noten im Akkord`);
    }
  }
});

test('Thema nach Lage: Sturm vor Fest vor ruhigem Abend vor Tageszeit', () => {
  const l = { meer: 'ostsee', tageszeit: 'morgen', wetter: 'ruhig' };
  assert.equal(waehleThema(l).id, 'morgen');
  assert.equal(waehleThema({ ...l, tageszeit: 'mittag' }).id, 'mittag');
  assert.equal(waehleThema({ ...l, fest: true }).id, 'fest');
  assert.equal(waehleThema({ ...l, fest: true, wetter: 'sturm' }).id, 'sturm');
  assert.equal(waehleThema({ ...l, fest: true, tageszeit: 'nacht' }).id, 'nacht', 'nachts kein Fest');
  assert.deepEqual(waehleThema({ ...l, tageszeit: 'abend', ruhig: true }), { meer: 'ostsee', id: 'abend', ruhig: true });
  assert.equal(waehleThema({ ...l, ruhig: true }).ruhig, false, 'ruhig nur abends und nachts');
  assert.equal(waehleThema({ ...l, meer: 'nordsee' }).meer, 'nordsee');
  assert.equal(waehleThema({ ...l, meer: 'irgendwo' }).meer, 'ostsee');
});

test('Tageszeit aus Phase, Uhrzeit und Licht', () => {
  assert.equal(tageszeitAus({ phase: 'tag', uhrzeit: 7 }), 'morgen');
  assert.equal(tageszeitAus({ phase: 'tag', uhrzeit: 10.9 }), 'morgen');
  assert.equal(tageszeitAus({ phase: 'tag', uhrzeit: 14 }), 'mittag');
  assert.equal(tageszeitAus({ phase: 'tag' }), 'mittag', 'ohne Uhrzeit Mittag');
  assert.equal(tageszeitAus({ phase: 'abend', uhrzeit: 20 }), 'abend');
  assert.equal(tageszeitAus({ phase: 'abend', nacht: 0.8 }), 'nacht');
  assert.equal(tageszeitAus({ phase: 'tag', uhrzeit: 2, nacht: 1 }), 'nacht');
});

test('Besetzung wächst mit der Stufe (V49)', () => {
  for (const meer of ['ostsee', 'nordsee']) {
    const ids = (stufe, extra = {}) => besetzung({ meer, tageszeit: 'mittag', stufe, ...extra }, extra.thema ?? 'mittag').map((i) => i.id);
    assert.deepEqual(ids(0), ['gitarre'], 'Stufe 0 nur Gitarre');
    assert.deepEqual(ids(1), ['gitarre'], 'Stufe 1 nur Gitarre');
    let vor = 1;
    for (let s = 2; s <= 9; s++) {
      const n = ids(s).length;
      assert.ok(n >= vor, `Stufe ${s} hat nicht weniger Instrumente`);
      vor = n;
    }
    assert.ok(ids(6).length >= 7, 'Stufe 6 kleines Ensemble');
    assert.ok(ids(1, { thema: 'fest' }).length >= 7, 'beim Fest spielt die ganze Kapelle');
    const nacht = besetzung({ meer, tageszeit: 'nacht', stufe: 9 }, 'nacht');
    assert.ok(!nacht.some((i) => i.rolle === 'takt' || i.rolle === 'schluss'), 'nachts kein Schlagwerk und kein Horn');
    // Meerfarbe (V48)
    assert.ok(ids(9).includes(meer === 'ostsee' ? 'floete' : 'fiddel'));
    for (const i of BESETZUNG[meer]) assert.ok(i.ab >= 0 && i.ab <= 9);
  }
});

test('Dichte der Begleitung nach Booten (V50)', () => {
  assert.equal(dichteAus({ boote: 2, stufe: 3 }), 'licht');
  assert.equal(dichteAus({ boote: 10, stufe: 3 }), 'normal');
  assert.equal(dichteAus({ boote: 40, stufe: 3 }), 'dicht');
  assert.equal(dichteAus({ boote: 40, stufe: 3, tageszeit: 'nacht' }), 'normal');
  assert.equal(dichteAus({ boote: 40, stufe: 1 }), 'normal');
});

test('Stück: Vorspiel, Themen, Schluss; Varianten bleiben im Takt; mit Startwert wiederholbar', () => {
  for (const meer of ['ostsee', 'nordsee']) {
    for (const tageszeit of ['morgen', 'mittag', 'abend', 'nacht']) {
      for (const extra of [{}, { wetter: 'sturm' }, { fest: true }, { ruhig: true }]) {
        for (const stufe of [0, 1, 3, 6, 9]) {
          for (let seed = 1; seed <= 6; seed++) {
            const lage = { meer, tageszeit, stufe, boote: 10, ...extra };
            const p = planeStueck(lage, zufall(seed));
            const tag = `${meer}/${tageszeit}/${JSON.stringify(extra)}/S${stufe}/#${seed}`;
            assert.equal(p.takte[0].rolle, 'intro', tag);
            assert.equal(p.takte.at(-1).rolle, 'schluss', tag);
            assert.ok(p.dauer >= 15 && p.dauer <= 75, `${tag}: Dauer ${p.dauer.toFixed(1)} s`);
            for (const t of p.takte) {
              const summe = t.daten.noten.reduce((s, n) => Math.max(s, n.ab + n.laenge), 0);
              assert.ok(summe <= t.takt + 1e-9, `${tag}: Takt zu lang`);
              for (const n of t.daten.noten) assert.ok(n.laenge > 0 && Number.isInteger(n.ab), tag);
              if (t.melodie) assert.ok(t.melodie === 'gitarre' || t.instrumente.includes(t.melodie) || p.instrumente.includes(t.melodie), `${tag}: ${t.melodie} spielt nicht mit`);
              if (stufe <= 1 && !extra.fest) assert.ok(!t.melodie || t.melodie === 'gitarre', `${tag}: Stufe ${stufe} nur Gitarre`);
            }
          }
        }
      }
    }
  }
  const a = planeStueck({ meer: 'ostsee', tageszeit: 'morgen', stufe: 5, boote: 9 }, zufall(42));
  const b = planeStueck({ meer: 'ostsee', tageszeit: 'morgen', stufe: 5, boote: 9 }, zufall(42));
  assert.deepEqual(a.takte.map((t) => [t.teil, t.melodie, t.daten.noten.length]), b.takte.map((t) => [t.teil, t.melodie, t.daten.noten.length]));
});

test('Ruhiger Abend: langsamer und mit Septakkorden', () => {
  const lage = { meer: 'ostsee', tageszeit: 'abend', stufe: 4, boote: 9 };
  const normal = planeStueck(lage, zufall(3));
  const ruhig = planeStueck({ ...lage, ruhig: true }, zufall(3));
  assert.ok(ruhig.e > normal.e * 1.05);
  const vierklaenge = ruhig.takte.flatMap((t) => t.daten.akkorde).filter((a) => a.toene.length === 4).length;
  assert.ok(vierklaenge > 10, `nur ${vierklaenge} Septakkorde`);
});

// Minimaler Ersatz für den AudioContext: jeder Knoten nimmt alles an und tut nichts
function stummerKontext() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  const knoten = () => ({
    gain: param(), frequency: param(), detune: param(), Q: param(), playbackRate: param(),
    connect() {}, disconnect() {}, start() {}, stop() {}, set onended(f) { /* egal */ },
  });
  let erzeugt = 0;
  const ctx = {
    currentTime: 0, sampleRate: 8000,
    createGain: () => (erzeugt++, knoten()), createOscillator: () => (erzeugt++, knoten()),
    createBiquadFilter: () => (erzeugt++, knoten()), createBufferSource: () => (erzeugt++, knoten()),
    createBuffer: (c, len) => ({ duration: len / 8000, getChannelData: () => new Float32Array(len) }),
    get erzeugt() { return erzeugt; },
  };
  return ctx;
}

test('Maschine: erst Hafen, dann ein Stück, danach eine bis zweieinhalb Minuten Pause (V51)', () => {
  const ctx = stummerKontext();
  const m = new MusikMaschine(ctx, {}, { rng: zufall(7) });
  m.setLage({ meer: 'ostsee', tageszeit: 'morgen', stufe: 6, boote: 12 });
  assert.equal(m.tick(0), false, 'am Anfang kurz nur Hafen');
  let t = 0;
  while (!m.stueck && t < 20) { t += 0.05; ctx.currentTime = t; m.tick(t); }
  assert.ok(m.stueck, 'erstes Stück nach wenigen Sekunden');
  assert.ok(t <= PAUSE.erstes + 0.2);
  assert.equal(m.zustand.name, 'Morgenwind');
  assert.ok(m.zustand.instrumente.includes('Flöte'));
  while (m.stueck) { t += 0.05; ctx.currentTime = t; m.tick(t); }
  const pause = m.pauseBis - t;
  assert.ok(pause >= PAUSE.min * 0.8 && pause <= PAUSE.max + 3, `Pause ${pause.toFixed(1)} s`);
  assert.ok(ctx.erzeugt > 100, 'Klänge wurden erzeugt');
  assert.ok(m.aktuellerAkkord(), 'Akkord für die Serie (P46)');

  // Mittag nach Morgen kürzt die Pause nicht
  const vorher = m.pauseBis;
  m.setLage({ tageszeit: 'mittag' });
  assert.equal(m.pauseBis, vorher);
  // Nacht nach Abend ist auch kein Wechsel (das Abendstück soll zu Ende spielen)
  const m2 = new MusikMaschine(stummerKontext(), {}, { rng: zufall(2) });
  m2.setLage({ meer: 'ostsee', tageszeit: 'abend', stufe: 3 });
  m2.jetztSpielen();
  m2.tick(0);
  m2.setLage({ tageszeit: 'nacht' });
  assert.equal(m2.wechsel, false);
  // Abend beginnt: das Abend-Thema kommt bald
  t += 20; ctx.currentTime = t;
  m.setLage({ tageszeit: 'abend' });
  assert.ok(m.pauseBis - t <= 10.01, `nach Wechsel noch ${(m.pauseBis - t).toFixed(1)} s`);
  while (!m.stueck) { t += 0.05; ctx.currentTime = t; m.tick(t); }
  assert.equal(m.zustand.name, 'Abendlicht');
});

test('Maschine: Sturm mitten im Stück beendet es am Abschnitt, dann kommt das Sturm-Thema', () => {
  const ctx = stummerKontext();
  const m = new MusikMaschine(ctx, {}, { rng: zufall(9) });
  m.setLage({ meer: 'nordsee', tageszeit: 'mittag', stufe: 4, boote: 12 });
  m.jetztSpielen();
  let t = 0;
  m.tick(t);
  assert.equal(m.zustand.name, 'Krabbenkutter');
  const laenge = m.stueck.takte.length;
  for (let i = 0; i < 20; i++) { t += 0.05; ctx.currentTime = t; m.tick(t); }
  let gespielt = m.idx;
  const spiele = m._spieleTakt.bind(m);
  m._spieleTakt = (...a) => { gespielt++; return spiele(...a); };
  m.setLage({ wetter: 'sturm' });
  while (m.stueck) { t += 0.05; ctx.currentTime = t; m.tick(t); }
  m._spieleTakt = spiele;
  assert.ok(gespielt < laenge, 'Stück wurde gekürzt');
  assert.ok(m.pauseBis - t < 30, 'Sturm-Thema folgt bald');
  while (!m.stueck) { t += 0.05; ctx.currentTime = t; m.tick(t); }
  assert.equal(m.zustand.name, 'Windstau');
  assert.match(m.zustand.thema, /nordsee\/sturm/);
});

test('Maschine: ruhiger Abend schaltet ohne Pause in die warme Fassung', () => {
  const ctx = stummerKontext();
  const m = new MusikMaschine(ctx, {}, { rng: zufall(4) });
  m.setLage({ meer: 'ostsee', tageszeit: 'abend', stufe: 4, boote: 12 });
  m.jetztSpielen();
  let t = 0;
  m.tick(t);
  m.setLage({ ruhig: true });
  let wurdeRuhig = false;
  while (m.stueck) {
    t += 0.05; ctx.currentTime = t; m.tick(t);
    if (m.stueck?.thema?.ruhig) wurdeRuhig = true;
  }
  assert.ok(wurdeRuhig, 'warme Fassung im selben Stück');
});

test('Vorspulen (W2-30): Tageszeit wechselt kein Stück, Abend und Nacht kommen reihum dran', () => {
  // reine Wahl: unter den gesehenen Tageszeiten die am längsten nicht gespielte, sonst die jetzige
  assert.equal(tageszeitReihum('mittag', [], {}), 'mittag');
  assert.equal(tageszeitReihum('mittag', ['morgen', 'abend', 'nacht'], { mittag: 5, morgen: 3, abend: 1 }), 'nacht');
  assert.equal(tageszeitReihum('morgen', ['abend'], { morgen: 9, abend: 2 }), 'abend');
  assert.equal(tageszeitReihum('morgen', ['abend'], { morgen: 1, abend: 2 }), 'morgen');

  // Maschine bei 8x: ein Spieltag dauert rund 37 s, der Abend 4 s
  const ctx = stummerKontext();
  const m = new MusikMaschine(ctx, {}, { rng: zufall(11) });
  m.setTempo(8);
  m.setLage({ meer: 'ostsee', tageszeit: 'morgen', stufe: 6, boote: 20 });
  const tag = (t) => { const r = t % 37; return r < 12 ? 'morgen' : r < 31 ? 'mittag' : r < 33 ? 'abend' : 'nacht'; };
  const themen = new Set();
  let t = 0;
  let schnitte = 0;
  for (; t < 1500; t += 0.05) {
    ctx.currentTime = t;
    m.setLage({ tageszeit: tag(t) });
    if (m.wechsel) schnitte++;
    m.tick(t);
    if (m.stueck) themen.add(m.stueck.thema.id);
  }
  assert.equal(schnitte, 0, 'bei 8x beendet die Tageszeit kein Stück');
  for (const tz of ['morgen', 'mittag', 'abend', 'nacht']) assert.ok(themen.has(tz), `${tz} gespielt (${[...themen]})`);

  // Sturm beendet auch bei 8x das Stück
  m.jetztSpielen(); m.tick(t); m.setLage({ wetter: 'sturm' });
  assert.equal(m.wechsel, true);

  // bei 1x bleibt alles wie bisher: Abend beginnt, Stück endet am Abschnitt
  const m1 = new MusikMaschine(stummerKontext(), {}, { rng: zufall(3) });
  m1.setLage({ meer: 'ostsee', tageszeit: 'mittag', stufe: 3 });
  m1.jetztSpielen(); m1.tick(0);
  m1.setLage({ tageszeit: 'abend' });
  assert.equal(m1.wechsel, true);
});
