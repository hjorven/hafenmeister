// Prüft das Ton-Modul ohne Browser: alle Klänge haben einen Erzeuger, und ohne
// Web Audio (z.B. Node oder sehr alte Browser) passiert nichts Schlimmes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { audio, SOUNDS, init } from '../web/js/audio/audio.js';

test('jeder Klang hat einen Erzeuger', () => {
  for (const name of Object.keys(SOUNDS)) {
    assert.equal(typeof audio._sfx[name], 'function', `Erzeuger fehlt: ${name}`);
    assert.ok(SOUNDS[name].label, `Beschriftung fehlt: ${name}`);
  }
  for (const name of Object.keys(audio._sfx)) assert.ok(SOUNDS[name], `nicht in SOUNDS: ${name}`);
});

test('ohne Web Audio bleibt alles still und wirft nicht', () => {
  assert.equal(audio.supported, false);
  assert.equal(audio.ready, false);
  assert.equal(audio.play('muenze'), false);
  assert.equal(audio.sfx('muenze', { combo: 3 }), false);
  assert.equal(audio.horn('XL'), false);
  audio.setPhase('abend');
  audio.setWeather('sturm');
  audio.setHarbor({ stufe: 3, boote: 10 });
  assert.equal(audio.state.phase, 'abend');
  assert.equal(audio.state.wetter, 'sturm');
  assert.equal(audio.state.stufe, 3);
  assert.equal(typeof init, 'function');
});

test('Lautstärke wird begrenzt', () => {
  audio.setVolume('musik', 2);
  assert.equal(audio.getVolume('musik'), 1);
  audio.setVolume('effekte', -1);
  assert.equal(audio.getVolume('effekte'), 0);
  audio.setVolume('gibtsnicht', 0.5);
  assert.equal(audio.getVolume('gibtsnicht'), undefined);
});

test('Münzen werden bei schnellem Strich nicht verworfen, sondern versetzt', () => {
  // Minimaler Ersatz für den AudioContext, nur so viel, wie play() vor dem Erzeugen braucht
  const scheduled = [];
  const fake = Object.create(Object.getPrototypeOf(audio));
  Object.assign(fake, {
    settings: { master: 1, musik: 1, atmo: 1, effekte: 1, stumm: false },
    _lastPlayed: new Map(),
    _voiceEnds: [],
    ctx: { state: 'running', currentTime: 10, createGain: () => ({ gain: {}, connect() {}, disconnect() {} }) },
    bus: { effekte: { dry: {}, wet: {} } },
    _panner: () => null,
    _cleanup: () => {},
    _sfx: { ...audio._sfx, muenze: (t) => { scheduled.push(t); return 0.4; }, klick: (t) => { scheduled.push(t); return 0.1; } },
  });
  for (let i = 1; i <= 10; i++) assert.equal(fake.play('muenze', { combo: i }), true, `Münze ${i}`);
  assert.equal(scheduled.length, 10);
  for (let i = 1; i < scheduled.length; i++) assert.ok(scheduled[i] - scheduled[i - 1] >= 0.0299, 'Abstand');
  // Normale Klänge ohne queue bleiben gesperrt
  scheduled.length = 0;
  assert.equal(fake.play('klick'), true);
  assert.equal(fake.play('klick'), false);
});

test('Nacht aus dem Licht und belebter Hafen aus den liegenden Booten', () => {
  audio.setNacht(0.95);
  assert.equal(audio.state.nacht, 0.95);
  audio.setNacht(7);
  assert.equal(audio.state.nacht, 1);
  audio.setNacht(Number.NaN);
  assert.equal(audio.state.nacht, 1, 'ungültige Werte ändern nichts');
  audio.setNacht(0);

  // init(game) zählt liegende Boote
  const handler = {};
  const game = { on: (n, f) => { (handler[n] ??= []).push(f); }, state: { stufe: 2, boats: { 1: { status: 'moored' }, 2: { status: 'waiting' }, 3: { status: 'moored' } } } };
  globalThis.document = { getElementById: () => null, body: null, addEventListener() {} };
  try {
    init(game, { button: false });
  } finally {
    delete globalThis.document;
  }
  for (const f of handler['sim:change']) f({});
  assert.equal(audio.state.boote, 2);
  assert.ok(handler.licht?.length, 'hört auf licht');
  for (const f of handler.licht) f({ nacht: 0.8 });
  assert.equal(audio.state.nacht, 0.8);
});

