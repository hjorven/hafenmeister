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
