// Tests für Kamera-Gesten und Kamerafahrten (Paket W2-14, docs/kamera.md):
// Doppeltipp-Zoom ohne Pumpen, Drehen ohne Überschießen, Eingriff beendet Fahrten, "Weniger Bewegung" springt,
// Kamera nicht in Häusern, "Nah beim Anlegen" zählt ab dem Kontakt.
// Ausführen im Repo-Ordner:  node --test tests/kamera-gesten.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { register } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'package.json'), 'utf8')).devDependencies.three;
const THREE_URL = pathToFileURL(path.join(ROOT, 'web', 'vendor', `three-${VERSION}`, 'build', 'three.module.js')).href;
register('data:text/javascript,' + encodeURIComponent(
  `export async function resolve(s, c, next) { return s === 'three' ? { url: ${JSON.stringify(THREE_URL)}, shortCircuit: true } : next(s, c); }`,
));
globalThis.location ??= { search: '' };

const THREE = await import('three');
const { CameraRig } = await import('../web/js/core/camera.js');
const { smoothZoom } = await import('../web/js/ui/input-touch.js');
const { nahZurueck, NAH_NACH_S, NAH_MAX_S, NAH_ANFAHRT_MAX_S } = await import('../web/js/render/anlegen-gefuehl.js');

// Uhr zum Stellen: performance.now() der Kamera
let uhr = 1000;
const echtesNow = performance.now.bind(performance);
performance.now = () => uhr;
test.after(() => { performance.now = echtesNow; });

function rig({ breite = 200 } = {}) {
  const r = new CameraRig({ bounds: { minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 }, minWidth: 15, maxWidth: 900 });
  r.resize(1440, 900);
  r.target.set(0, 0, 0);
  r.viewWidth = breite;
  r._apply();
  return r;
}

// Zwei Finger drehen um gesamt rad in schritte Bildern zu je ms, wie core/input.js: je Bild zwei Ereignisse
// (beide Finger melden sich nacheinander, der zweite fast ohne Abstand)
function drehe(r, gesamt, schritte, ms) {
  for (let i = 0; i < schritte; i++) {
    uhr += ms;
    r.rotateFree(gesamt / schritte / 2);
    uhr += 0.3;
    r.rotateFree(gesamt / schritte / 2);
  }
  r.release();
  const beimLoslassen = r.yaw;
  for (let i = 0; i < 600; i++) { uhr += 16; r.update(0.016); }
  return { beimLoslassen, ende: r.yaw };
}

test('Drehen: gezielte 90 Grad bleiben 90 Grad (auch zügig in 0,3 s)', () => {
  for (const [schritte, ms] of [[18, 16], [10, 30], [40, 16]]) {
    const r = rig();
    const { beimLoslassen, ende } = drehe(r, Math.PI / 2, schritte, ms);
    assert.ok(Math.abs(beimLoslassen * 180 / Math.PI - 90) < 0.01, `beim Loslassen ${beimLoslassen * 180 / Math.PI}`);
    assert.ok(Math.abs(ende * 180 / Math.PI - 90) <= 2, `${schritte} Schritte je ${ms} ms: nach Auslauf ${(ende * 180 / Math.PI).toFixed(1)} Grad`);
  }
});

test('Drehen: ein schneller Schubser läuft kurz nach, höchstens rund 8 Grad', () => {
  const r = rig();
  const { ende } = drehe(r, Math.PI / 2, 6, 16);   // 90 Grad in 0,1 s = 15 rad/s
  const nach = ende * 180 / Math.PI - 90;
  assert.ok(nach > 1 && nach <= 8, `Nachlauf ${nach.toFixed(1)} Grad`);
});

test('Neigen behält seinen Schwung', () => {
  const r = rig({ breite: 100 });
  r.pitch = 50 * Math.PI / 180;
  for (let i = 0; i < 8; i++) { uhr += 16; r.tiltFree(-0.02); }
  const p0 = r.pitch;
  r.release();
  for (let i = 0; i < 100; i++) { uhr += 16; r.update(0.016); }
  assert.ok(r.pitch < p0 - 0.01, 'Neigung läuft weiter');
});

test('Eingriff: Schieben, Drehen, Neigen und Zoomen zum Finger zählen, Fahrten und Zoom zur Mitte nicht', () => {
  const r = rig();
  const t0 = uhr;
  uhr += 10;
  r.flyTo(50, 50, 150);
  r.zoomAt(1.1);
  r.blick({ x: 3, z: 4, w: 180, yaw: 0.2 });
  r.fahreZu({ x: 0, z: 0, w: 200, yaw: 0 });
  assert.equal(r.eingriffSeit(t0), false, 'Fahrten des Spiels sind kein Eingriff');
  for (const tu of [(c) => c.panBy(20, 0), (c) => c.rotateFree(0.1), (c) => c.tiltFree(0.05), (c) => c.zoomAt(1.2, 100, 100), (c) => c.rotateBy(Math.PI / 4), (c) => c.tiltBy(0.1)]) {
    const c = rig();
    const t = uhr;
    uhr += 5;
    c.flyTo(80, 80);
    tu(c);
    assert.equal(c.eingriffSeit(t), true, String(tu));
    assert.equal(c._fly, null, 'laufende Fahrt endet');
  }
});