test('W2-30: Knoten eines Klangs werden getrennt, sobald die letzte Quelle endet', async () => {
  const { abbauen } = await import('../web/js/audio/musik.js');
  const getrennt = [];
  const knoten = (name, quelle = false) => {
    const n = { name, disconnect() { getrennt.push(name); } };
    if (quelle) n.stop = () => {};
    return n;
  };
  const a = knoten('a', true), b = knoten('b', true);
  abbauen([knoten('huelle'), a, knoten('filter'), b]);
  assert.equal(getrennt.length, 0, 'solange etwas klingt, bleibt alles verbunden');
  a.onended();
  assert.equal(getrennt.length, 0);
  b.onended();
  assert.deepEqual(getrennt.sort(), ['a', 'b', 'filter', 'huelle']);
  getrennt.length = 0;
  abbauen([knoten('ohne Quelle')]);
  assert.deepEqual(getrennt, ['ohne Quelle']);
});

test('W2-30: Klänge in der Tonart der Musik, ohne Musik wie bisher', () => {
  const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const fake = Object.create(Object.getPrototypeOf(audio));
  fake._klangTonart = null;
  assert.equal(fake._ton(76), mtof(76), 'ohne Musik bleibt E5 E5');
  assert.equal(fake._akkordTon(100), 100);
  // a-Moll: C-Dur-Töne rücken um -3, die Terz wird klein
  fake._klangTonart = { grund: 9, toene: [0, 3, 7], v: -3, moll: true };
  assert.equal(fake._ton(72), mtof(69), 'C wird A');
  assert.equal(fake._ton(76), mtof(72), 'E wird C (kleine Terz von A)');
  assert.equal(fake._ton(79), mtof(76), 'G wird E');
  // D-Dur: Akkordtöne D, F#, A
  fake._klangTonart = { grund: 2, toene: [0, 4, 7], v: 2, moll: false };
  for (const m of [95, 99, 100, 103]) {
    const t = fake._akkordTon(m);
    assert.ok([2, 6, 9].includes(t % 12), `${m} -> ${t} ist Akkordton`);
    assert.ok(Math.abs(t - m) <= 2);
  }
  // Münze: beide Töne aus dem Akkord, Münzstrich auf der Pentatonik
  const toene = [];
  fake._tone = (out, o) => { toene.push(o.f); return 0.1; };
  fake._sfx.muenze.call(fake, 0, null, { combo: 1 });
  fake._sfx.muenze.call(fake, 0, null, { combo: 4 });
  const ton = (f) => Math.round(69 + 12 * Math.log2(f / 440));
  for (const f of toene) assert.ok([2, 4, 6, 9, 11].includes(((ton(f) % 12) + 12) % 12), `${ton(f)} in D-Pentatonik`);
});

test('W2-30: Pause auf dem Sperrbildschirm hält nur an und speichert nicht stumm', () => {
  const fake = Object.create(Object.getPrototypeOf(audio));
  let zustand = 'running';
  Object.assign(fake, {
    settings: { master: 1, musik: 1, atmo: 1, effekte: 1, stumm: false },
    state: { ...audio.state },
    _listeners: new Set(),
    ctx: { get state() { return zustand; }, suspend: async () => { zustand = 'suspended'; }, resume: async () => { zustand = 'running'; }, createBuffer: () => ({}), createBufferSource: () => ({ connect() {}, start() {} }), destination: {}, sampleRate: 8000 },
    supported: true,
    _startEngines() {},
    _applyVolumes() {},
  });
  fake._schauen = true;
  fake._schauPause();
  assert.equal(fake.angehalten, true);
  assert.equal(fake.settings.stumm, false, 'nicht stumm gespeichert');
  assert.equal(zustand, 'suspended');
  fake.setSchauen(false);
  assert.equal(fake.angehalten, false, 'Ende von Hafen schauen hebt das Anhalten auf');
});
