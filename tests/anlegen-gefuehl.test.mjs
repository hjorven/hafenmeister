// P96 "Anlegen, das sich gut anfühlt" (docs/anlegen.md): reine Regeln aus render/anlegen-gefuehl.js und
// render/kielwasser.js, dazu die Reihenfolge im Anlegen von render/boat-anim.js (Quelltext, ohne Three).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { passtKnapp, nahFuer, nahGrund, PASST_CM, NAH_RUHE_S, NAH_ABSTAND_S } from '../web/js/render/anlegen-gefuehl.js';
import { spurForm, LEBEN_S } from '../web/js/render/kielwasser.js';
import { WAHLEN } from '../web/js/ui/einstellungen.js';

test('Passt! nur für Boxen, in die das Boot auf wenige Zentimeter passt', () => {
  assert.equal(passtKnapp({ kind: 'box', width: 3.2 }, { beam: 3.0 }), 20);
  assert.equal(passtKnapp({ kind: 'finger', width: 2.5 }, { beam: 2.5 }), 0);
  assert.equal(passtKnapp({ kind: 'box', width: 3.0 + PASST_CM / 100 }, { beam: 3.0 }), PASST_CM);
  assert.equal(passtKnapp({ kind: 'box', width: 3.6 }, { beam: 3.0 }), null, 'zu viel Luft');
  assert.equal(passtKnapp({ kind: 'box', width: 2.9 }, { beam: 3.0 }), null, 'passt gar nicht');
  for (const kind of ['laengs', 'kai', 'buoy', 'paeckchen', undefined]) {
    assert.equal(passtKnapp({ kind, width: 3.1 }, { beam: 3.0 }), null, String(kind));
  }
  assert.equal(passtKnapp(null, { beam: 2 }), null);
  assert.equal(passtKnapp({ kind: 'box', width: NaN }, { beam: 2 }), null);
});

test('Nah beim Anlegen: Wahl und wann die Kamera fahren darf', () => {
  assert.equal(nahFuer('aus', 'XXL'), false);
  assert.equal(nahFuer('gross', 'XL'), true);
  assert.equal(nahFuer('gross', 'XXL'), true);
  assert.equal(nahFuer('gross', 'L'), false);
  assert.equal(nahFuer('alle', 'S'), true);
  const ruhig = {
    wahl: 'gross', ruhig: false, versteckt: false, pause: false, tempo: 1, gedrueckt: false, ruhe: NAH_RUHE_S + 1,
    bauen: false, karte: false, foto: false, einstieg: false, gewaehlt: false, schauen: false, fliegt: false, ankunft: false, seitLetzter: null,
  };
  assert.equal(nahGrund(ruhig), null);
  const faelle = {
    einstellung: { wahl: 'aus' }, 'weniger-bewegung': { ruhig: true }, versteckt: { versteckt: true }, pause: { pause: true },
    tempo: { tempo: 3 }, beruehrt: { gedrueckt: true }, beschaeftigt: { ruhe: NAH_RUHE_S - 0.5 },
    oberflaeche: { karte: true }, fliegt: { ankunft: true }, abstand: { seitLetzter: NAH_ABSTAND_S - 1 },
  };
  for (const [grund, aenderung] of Object.entries(faelle)) assert.equal(nahGrund({ ...ruhig, ...aenderung }), grund, grund);
  for (const k of ['bauen', 'foto', 'einstieg', 'gewaehlt', 'schauen']) assert.equal(nahGrund({ ...ruhig, [k]: true }), 'oberflaeche', k);
  const w = WAHLEN.find((x) => x.name === 'nahAnlegen');
  assert.ok(w, 'Einstellung fehlt');
  assert.deepEqual(w.stufen.map(([id]) => id), ['gross', 'alle', 'aus']);
});

test('Kielwasser: wird breiter und vergeht', () => {
  const B = 3;
  let alt = spurForm(0.02, B);
  assert.ok(alt.breite >= B * 0.55 && alt.deckkraft > 0);
  for (let u = 0.1; u <= 1.0001; u += 0.1) {
    const f = spurForm(u, B);
    assert.ok(f.breite >= alt.breite, 'breiter');
    if (u > 0.1) assert.ok(f.deckkraft <= alt.deckkraft + 1e-9, 'blasser');
    alt = f;
  }
  assert.ok(spurForm(1, B).deckkraft < 1e-9, 'am Ende weg');
  assert.ok(spurForm(2, B).deckkraft < 1e-9);
  assert.ok(LEBEN_S >= 10, 'lang genug, um von oben zu sehen, wer wohin fuhr');
});

test('Anlegen: Kontakt, Leinen, kurze Ruhe, dann fest (Reihenfolge in boat-anim.js)', () => {
  const src = readFileSync(new URL('../web/js/render/boat-anim.js', import.meta.url), 'utf8');
  const dock = src.slice(src.indexOf('  dock(berth, opts = {}) {'), src.indexOf('  /** Ablegen und einem Kurs folgen.'));
  assert.ok(dock.length > 100, 'dock() nicht gefunden');
  const i = (s) => { const k = dock.indexOf(s); assert.ok(k >= 0, s); return k; };
  assert.ok(i("'boat:kontakt'") < i('new LinesTask(true)'));
  assert.ok(i('new LinesTask(true)') < i('new RuheTask()'));
  assert.ok(i('new RuheTask()') < i("'boat:moored'"));
  // Ruhe nur mit Kamera, nicht im Zeitraffer und nicht bei 8x
  const ruhe = src.slice(src.indexOf('class RuheTask'), src.indexOf('class LinesTask'));
  assert.match(ruhe, /mgr\.view/);
  assert.match(ruhe, /testTempo/);
  assert.match(ruhe, /speed \?\? 1\) <= 3/);
});
