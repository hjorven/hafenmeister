// Spur der Bootsansicht ohne Browser, Schritt fuer Schritt gleich bei jedem Lauf (feste Zufallszahlen,
// feste Uhr, nachgebautes game). Zum Pruefen eines Umbaus ohne Verhaltensaenderung: alte und neue Fassung
// laufen lassen, die Ausgaben muessen Byte fuer Byte gleich sein (docs/bootsansicht.md).
//   MODE=1 node tools/bootsansicht/spur.mjs <absoluter Pfad zu render/boat-view.js> <aus.json>
//   MODE=2 ...   wie 1, dazu Gelaende mit Tiefe, Wartebojen, Ankerplaetze, Aussenring, Nacht, Regattatag
// boat-anim.js kommt aus demselben Ordner wie die angegebene boat-view.js.
import { register } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..') + '/';
const THREE_URL = new URL('web/vendor/three-0.187.0/build/three.module.js', 'file://' + ROOT).href;
register('data:text/javascript,' + encodeURIComponent(
  `export async function resolve(spec, ctx, next) {
     if (spec === 'three') return { url: ${JSON.stringify(THREE_URL)}, shortCircuit: true };
     return next(spec, ctx);
   }`));
let s = 4242;
Math.random = () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let uhr = 0;
performance.now = () => uhr;
const timer = []; let tid = 0;
globalThis.setTimeout = (f, ms = 0) => { timer.push({ bis: uhr + ms, f, n: ++tid }); return tid; };
const ctx2d = new Proxy({}, { get: (o, k) => k === 'measureText' ? (t) => ({ width: String(t).length * 7 }) : (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
globalThis.window = { innerWidth: 1000 };
globalThis.document = { createElement: () => ({ getContext: () => ctx2d, width: 0, height: 0 }) };

const [viewPfad, aus] = process.argv.slice(2);
const THREE = await import('three');
const anim = await import(new URL('boat-anim.js', 'file://' + viewPfad).href);
const view = await import(viewPfad);

const hs = new Map(), ticks = [], log = [];
const boote = [];
const SEEZUGANG = [
  { x: -900, z: -700, grad: 0, weg: [{ x: -900, z: -700 }, { x: -600, z: -500 }, { x: -200, z: -150 }] },
  { x: 900, z: -700, grad: 90, weg: [{ x: 900, z: -700 }, { x: 500, z: -500 }, { x: 150, z: -200 }] },
];
const game = {
  scene: new THREE.Scene(), time: 0,
  on(n, f) { (hs.get(n) ?? hs.set(n, []).get(n)).push(f); return () => {}; },
  emit(n, d) {
    log.push(`${game.time.toFixed(2)} ${n} ${JSON.stringify(d ?? null, (k, v) => (v && typeof v === 'object' && (v.mgr || v.isObject3D) ? '[obj]' : v))}`);
    for (const f of hs.get(n) ?? []) f(d);
  },
  onTick(f) { ticks.push(f); },
  state: { stage: 2 },
  gelaende: { seezugaenge: () => SEEZUGANG },
};
if (process.env.MODE === '2') {
  const tiefe = (x, z) => (z > 30 || (x > 150 && z > -100) ? -2 : z > 10 ? 1 : 6 + Math.sin(x / 40) * 2);
  game.landscape = { tiefeBei: tiefe, tiefeNiedrig: (x, z) => tiefe(x, z) - 0.5, stufe: 2, region: 'ostsee', pegel: 0.1,
    warteplaetze: { bojen: [{ x: -90, z: -70 }, { x: -75, z: -72 }, { x: -60, z: -70 }], ankerplaetze: [{ x: -40, z: -120, groesse: 'M', schwoikreisM: 9 }, { x: -10, z: -130, groesse: 'L' }], ankerbereiche: [{ x: 30, z: -150, radiusM: 30, groesse: 'M' }, { x: 80, z: -200, groesse: 'XL' }] },
    licht: { zustand: { nacht: 0.8 } }, bojenfeld: [{ x: -150, z: -110 }] };
  game.gelaende.aussenRect = () => ({ minX: -600, maxX: 600, minZ: -700, maxZ: 200 });
  game.events = { weather: () => ({ event: 'regatta' }) };
  game.logbuch = { merken: (x) => log.push('logbuch ' + JSON.stringify(x)) };
}
const simBoats = {};
game.sim = { get boote() { return boote; }, state: { day: 1, clock: 100, boats: simBoats, guests: 1 }, waitSpotCount: () => 4, istBezahlt: (id) => !!simBoats[id]?.bezahlt };
anim.init(game);
view.init(game);
const spur = [];
const laufe = (sek, dt = 0.05) => {
  for (let i = 0; i < Math.round(sek / dt); i++) {
    game.time += dt; uhr += dt * 1000;
    timer.sort((a, b) => a.bis - b.bis || a.n - b.n);
    while (timer.length && timer[0].bis <= uhr) timer.shift().f();
    for (const f of ticks) f(dt, game.time);
    if (i % 20 === 0) spur.push(game.time.toFixed(2) + ' ' + [...game.boatAnim.boats].map((b) => `${b.id}:${b.x.toFixed(3)},${b.z.toFixed(3)},${(b.heading ?? 0).toFixed(3)},${b.state},${b.moored ? 1 : 0},${b.model.visible ? 1 : 0},${b.berth?.id ?? ''}`).join(' ')
      + ' | szene ' + game.scene.children.map((c) => `${c.name}@${c.position.x.toFixed(3)},${c.position.y.toFixed(3)},${c.position.z.toFixed(3)}s${c.scale.x.toFixed(3)}v${c.visible ? 1 : 0}k${c.children.length}`).join(',')
      + ' | zeichen ' + [...game.boatAnim.boats].map((b) => b.model.children.filter((c) => c.name === 'bezahlt-band' || c.name === 'ankerlicht').map((c) => `${c.name}${c.visible ? 1 : 0}s${c.scale.x.toFixed(3)}`).join('/')).join(' '));
  }
};
const neu = (id, extra = {}) => { const info = { id, groesse: ['S', 'M', 'L'][id % 3], art: id % 2 ? 'sail' : 'motor', modell: 'x', palette: 0, name: 'B' + id, boje: id % 4, herkunft: (id * 0.37) % 1, ...extra }; boote.push(info); simBoats[id] = { name: 'Yacht' }; return info; };
game.emit('ready');
for (let id = 1; id <= 8; id++) { game.emit('boot-kommt', neu(id, id >= 6 ? { flotte: { id: 'f1' } } : {})); laufe(3); }
laufe(60);
const plaetze = ['A03', 'A05', 'A07', 'B01', 'A09', 'A11'];
for (let id = 1; id <= 6; id++) { boote.find((b) => b.id === id).platz = plaetze[id - 1]; game.emit('boot-zugewiesen', { id, platz: plaetze[id - 1] }); laufe(2); }
laufe(120);
for (let id = 1; id <= 4; id++) { game.emit('sim:feeReady', { boatId: id, amount: 20 + id, base: 18, bonus: id, nights: 1 }); }
laufe(5);
game.emit('sim:collected', { boatId: 1, amount: 21 });
game.emit('sim:collected', { boatId: 2, amount: 15, full: 22, round: true });
simBoats[3].bezahlt = true; game.emit('sim:change', {});
laufe(10);
game.emit('boot:boje', { id: 7, boje: 2 });
game.emit('sim:departed', { boatId: 4 });
laufe(20);
// Zwischenstand: alle Fahrten zu Ende
game.state.stage = 3; game.emit('stufe', 3);
laufe(60);
game.emit('boot-faehrt', { id: 1 }); game.emit('boot-faehrt', { id: 3 });
boote.splice(boote.findIndex((b) => b.id === 1), 1);
laufe(90);
// Dauerlieger
const d1 = neu(20, { platz: 'A13' }); game.emit('boot-zugewiesen', { id: 20, platz: 'A13' });
const d2 = neu(21, { platz: 'A15' }); game.emit('boot-zugewiesen', { id: 21, platz: 'A15' });
laufe(5);
if (process.env.MODE === '2') {
  for (const id of [22, 23, 24]) { neu(id, { platz: 'A1' + (id - 15) }); game.emit('boot-zugewiesen', { id, platz: 'A1' + (id - 15) }); simBoats[id].trip = { regatta: true }; }
  laufe(3);
  for (const id of [22, 23, 24]) game.emit('dauer:auslaufen', { id, tage: 0 });
}
game.emit('dauer:auslaufen', { id: 20, tage: 0 });
game.emit('dauer:auslaufen', { id: 21, tage: 2 });
laufe(150);
game.emit('dauer:einlaufen', { id: 20, platzId: 'A13' });
game.emit('dauer:einlaufen', { id: 21, platzId: 'A15', warten: true });
laufe(100);
game.emit('dauer:einlaufen', { id: 21, platzId: 'A15' });
laufe(120);
game.sim.state.clock += 300; laufe(60); game.emit('sim:evening');
game.sim.state.day = 2;
game.emit('sim:change', { reason: 'load' });
laufe(20);
for (let id = 30; id <= 33; id++) { game.emit('boot-kommt', neu(id)); laufe(1); }
game.emit('boot-zugewiesen', { id: 30, platz: 'A17', sofort: true });
laufe(80);
game.emit('winter:uebersprungen');
laufe(30);
const fw = game.fahrwasser;
const extra = {
  weg: fw.weg({ x: -50, z: -60 }, { x: -200, z: -300 }),
  befahrbar: fw.befahrbar(-80, -100, 3, 1),
  randPunkt: fw.randPunkt({ size: 'M', length: 8, beam: 3, draft: 1.5 }),
  seeWeg: fw.seeWeg({ x: -40, z: -80 }, { groesse: 'XL', laengeM: 40, breiteM: 9, tiefgangM: 3 }),
  freiRadius: fw.freiRadius(-60, -150, 3), rumpf: fw.rumpfAnLand([{ x: -60, z: -100 }, { x: -60, z: 60 }], 40, 9, 3),
  seeWeg2: fw.seeWeg({ x: -60, z: -150 }, { groesse: 'XXL', laengeM: 120, breiteM: 20, tiefgangM: 5 }),
  vorbei2: fw.vorbeiWeg({ size: 'XXL', length: 120, beam: 20, draft: 5 }),
  vorbei: fw.vorbeiWeg({ size: 'L', length: 14, beam: 4, draft: 2 }),
  bojen: game.boatView.bojen(), platz: game.boatView.platzBerth('A05'), frei: game.boatView.frei(-80, -100, 3, 1),
  hindernisse: JSON.stringify(game.boatView.hindernisse()).length, boote: game.boatView.boote.map((b) => `${b.id}:${b.zustand}`),
};
fs.writeFileSync(aus, JSON.stringify({ spur, log, extra }, null, 1));
console.log(aus, 'proben', spur.length, 'ereignisse', log.length, 'boote', game.boatAnim.boats.length);