test('Weniger Bewegung: flyTo, fahreZu und Ausrichten springen sofort ans Ziel', () => {
  const r = rig();
  r.ruhig = () => true;
  r.flyTo(40, -30, 120);
  assert.equal(r._fly, null);
  assert.ok(Math.abs(r.target.x - 40) < 1e-6 && Math.abs(r.target.z + 30) < 1e-6 && Math.abs(r.viewWidth - 120) < 1e-6);
  r.fahreZu({ yaw: 1, pitch: 0.9 });
  assert.ok(Math.abs(r.yaw - 1) < 1e-6 && r._yawTarget === null);
  r.ausrichten();
  assert.ok(Math.abs(r.yaw) < 1e-6 && r._pitchTarget === null);
  // ohne ruhig: weich
  const w = rig();
  w.ruhig = () => false;
  w.flyTo(40, -30, 120);
  assert.ok(w._fly && w.target.x === 0);
});

test('fahreZu dreht den kürzeren Weg', () => {
  const r = rig();
  r.yaw = 0.1;
  r.fahreZu({ yaw: 2 * Math.PI - 0.1 });
  assert.ok(Math.abs(r._yawTarget - -0.1) < 1e-9, `Ziel ${r._yawTarget}`);
});

test('Kamera fährt nicht in ein Haus', () => {
  const szene = new THREE.Scene();
  const gebaeude = new THREE.Group();
  gebaeude.name = 'gebaeude';
  const haus = new THREE.Mesh(new THREE.BoxGeometry(10, 12, 8), new THREE.MeshBasicMaterial());
  haus.position.set(0, 6, 24);   // südlich des Blickpunkts, dort steht die Kamera bei Drehung 0
  gebaeude.add(haus);
  szene.add(gebaeude);
  szene.updateMatrixWorld(true);
  const r = rig({ breite: 30 });
  r.szene = szene;
  r.boden = () => 0;
  const box = new THREE.Box3().setFromObject(haus).expandByScalar(0.3);
  let drin = 0;
  for (const pitch of [9, 12, 16, 20, 25, 30]) {
    for (const breite of [15, 20, 30, 45]) {
      for (const yaw of [-0.3, 0, 0.3]) {
        r.viewWidth = breite; r.yaw = yaw; r.pitch = pitch * Math.PI / 180;
        r._apply();
        if (box.containsPoint(r.camera.position)) drin++;
      }
    }
  }
  assert.equal(drin, 0, 'Kamera in keiner Stellung im Haus');
  // weit weg und ohne Haus bleibt die Neigung frei
  const frei = rig({ breite: 30 });
  frei.szene = new THREE.Scene();
  frei.boden = () => 0;
  frei.pitch = 12 * Math.PI / 180;
  frei._apply();
  assert.ok(Math.abs(frei.pitchGrad - 12) < 0.01, `ohne Bauten bleibt die Neigung ${frei.pitchGrad}`);
});

test('Doppeltipp-Zoom: genau Faktor 2, auch wenn der erste Bild-Zeitstempel vor dem Start liegt', () => {
  for (const tempo of [16, 50, 120]) {
    const r = rig({ breite: 400 });
    let t = 5000;
    const schritte = [];
    const naechstes = (fn) => schritte.push(fn);
    // erster Schritt kommt "zu früh" (rAF-Zeit am Bildanfang): die Uhr steht dann noch vor t0
    let erster = true;
    smoothZoom(r, 2, 720, 450, 220, () => (erster ? (erster = false, t) : t), naechstes);
    t -= 4;
    const breiten = [];
    for (let i = 0; i < 100 && schritte.length; i++) {
      const fn = schritte.shift();
      fn();
      breiten.push(r.viewWidth);
      t += tempo;
    }
    assert.ok(Math.abs(r.viewWidth - 200) < 0.01, `Tempo ${tempo}: Ende ${r.viewWidth}`);
    assert.ok(Math.max(...breiten) <= 400 + 1e-6, `Tempo ${tempo}: nie herausgezoomt (${breiten.map((b) => b.toFixed(0)).join(' ')})`);
    for (let i = 1; i < breiten.length; i++) assert.ok(breiten[i] <= breiten[i - 1] + 1e-6, 'nur hinein, kein Pumpen');
  }
});

test('Nah beim Anlegen: Höchstdauer zählt ab dem Kontakt', () => {
  // langsames L-Boot: 20 s Anfahrt, Kontakt, 3,5 s Leinen bis fest
  assert.equal(nahZurueck({ s: 20 }), false, 'vor dem Kontakt nicht nach 14 s zurück');
  assert.equal(nahZurueck({ s: 24, kontaktS: 3.5 }), false, 'nach dem Kontakt bleibt die Kamera');
  assert.equal(nahZurueck({ s: 24.5, kontaktS: 4, festS: 0.5 }), false, 'gerade fest: noch zusehen');
  assert.equal(nahZurueck({ s: 26, kontaktS: 5.5, festS: NAH_NACH_S + 0.1 }), true, 'nach dem Festmachen zurück');
  assert.equal(nahZurueck({ s: 30, kontaktS: NAH_MAX_S + 0.1 }), true, 'Leinen hängen: spätestens dann zurück');
  assert.equal(nahZurueck({ s: NAH_ANFAHRT_MAX_S + 0.1 }), true, 'Boot kommt nie an');
});
