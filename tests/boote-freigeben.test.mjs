// Speicher weggefahrener Boote (W2-06, web/js/render/boote-freigeben.js): Netze eines Boots, das fort ist,
// werden freigegeben; was ein anderes Boot oder die Szene noch nutzt, bleibt; ein Boot, das wieder
// auftaucht, behält alles.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const THREE = await import('../web/vendor/three-0.187.0/build/three.module.js');
const { init } = await import('../web/js/render/boote-freigeben.js');

let uhr = 0;
performance.now = () => uhr;

function welt() {
  const ticks = [];
  const scene = new THREE.Scene();
  const boats = [];
  const game = { scene, boatAnim: { get boats() { return [...boats]; } }, onTick: (f) => ticks.push(f) };
  init(game);
  const takt = (ms) => { uhr += ms; for (const f of ticks) f(0.016, game); };
  return { game, scene, boats, takt };
}

// Ein Boot wie aus boats/*.js: Gruppe mit eigenen Netzen, optional einem geteilten Netz, Kielwasser daneben
function boot(scene, geteilt) {
  const model = new THREE.Group();
  const rumpf = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1));
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5));
  model.add(rumpf, mast);
  if (geteilt) model.add(new THREE.Mesh(geteilt));
  const wake = new THREE.Mesh(new THREE.PlaneGeometry(1, 1));
  scene.add(model, wake);
  return { model, wake, foam: [], eigen: [rumpf.geometry, mast.geometry, wake.geometry] };
}

function zaehleFreigaben(geos) {
  const frei = new Set();
  for (const g of geos) g.addEventListener('dispose', () => frei.add(g));
  return frei;
}

test('weggefahrenes Boot: eigene Netze frei, geteilte bleiben', () => {
  const { game, scene, boats, takt } = welt();
  const geteilt = new THREE.SphereGeometry(0.2);
  const a = boot(scene, geteilt), b = boot(scene, geteilt);
  boats.push(a, b);
  const frei = zaehleFreigaben([...a.eigen, ...b.eigen, geteilt]);
  takt(1100);
  // a fährt weg (wie BoatAnim.remove: aus boats und aus der Szene, ohne dispose)
  boats.splice(boats.indexOf(a), 1);
  scene.remove(a.model, a.wake);
  takt(1100);                          // erste Prüfung: merkt es sich nur
  assert.equal(frei.size, 0, 'nicht sofort freigeben');
  takt(1100);                          // zweite Prüfung: frei
  for (const g of a.eigen) assert.ok(frei.has(g), 'eigenes Netz von a freigegeben');
  assert.ok(!frei.has(geteilt), 'geteiltes Netz bleibt (b nutzt es)');
  for (const g of b.eigen) assert.ok(!frei.has(g), 'Netze von b bleiben');
  assert.equal(game.booteFreigeben.stand().freigegeben, 3);
});

test('Boot taucht wieder auf: nichts wird freigegeben', () => {
  const { scene, boats, takt } = welt();
  const a = boot(scene);
  boats.push(a);
  const frei = zaehleFreigaben(a.eigen);
  takt(1100);
  boats.length = 0;
  scene.remove(a.model);
  takt(1100);
  scene.add(a.model);                  // kurz umgehängt
  boats.push(a);
  takt(1100);
  takt(1100);
  assert.equal(frei.size, 0);
});

test('Netz, das noch in der Szene hängt, bleibt', () => {
  const { scene, boats, takt } = welt();
  const a = boot(scene);
  boats.push(a);
  const frei = zaehleFreigaben(a.eigen);
  takt(1100);
  boats.length = 0;
  scene.remove(a.model);               // Kielwasser bleibt (noch) in der Szene
  takt(1100);
  takt(1100);
  assert.ok(frei.has(a.eigen[0]) && frei.has(a.eigen[1]));
  assert.ok(!frei.has(a.wake.geometry), 'Kielwasser hängt noch in der Szene');
});
