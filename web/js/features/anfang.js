// Stufe 0 "Ein Poller am Strand" (Paket P98, docs/stufe0.md): Bild und Bedienung.
// Regeln (ohne Browser): features/anfang-regeln.js, eingehängt in bridge.js vor dem ersten Tick.
//
// Am Strand neben der Wurzel von Steg A stehen ein Poller, ein Bollerwagen mit Blechdose und Schild und ein
// Ruderboot. Alles, was der Spieler tut, passiert direkt im Hafen über kleine Pixel-Schilder:
//   - Gast am Bollerwagen ("Rudern? 4 €"): antippen, das Ruderboot dreht eine Runde auf dem See.
//   - Münze über dem zurückgekommenen Ruderboot oder dem Kanu am Poller: antippen, Geld in die Dose.
//   - Schild am Ende des Stegs ("Planke 2 €", dann "Box 12 €"): jede Planke verlängert den Steg sichtbar.
//   - Schild am Bollerwagen: kleine Käufe (Rettungsring, zweites Ruderboot, zweiter Poller, Laterne).
// Das Baumenü gibt es erst ab Stufe 1 (body.hm-stufe0 blendet den Knopf aus), das Zielbrett zeigt das Ziel
// der Stufe 0 (ui/oberflaeche.js fragt game.anfang.zielDaten()), der Einstieg wartet bis zur ersten Box.
//
// Schnittstelle game.anfang:
//   aktiv()            läuft Stufe 0?
//   stegBis()          { steg: 'A', bis } für render/stege.js (Planeinheiten entlang der Steglinie), sonst null
//   zielDaten()        Hafenziel fürs Zielbrett (Form wie ui/oberflaeche.js) oder null
//   einstiegWartet()   true, solange noch keine Box steht (features/einstieg.js)
//   kaufen(), verleihen(), muenze(nr), ding(id)   wie ein Antippen (auch für Tests)
//   lage()             Weltpunkte: { poller, wagen, ruderboote, stegEnde } (Tests, Vorschaubilder)
//   grussOffen(), grussZu()  Begrüßung "Ein Poller am Strand" (hält die Zeit an, bis sie zu ist)
// Zum Ausprobieren: neues Spiel an der Ostsee, oder ?stufe0=aus für den alten Start mit fertigem Steg.
import * as R from './anfang-regeln.js';
import { regelnBereit } from './regeln-bereit.js';
import { HAFEN } from '../data/harbor.js';
import { buildBoat, animateBoat } from '../render/boats/s.js';
import { pixelBild } from '../ui/pixel-symbole.js';

const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;
const euro = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;
const ZWISCHEN_MS = 200;

export const DINGE_TEXT = {
  rettungsring: { name: 'Rettungsring', was: 'Familien leihen öfter' },
  ruderboot2: { name: 'Zweites Ruderboot', was: 'zwei Runden zugleich' },
  poller2: { name: 'Zweiter Poller', was: 'zwei Kanus zugleich' },
  laterne: { name: 'Laterne', was: 'Verleih auch am Abend' },
};

const CSS = `
body.hm-af-laden-auf .hm-tipp { visibility: hidden; }
#hm-anfang-ebene { position: absolute; inset: 0; pointer-events: none; z-index: 7; overflow: hidden; }
body.foto #hm-anfang-ebene, body.building #hm-anfang-ebene, body.hm-ueberblick #hm-anfang-ebene { display: none !important; }
body.hm-stufe0 #btn-build, body.hm-stufe0 #bau-tipp { display: none !important; }
.hm-af { position: absolute; left: 0; top: 0; pointer-events: auto; cursor: pointer; touch-action: manipulation;
  -webkit-tap-highlight-color: transparent; display: flex; align-items: center; gap: 4px; min-height: 36px; min-width: 44px;
  padding: 2px 8px 3px 5px; border: 0; border-radius: 0; white-space: nowrap; transform: translate(-50%, -100%);
  font: 15px/18px var(--hm-pixel, 'Pixelify Sans', monospace); color: #24364a; background: #f4efe2;
  box-shadow: 0 0 0 2px #24364a, 2px 3px 0 2px rgba(20,32,48,.3); }
.hm-af[hidden] { display: none; }
.hm-af::after { content: ''; position: absolute; left: calc(50% + var(--hm-af-pfeil, 0px)); bottom: -8px; margin-left: -5px; border: 5px solid transparent; border-top-color: #24364a; border-bottom: 0; }
.hm-af small { font-size: 12px; color: #5a6a7c; }
.hm-af.knapp { color: #8a95a3; }
.hm-af.knapp .hm-pixelbild { opacity: .55; }
.hm-af.muenze { background: #fde49a; animation: hm-af-wippen 1s steps(4, jump-none) infinite; touch-action: none; }
.hm-af-fahne { position: absolute; left: 0; top: 0; pointer-events: none; white-space: nowrap; padding: 1px 6px 2px;
  font: 12px/15px var(--hm-pixel, 'Pixelify Sans', monospace); color: #fffaf0; background: rgba(36, 54, 74, .9); }
.hm-af-fahne[hidden] { display: none; }
.hm-af-fahne.frei::after { content: ''; position: absolute; left: 50%; bottom: -6px; margin-left: -4px; border: 4px solid transparent; border-top-color: rgba(36, 54, 74, .9); border-bottom: 0; }
.hm-af-zeiger { position: absolute; left: 0; top: 0; pointer-events: auto; cursor: pointer; display: flex; align-items: center; gap: 4px;
  min-height: 36px; min-width: 44px; padding: 2px 8px 3px 6px; border: 0; border-radius: 0; white-space: nowrap; touch-action: manipulation;
  font: 13px/16px var(--hm-pixel, 'Pixelify Sans', monospace); color: #24364a; background: #fffaf0;
  box-shadow: 0 0 0 2px #24364a, 0 0 0 4px #f2c14e, 2px 3px 0 4px rgba(20,32,48,.3); transform: translate(-50%, -50%); }
.hm-af-zeiger[hidden] { display: none; }
.hm-af-zeiger .spitze { display: block; flex: none; width: 12px; height: 12px; background: #24364a;
  clip-path: polygon(0 8%, 100% 50%, 0 92%, 22% 50%); transform: rotate(var(--hm-af-winkel, 0deg)); }
.hm-af-zeiger:focus-visible { outline: 3px dashed #f2c14e; outline-offset: 2px; }
.hm-af.gast { background: #fffaf0; animation: hm-af-wippen 1.2s steps(4, jump-none) infinite; }
.hm-af.steg { background: #fffaf0; box-shadow: 0 0 0 2px #24364a, 0 0 0 4px #f2c14e, 2px 3px 0 4px rgba(20,32,48,.3); }
.hm-af.steg.knapp { box-shadow: 0 0 0 2px #24364a, 2px 3px 0 2px rgba(20,32,48,.3); }
.hm-af.wagen { min-height: 32px; padding: 1px 6px 2px 4px; font-size: 13px; }
.hm-af.nein { animation: hm-af-nein .3s steps(6, jump-none); }
.hm-af:focus-visible { outline: 3px dashed #f2c14e; outline-offset: 2px; }
@keyframes hm-af-wippen { 0%, 100% { margin-top: 0; } 50% { margin-top: -3px; } }
@keyframes hm-af-nein { 0%, 100% { margin-left: 0; } 25% { margin-left: -5px; } 75% { margin-left: 5px; } }
.hm-af-laden { position: absolute; pointer-events: auto; z-index: 8; min-width: 220px; box-sizing: border-box; overflow-y: auto; overscroll-behavior: contain; padding: 8px 10px 10px; background: #fffaf0;
  color: #24364a; font: 14px/18px var(--hm-pixel, 'Pixelify Sans', monospace); box-shadow: 0 0 0 2px #24364a, 3px 4px 0 2px rgba(20,32,48,.3); }
.hm-af-laden[hidden] { display: none; }
.hm-af-laden h3 { margin: 0 0 6px; font-size: 15px; font-weight: 600; }
.hm-af-laden button { display: flex; width: 100%; justify-content: space-between; gap: 10px; align-items: center; min-height: 40px;
  margin-top: 6px; padding: 2px 8px; border: 0; border-radius: 0; cursor: pointer; text-align: left; font: inherit; color: #24364a;
  background: #f4efe2; box-shadow: inset 0 -3px 0 rgba(0,0,0,.12); }
.hm-af-laden button span small { display: block; font-size: 12px; color: #5a6a7c; }
.hm-af-laden button:disabled { cursor: default; color: #8a95a3; }
.hm-af-laden button.gekauft { background: #e6f1e4; }
/* Begrüßung: Lage rechnet grussLegen() (oben unter der Statuszeile, Handy quer rechts am Rand), nie über den Schildern;
   wird sie zu niedrig, rollt der Text und "Los geht's" bleibt immer sichtbar (W2-19) */
.hm-af-gruss { position: absolute; left: 50%; top: 64px; pointer-events: auto; z-index: 9; display: flex; flex-direction: column;
  width: min(360px, calc(100% - 24px)); box-sizing: border-box; padding: 10px 14px 10px; background: var(--hm-papier, #fffaf0);
  color: #24364a; font: var(--hm-s, 15px)/1.4 var(--hm-pixel, 'Pixelify Sans', monospace); box-shadow: 0 0 0 2px #24364a, 3px 4px 0 2px rgba(20,32,48,.3); }
.hm-af-gruss[hidden] { display: none; }
.hm-af-gruss .text { overflow-y: auto; overscroll-behavior: contain; min-height: 0; flex: 1 1 auto; }
.hm-af-gruss .knoepfe { flex: none; }
.hm-af-gruss .klein { font-size: 13px; color: #5a6a7c; }
.hm-af-gruss.eng { padding: 6px 12px 8px; line-height: 1.3; }
.hm-af-gruss.eng .titel { margin: 0 0 3px; }
.hm-af-gruss.eng .knoepfe { margin-top: 6px; }
.hm-af-gruss .ober { font-size: 13px; color: #5a6a7c; }
.hm-af-gruss .titel { font-size: calc(var(--hm-s, 15px) + 3px); font-weight: 600; margin: 2px 0 6px; }
.hm-af-gruss p { margin: 0; }
.hm-af-gruss .knoepfe { display: flex; justify-content: flex-end; align-items: center; gap: 10px; margin-top: 10px; }
.hm-af-gruss button { min-height: 40px; padding: 0 18px; border: 0; border-radius: 0; cursor: pointer; font: inherit;
  background: var(--hm-meer, #23897d); color: #fff; box-shadow: inset 0 -4px 0 rgba(0,0,0,.2); }
.hm-af-flug { position: absolute; pointer-events: none; transform: translate(-50%, -50%); padding: 1px 5px 2px;
  font: 14px/16px var(--hm-pixel, 'Pixelify Sans', monospace); color: #24364a; background: #fde49a;
  box-shadow: 0 0 0 2px #24364a; animation: hm-af-steigen 1.4s steps(14, jump-none) forwards; }
.hm-af-flug.seitlich { transform: translate(0, -50%); }
@keyframes hm-af-steigen { 0% { opacity: 0; margin-top: 4px; } 15% { opacity: 1; margin-top: 0; } 75% { opacity: 1; margin-top: -24px; } 100% { opacity: 0; margin-top: -32px; } }
@media (prefers-reduced-motion: reduce) { .hm-af.muenze, .hm-af.gast { animation: none; } }
body.hm-ruhig .hm-af.muenze, body.hm-ruhig .hm-af.gast { animation: none; }
`;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'onclick') e.addEventListener('click', (ev) => { ev.stopPropagation(); ev.preventDefault(); v(ev); });
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const bild = (name, g = 20) => { try { return pixelBild(name, g); } catch { return null; } };
/** Wie replaceChildren, aber ohne leere Teile (null/undefined/false würden sonst als Text erscheinen). */
export function kinder(e, ...teile) {
  e.replaceChildren(...teile.flat().filter((t) => t != null && t !== false));
}

// ---------------------------------------------------------------- Steglinie (Planeinheiten)
export function aufLinie(pts, x, y) {
  let best = { d: Infinity, s: 0 };
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (len * len)));
    const d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (d < best.d) best = { d, s: acc + t * len };
    acc += len;
  }
  return { ...best, laenge: acc };
}
export function punktAuf(pts, s) {
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    if (s <= acc + len || i === pts.length - 2) {
      const t = Math.max(0, Math.min(1, (s - acc) / len));
      return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, dx: (bx - ax) / len, dy: (by - ay) / len };
    }
    acc += len;
  }
  return { x: pts[0][0], y: pts[0][1], dx: 0, dy: 1 };
}
function ecken(p, stufe = '1') {
  const [x, y, richtung] = p.lage[stufe];
  const r = richtung * Math.PI / 180;
  const bx = Math.cos(r), by = Math.sin(r), sx = -by, sy = bx;
  const l = p.laenge / 2, b = p.breite / 2;
  return [[l, b], [l, -b], [-l, b], [-l, -b]].map(([u, v]) => [x + bx * u + sx * v, y + by * u + sy * v]);
}

export async function init(game) {
  if (typeof document === 'undefined' || !game?.THREE || !game.scene) return;
  const { THREE } = game;
  const api = await regelnBereit(game);
  const st = () => api.state;
  const aktiv = () => R.aktiv(st());
  const sfx = (name, opts) => { try { game.audio?.sfx?.(name, opts); } catch { /* ohne Ton weiter */ } };
  const host = document.getElementById('game') || document.body;

  const style = document.createElement('style');
  style.id = 'hm-anfang-stil';
  style.textContent = CSS;
  document.head.append(style);
  const ebene = el('div', { id: 'hm-anfang-ebene' });
  host.append(ebene);

  // ---------------------------------------------------------------- Lage am Strand
  let lage = null;
  let lageSig = '';
  function stegLinie() {
    return HAFEN.stufen?.['1']?.stege?.find((l) => l.steg === 'A')?.punkte ?? null;
  }
  const W = (x, y) => ({ x: x * U, z: -y * U });
  const wasser = (x, z) => {
    const l = game.landscape;
    if (!l?.istWasser) return true;
    try { return l.istWasser(x, z); } catch { return true; }
  };
  const boden = (x, z) => {
    try { return Math.max(0, game.landscape?.hoeheBei?.(x, z) ?? 0); } catch { return 0; }
  };
  const wegFrei = (a, b) => {
    const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 2));
    for (let i = 0; i <= n; i++) if (!wasser(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    return true;
  };

  function berechneLage() {
    const pts = stegLinie();
    if (!pts) return null;
    const sig = JSON.stringify(pts) + '|' + (game.landscape ? 1 : 0) + '|' + (game.gelaende?.aktuell?.()?.nr ?? '');
    if (lage && sig === lageSig) return lage;
    lageSig = sig;
    const gesamt = aufLinie(pts, 0, 0).laenge;
    const boxen = R.startBoxen().map((id) => HAFEN.plaetze.find((p) => p.id === id)).filter((p) => p?.lage?.['1']);
    const sBox = boxen.map((p) => Math.min(gesamt, Math.max(...ecken(p).map(([x, y]) => aufLinie(pts, x, y).s)) + 1.5));
    // Uferkante: erste Stelle der Linie im Wasser (die Planken beginnen dort)
    let s0 = 0;
    for (let s = 0; s < gesamt; s += 0.5) {
      const p = punktAuf(pts, s), w = W(p.x, p.y);
      if (wasser(w.x, w.z)) { s0 = s; break; }
    }
    s0 = Math.min(s0, (sBox[0] ?? gesamt) - 4);
    // Richtung ins Wasser (entlang der Linie) und Seite der Boxen
    const p0 = punktAuf(pts, s0);
    const ins = { x: p0.dx, z: -p0.dy };   // Welt: Norden = -z
    const quer = { x: -ins.z, z: ins.x };
    const b0 = boxen[0] ? W(boxen[0].lage['1'][0], boxen[0].lage['1'][1]) : null;
    const w0 = W(p0.x, p0.y);
    const boxSeite = b0 ? Math.sign((b0.x - w0.x) * quer.x + (b0.z - w0.z) * quer.z) || 1 : 1;
    const seite = -boxSeite;   // Strandsachen auf der anderen Seite als die Boxen
    // An Land gehen, bis Boden da ist (höchstens 12 m)
    const anLand = (p) => {
      let q = { ...p };
      for (let i = 0; i < 48 && wasser(q.x, q.z); i++) q = { x: q.x - ins.x * 0.25, z: q.z - ins.z * 0.25 };
      return q;
    };
    const quer2 = (p, m) => ({ x: p.x + quer.x * seite * m, z: p.z + quer.z * seite * m });
    const vor = (p, m) => ({ x: p.x + ins.x * m, z: p.z + ins.z * m });
    const poller = [anLand(quer2(w0, 3.2)), anLand(quer2(w0, 7.4))].map((p) => vor(p, -0.4));
    const wagen = anLand(vor(quer2(w0, 5.2), -3.5));
    const wagenLand = vor(wagen, -1.2);
    // Von Land bis an die Wasserkante (höchstens 30 m), dann ein Stück hinein: so liegt jedes Boot im Flachwasser,
    // auch wenn das Ufer neben dem Steg weiter draußen liegt (W2-19, s01 F6: zweites Ruderboot lag an Land)
    const insWasser = (p, m) => {
      let q = anLand(p);
      for (let i = 0; i < 120 && !wasser(q.x, q.z); i++) q = vor(q, 0.25);
      return vor(q, m);
    };
    const ruderHeim = [0, 1].map((b) => insWasser(quer2(w0, 11 + b * 3.2), 1.4));
    // Runde auf dem See: Mittelpunkt und Halbmesser, die ganz im Wasser liegen
    const runden = ruderHeim.map((h) => {
      for (const [weit, r] of [[16, 6], [12, 5], [9, 4], [6, 2.5]]) {
        const c = vor(quer2(h, 4), weit);
        const kreis = Array.from({ length: 12 }, (_, i) => ({ x: c.x + Math.cos(i / 12 * Math.PI * 2) * r, z: c.z + Math.sin(i / 12 * Math.PI * 2) * r }));
        if (wegFrei(h, c) && kreis.every((k) => wasser(k.x, k.z))) return { c, r };
      }
      return { c: vor(h, 4), r: 1.5 };
    });
    const kanuPlatz = poller.map((p) => { const k = vor(p, 2.4); return wasser(k.x, k.z) ? k : insWasser(p, 1.2); });
    lage = { pts, gesamt, s0, sBox, ins, quer, seite, poller, wagen: wagenLand, ruderHeim, runden, kanuPlatz };
    return lage;
  }

  // Planken je Box aus der Steglänge dieses Spiels, damit jede Planke etwa gleich lang ist (V24).
  // Fest, sobald die erste Planke liegt.
  function bedarfSetzen() {
    const a = st()?.modules?.anfang;
    if (!a?.an || a.planken > 0) return;
    const l = berechneLage();
    if (l) a.bedarf = R.plankenBedarf(l.s0, l.sBox, R.A().planken);
  }

  function stegBis() {
    const s = st();
    if (!R.aktiv(s)) return null;
    const l = berechneLage();
    if (!l) return null;
    return { steg: 'A', bis: R.stegReichweite(s.modules.anfang.planken, l.s0, l.sBox, (k) => R.plankenBis(k, s)) };
  }

  // ---------------------------------------------------------------- 3D: Poller, Bollerwagen, Ruderboote, Kanus
  const gruppe = new THREE.Group();
  gruppe.name = 'stufe0';
  game.scene.add(gruppe);
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const M = {
    poller: mat('#3a3f46'), kappe: mat('#f4f1ea'), holz: mat('#b98552'), holz2: mat('#8a5a32'), rad: mat('#2b2f36'),
    dose: mat('#c9ced6'), schild: mat('#fffaf0'), rot: mat('#e05a47'), weiss: mat('#f4f7fa'), glas: new THREE.MeshBasicMaterial({ color: '#ffe8a0' }),
    haut: mat('#f0c9a0'), hemd: [mat('#e0962a'), mat('#3f8fd0'), mat('#ee6454'), mat('#4f8a4b'), mat('#7a5aa8')],
  };
  function figur(farbe = 0, sitzend = false) {
    const g = new THREE.Group();
    const h = sitzend ? 0.75 : 1.4;
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.23, h, 7), M.hemd[farbe % M.hemd.length]);
    k.position.y = h / 2;
    const kopf = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), M.haut);
    kopf.position.y = h + 0.22;
    g.add(k, kopf);
    return g;
  }
  function pollerModell() {
    const g = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.8, 8), M.poller);
    p.position.y = 0.4;
    const k = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 8), M.poller);
    k.position.y = 0.82;
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.08, 8), M.kappe);
    r.position.y = 0.66;
    g.add(p, k, r);
    return g;
  }
  function wagenModell() {
    const g = new THREE.Group();
    const kasten = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.45, 0.9), M.holz);
    kasten.position.y = 0.6;
    const rand = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 1.0), M.holz2);
    rand.position.y = 0.84;
    g.add(kasten, rand);
    for (const [x, z] of [[0.55, 0.5], [-0.55, 0.5], [0.55, -0.5], [-0.55, -0.5]]) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.1, 10), M.rad);
      r.rotation.x = Math.PI / 2;
      r.position.set(x, 0.28, z);
      g.add(r);
    }
    const deichsel = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.06), M.holz2);
    deichsel.position.set(1.35, 0.55, 0);
    deichsel.rotation.z = 0.35;
    // Schild "Verleih" an einer Stange und die Blechdose als Kasse
    const stange = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.3, 0.07), M.holz2);
    stange.position.set(-0.7, 1.4, 0);
    const schild = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.9), M.schild);
    schild.position.set(-0.7, 1.9, 0);
    const streifen = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.92), M.rot);
    streifen.position.set(-0.7, 2.05, 0);
    const dose = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.3, 10), M.dose);
    dose.position.set(0.35, 1.03, 0.15);
    dose.name = 'blechdose';
    g.add(deichsel, stange, schild, streifen, dose);
    return g;
  }
  function ringModell() {
    const g = new THREE.Group();
    const pfosten = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.4, 0.1), M.holz2);
    pfosten.position.y = 0.7;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.09, 6, 12), M.rot);
    ring.position.set(0, 1.05, 0.08);
    const weiss = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.095, 6, 4, Math.PI / 2), M.weiss);
    weiss.position.copy(ring.position);
    g.add(pfosten, ring, weiss);
    return g;
  }
  function laterneModell() {
    const g = new THREE.Group();
    const pfahl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 6), M.poller);
    pfahl.position.y = 1.1;
    const glas = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.28), M.glas);
    glas.position.y = 2.35;
    glas.name = 'licht';
    const dach = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.2, 4), M.poller);
    dach.position.y = 2.62;
    dach.rotation.y = Math.PI / 4;
    g.add(pfahl, glas, dach);
    return g;
  }

  const teile = { poller: [], wagen: null, ring: null, laterne: null, ruder: [], gast: null };
  const kanus = new Map();   // nr -> { obj, poller, kommt, geht, t }
  function aufBoden(obj, p, extra = 0) {
    obj.position.set(p.x, boden(p.x, p.z) + extra, p.z);
  }
  function blickAufs(obj, richtung) {
    obj.rotation.y = Math.atan2(-richtung.z, richtung.x);
  }

  function baueTeile() {
    const l = berechneLage();
    if (!l) return;
    gruppe.clear();
    teile.poller = l.poller.map((p) => { const o = pollerModell(); aufBoden(o, p); gruppe.add(o); return o; });
    teile.wagen = wagenModell();
    aufBoden(teile.wagen, l.wagen);
    blickAufs(teile.wagen, l.quer);
    gruppe.add(teile.wagen);
    teile.ring = ringModell();
    const ringP = { x: l.poller[0].x - l.ins.x * 1.2 + l.quer.x * l.seite * 1.2, z: l.poller[0].z - l.ins.z * 1.2 + l.quer.z * l.seite * 1.2 };
    aufBoden(teile.ring, ringP);
    blickAufs(teile.ring, l.ins);
    gruppe.add(teile.ring);
    teile.laterne = laterneModell();
    const latP = { x: l.wagen.x - l.quer.x * l.seite * 2, z: l.wagen.z - l.quer.z * l.seite * 2 };
    aufBoden(teile.laterne, latP);
    gruppe.add(teile.laterne);
    teile.ruder = [0, 1].map((b) => {
      const o = buildBoat(b === 0 ? 'S1-1' : 'S1-2', { palette: b });
      const r = figur(b + 1, true);
      r.position.set(0, 0.1, 0);
      r.visible = false;
      r.name = 'ruderer';
      o.add(r);
      gruppe.add(o);
      return o;
    });
    teile.gast = figur(2);
    gruppe.add(teile.gast);
    for (const k of kanus.values()) gruppe.add(k.obj);
    sichtbarkeit(true);
  }

  // Nach Stufe 0 (W2-19, s01 F17): Der Bollerwagen ist das erste Hafenbüro und rollt davon, sobald die Bude des
  // Hafenmeisters steht. Die Ruderboote sind der Bootsverleih der Stufe 0 ("Ruderboote am Strand"): wird der
  // Bootsverleih gebaut, rudern sie hinüber (oder aufs Wasser hinaus, wenn der Weg über Land ginge) und sind weg.
  let wagenWeg = null;   // Sekunden seit dem Wegrollen
  let umzug = null;      // { t, wege: [[Punkte] je Boot], dauer }
  function sichtbarkeit(sofort = false) {
    const s = st();
    const a = s?.modules?.anfang;
    const war = !!a;
    gruppe.visible = war;
    if (!war || !teile.wagen) return;
    const d = a.dinge ?? {};
    teile.poller[1].visible = !!d.poller2;
    // Der Bollerwagen ist das erste Hafenbüro: er bleibt, bis die Bude des Hafenmeisters steht (Stufe 2)
    const wagenSoll = (s.office ?? 0) < 1;
    if (wagenSoll) { teile.wagen.visible = true; wagenWeg = null; }
    else if (wagenWeg == null) {
      if (!sofort && teile.wagen.visible && !R.aktiv(s)) wagenWeg = 0;   // rollt im Bild davon
      else teile.wagen.visible = false;
    }
    if (!R.aktiv(s) && !a.umzug && (game.services?.stufeVon?.('bootsverleih') ?? 0) >= 1) {
      if (sofort) a.umzug = true; else ruderUmzug();
    }
    // Gibt es die Kasse aus P97, ist sie die Blechdose (eigene Münzen, Füllung); unsere bleibt dann weg
    const dose = teile.wagen.getObjectByName('blechdose');
    if (dose) dose.visible = !game.kasse;
    teile.ring.visible = !!d.rettungsring;
    teile.laterne.visible = !!d.laterne;
    teile.ruder[0].visible = !a.umzug || !!umzug;
    teile.ruder[1].visible = !!d.ruderboot2 && (!a.umzug || !!umzug);
  }
  function ruderUmzug() {
    const s = st();
    const a = s?.modules?.anfang;
    const l = berechneLage();
    if (!a || a.umzug || !l) return;
    a.umzug = true;
    baldSichern();
    const verleih = game.scene?.getObjectByName?.('service-bootsverleih');
    const wege = l.ruderHeim.map((h) => {
      const raus = { x: h.x + l.ins.x * 6, z: h.z + l.ins.z * 6 };
      if (verleih) {
        // Wasserstelle am Verleih: von dort Richtung Strand, bis Wasser kommt
        const v = verleih.getWorldPosition(new THREE.Vector3());
        let t = { x: v.x, z: v.z };
        const d = Math.hypot(raus.x - v.x, raus.z - v.z) || 1;
        for (let i = 0; i < 80 && !wasser(t.x, t.z); i++) t = { x: t.x + (raus.x - v.x) / d * 0.5, z: t.z + (raus.z - v.z) / d * 0.5 };
        if (wasser(t.x, t.z) && wegFrei(raus, t)) return [h, raus, t];
      }
      return [h, raus, { x: h.x + l.ins.x * 45, z: h.z + l.ins.z * 45 }];
    });
    const laenge = (w) => w.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - w[i].x, p.z - w[i].z), 0);
    umzug = { t: 0, wege, dauer: Math.min(40, Math.max(8, Math.max(...wege.map(laenge)) / 2.2)) };
    sichtbarkeit();
  }
  function umzugSchritt(dt, jetzt) {
    if (!umzug) return;
    umzug.t += dt;
    const u = Math.min(1, umzug.t / umzug.dauer);
    umzug.wege.forEach((w, b) => {
      const o = teile.ruder[b];
      if (!o?.visible) return;
      const ganz = w.slice(1).reduce((n, p, i) => n + Math.hypot(p.x - w[i].x, p.z - w[i].z), 0);
      let rest = u * ganz;
      let p = w[w.length - 1], r = { x: 1, z: 0 };
      for (let i = 0; i < w.length - 1; i++) {
        const len = Math.hypot(w[i + 1].x - w[i].x, w[i + 1].z - w[i].z) || 1e-6;
        r = { x: w[i + 1].x - w[i].x, z: w[i + 1].z - w[i].z };
        if (rest <= len) { p = { x: w[i].x + r.x * rest / len, z: w[i].z + r.z * rest / len }; break; }
        rest -= len;
      }
      o.position.set(p.x, 0, p.z);
      blickAufs(o, r);
      const ruderer = o.getObjectByName('ruderer');
      if (ruderer) ruderer.visible = true;
      animateBoat(o, jetzt, { speed: 1.2, moored: false });
    });
    if (u >= 1) { umzug = null; sichtbarkeit(); }
  }
  function wagenSchritt(dt) {
    if (wagenWeg == null || !teile.wagen?.visible || !lage) return;
    wagenWeg += dt;
    const m = Math.min(16, wagenWeg * 2.2);
    const p = { x: lage.wagen.x - lage.ins.x * m, z: lage.wagen.z - lage.ins.z * m };
    aufBoden(teile.wagen, p);
    if (m >= 16) { teile.wagen.visible = false; wagenWeg = null; }
  }

  // Ruderboot: am Strand oder auf seiner Runde (Fortschritt aus der Spieluhr der Regeln)
  function ruderStellen(b, jetzt) {
    const l = lage, o = teile.ruder[b];
    if (!l || !o) return;
    const s = st();
    const runde = s.modules.anfang?.verleih?.runden?.find((r) => r.boot === b);
    const heim = l.ruderHeim[b];
    const ruderer = o.getObjectByName('ruderer');
    if (!runde || !aktiv()) {
      o.position.set(heim.x, 0, heim.z);
      blickAufs(o, { x: -l.ins.x, z: -l.ins.z });
      if (ruderer) ruderer.visible = false;
      animateBoat(o, jetzt, { speed: 0, moored: true });
      return;
    }
    const dauer = R.A().verleih.runde;
    const u = Math.max(0, Math.min(1, 1 - (runde.bis - s.clock) / dauer));
    const { c, r } = l.runden[b];
    // Hin (0 bis 0,25), Kreis (0,25 bis 0,8), zurück (0,8 bis 1)
    const start = { x: c.x - l.ins.x * r, z: c.z - l.ins.z * r };
    let p, richtung;
    if (u < 0.25) {
      const t = u / 0.25;
      p = { x: heim.x + (start.x - heim.x) * t, z: heim.z + (start.z - heim.z) * t };
      richtung = { x: start.x - heim.x, z: start.z - heim.z };
    } else if (u < 0.8) {
      const t = (u - 0.25) / 0.55;
      const w0 = Math.atan2(start.z - c.z, start.x - c.x);
      const winkel = w0 + t * Math.PI * 2 * (b === 1 ? -1 : 1);
      p = { x: c.x + Math.cos(winkel) * r, z: c.z + Math.sin(winkel) * r };
      const sgn = b === 1 ? -1 : 1;
      richtung = { x: -Math.sin(winkel) * sgn, z: Math.cos(winkel) * sgn };
    } else {
      const t = (u - 0.8) / 0.2;
      p = { x: start.x + (heim.x - start.x) * t, z: start.z + (heim.z - start.z) * t };
      richtung = { x: heim.x - start.x, z: heim.z - start.z };
    }
    o.position.set(p.x, 0, p.z);
    blickAufs(o, richtung);
    if (ruderer) ruderer.visible = true;
    animateBoat(o, jetzt, { speed: 1.2, moored: false });
  }

  // Kanu am Poller: kommt von See, liegt, fährt wieder
  function neuesKanu(nr, modell, poller, schonDa = false) {
    if (kanus.has(nr)) return;
    let obj;
    try { obj = buildBoat(modell, { palette: nr % 4 }); } catch { obj = buildBoat('S2-1', { palette: nr % 4 }); }
    const f = figur(nr, true);
    f.position.set(0, 0.05, 0);
    obj.add(f);
    gruppe.add(obj);
    const l = lage;
    const weit = l ? (() => {
      const ziel = l.kanuPlatz[poller];
      for (const m of [70, 45, 28, 16]) {
        const p = { x: ziel.x + l.ins.x * m + l.quer.x * ((nr % 3) - 1) * m * 0.3, z: ziel.z + l.ins.z * m + l.quer.z * ((nr % 3) - 1) * m * 0.3 };
        if (wegFrei(p, ziel)) return p;
      }
      return { x: ziel.x + l.ins.x * 10, z: ziel.z + l.ins.z * 10 };
    })() : { x: 0, z: 0 };
    kanus.set(nr, { obj, poller, weit, t: schonDa ? 99 : 0, geht: null });
  }
  function kanuStellen(k, dt, jetzt) {
    const l = lage;
    if (!l) return;
    const ziel = l.kanuPlatz[k.poller] ?? l.kanuPlatz[0];
    const ANFAHRT = 10;
    let p, richtung, fahrt = 0;
    if (k.geht != null) {
      k.geht += dt;
      const t = Math.min(1, k.geht / ANFAHRT);
      p = { x: ziel.x + (k.weit.x - ziel.x) * t, z: ziel.z + (k.weit.z - ziel.z) * t };
      richtung = { x: k.weit.x - ziel.x, z: k.weit.z - ziel.z };
      fahrt = 1.2;
      if (t >= 1) { gruppe.remove(k.obj); return 'weg'; }
    } else {
      k.t += dt;
      const t = Math.min(1, k.t / ANFAHRT);
      const e = 1 - (1 - t) * (1 - t);
      p = { x: k.weit.x + (ziel.x - k.weit.x) * e, z: k.weit.z + (ziel.z - k.weit.z) * e };
      richtung = { x: ziel.x - k.weit.x, z: ziel.z - k.weit.z };
      fahrt = t < 1 ? 1.2 : 0;
    }
    k.obj.position.set(p.x, 0, p.z);
    blickAufs(k.obj, richtung);
    animateBoat(k.obj, jetzt, { speed: fahrt, moored: fahrt === 0 });
    return null;
  }

  // ---------------------------------------------------------------- Schilder im Hafen
  const _v = new THREE.Vector3();
  let rc = null, rr = null;
  function aufSchirm(x, y, z) {
    const cam = game.camera?.camera;
    const canvas = game.renderer?.domElement;
    if (!cam || !canvas) return null;
    rc ||= canvas.getBoundingClientRect();
    rr ||= ebene.getBoundingClientRect();
    _v.set(x, y, z).project(cam);
    if (_v.z > 1 || _v.z < -1) return null;
    return { x: rc.left - rr.left + (_v.x + 1) / 2 * rc.width, y: rc.top - rr.top + (1 - _v.y) / 2 * rc.height };
  }
  const belegt = [];   // Schilder dieses Bildes (setze)
  // Freier Rahmen für Randzeiger (ohne Statuszeile oben und Zeitsteuerung unten), alle ZWISCHEN_MS neu
  let rahmen = { l: 12, r: 400, o: 70, u: 500 };
  let hindernisse = [];
  function rahmenMessen() {
    const h = ebene.getBoundingClientRect();
    const rechtecke = (sel) => [...document.querySelectorAll(sel)].filter((e) => !e.hidden && e.offsetParent !== null).map((e) => e.getBoundingClientRect());
    const oben = Math.max(8, ...rechtecke('#hud-top .hm-status, #hud-top .hm-werkzeuge').map((r) => r.bottom - h.top));
    const unten = Math.min(h.height - 8, ...rechtecke('#hm-zeit').map((r) => r.top - h.top));
    rahmen = { l: 8, r: h.width - 8, o: oben + 24, u: Math.max(oben + 80, unten - 24) };
    // Blasen des Einstiegs liegen über der Schilder-Ebene: Randzeiger weichen ihnen aus
    hindernisse = rechtecke('.hm-tipp').map((r) => ({ x: (r.left + r.right) / 2 - h.left, y: (r.top + r.bottom) / 2 - h.top, zw: r.width / 2 + 4, zh: r.height / 2 + 4 }));
  }
  /**
   * Schild an einen Weltpunkt setzen. Liegt der Punkt außerhalb des Bildes und gibt es einen zeiger, steht der am
   * Bildrand und zeigt hin (W2-19, s01 F5: das Steg-Schild war ab Planke 15 einfach weg). Überlappen sich zwei
   * Schilder, weicht das spätere zur Seite aus, der Pfeil zeigt weiter auf sein Ding (s01 F13).
   */
  function setze(knopf, p, hoehe = 2, zeiger = null) {
    knopf._xy = null;
    if (!p) { knopf.hidden = true; if (zeiger) zeiger.hidden = true; return; }
    const s = aufSchirm(p.x, (p.y ?? 0) + hoehe, p.z);
    // Mit Zeiger muss das ganze Schild unter der Statuszeile stehen (sonst halb abgeschnitten, nicht antippbar)
    const oben = zeiger ? rahmen.o - 24 + (knopf.offsetHeight || 30) : 10;
    const drin = !!s && s.x > -20 && s.y > oben && s.x < (rr?.width ?? 0) + 20 && s.y < (rr?.height ?? 0) + 40;
    knopf.hidden = !drin;
    if (zeiger) randZeiger(zeiger, drin ? null : s, p);
    if (!drin) return;
    const w = knopf.offsetWidth || 100, h = knopf.offsetHeight || 30;
    let x = s.x;
    for (let i = 0; i < 4; i++) {
      const stoss = belegt.find((b) => Math.abs(b.x - x) < (b.w + w) / 2 + 4 && s.y > b.y - h - 4 && s.y - h < b.y + 4);
      if (!stoss) break;
      const rechts = s.x >= stoss.x;
      x = stoss.x + (rechts ? 1 : -1) * ((stoss.w + w) / 2 + 6);
      // Am Bildrand lieber zur anderen Seite
      if (x - w / 2 < 4 || x + w / 2 > (rr?.width ?? 9999) - 4) x = stoss.x + (rechts ? -1 : 1) * ((stoss.w + w) / 2 + 6);
    }
    belegt.push({ x, y: s.y, w, h });
    const pfeil = Math.max(-(w / 2 - 8), Math.min(w / 2 - 8, s.x - x));
    knopf.style.setProperty('--hm-af-pfeil', `${Math.round(pfeil)}px`);
    knopf.style.transform = `translate(${Math.round(x)}px, ${Math.round(s.y)}px) translate(-50%, -100%)`;
    knopf._xy = { x, y: s.y, w, h };
  }
  // Randzeiger: steht am Rand in Richtung des Schilds; Antippen fährt die Kamera hin
  const zeigerBelegt = [];   // Randzeiger dieses Bildes: zwei in dieselbe Richtung liegen nebeneinander
  function randZeiger(zeiger, s, p) {
    if (!s) { zeiger.hidden = true; return; }
    zeiger.hidden = false;
    const zw = (zeiger.offsetWidth || 80) / 2 + 4, zh = (zeiger.offsetHeight || 36) / 2 + 4;
    const l = rahmen.l + zw, r = rahmen.r - zw, o = rahmen.o - 24 + zh, u = rahmen.u + 24 - zh;
    const cx = (l + r) / 2, cy = (o + u) / 2;
    const dx = s.x - cx, dy = s.y - cy;
    const f = Math.min((r - cx) / Math.max(1e-6, Math.abs(dx)), (u - cy) / Math.max(1e-6, Math.abs(dy)), 1);
    let x = cx + dx * f, y = cy + dy * f;
    const seitlich = Math.abs(x - l) < 1 || Math.abs(x - r) < 1;   // am linken/rechten Rand: ausweichen nach unten
    const stoesst = (px, py) => [...hindernisse, ...zeigerBelegt].find((b) => Math.abs(b.x - px) < b.zw + zw && Math.abs(b.y - py) < b.zh + zh);
    for (let i = 0; i < 6; i++) {
      const stoss = stoesst(x, y);
      if (!stoss) break;
      // Zur Seite mit Platz: erst weg von der Mitte des Hindernisses, sonst auf die andere Seite
      const wahl = seitlich
        ? [[x, stoss.y + stoss.zh + zh], [x, stoss.y - stoss.zh - zh]].filter(([, py]) => py >= o && py <= u)
        : [[stoss.x + (x >= stoss.x ? 1 : -1) * (stoss.zw + zw), y], [stoss.x - (x >= stoss.x ? 1 : -1) * (stoss.zw + zw), y]].filter(([px]) => px >= l && px <= r);
      const frei = wahl.find(([px, py]) => !stoesst(px, py)) ?? wahl[0];
      if (!frei) break;
      [x, y] = frei;
    }
    zeigerBelegt.push({ x, y, zw, zh });
    zeiger.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -50%)`;
    zeiger.style.setProperty('--hm-af-winkel', `${Math.round(Math.atan2(dy, dx) * 180 / Math.PI)}deg`);
    zeiger._ziel = p;
  }
  // Fähnchen über einem Schild (Hinweis beim ersten Mal, verschwindet nach der ersten Benutzung)
  function fahneUeber(fahne, knopf, zeigen) {
    const xy = knopf._xy;
    fahne.hidden = !zeigen || !xy || knopf.hidden;
    if (fahne.hidden) return;
    fahne.style.transform = `translate(${Math.round(xy.x)}px, ${Math.round(xy.y - xy.h - 4)}px) translate(-50%, -100%)`;
    belegt.push({ x: xy.x, y: xy.y - xy.h - 4, w: fahne.offsetWidth || 120, h: fahne.offsetHeight || 18 });
  }
  /** Flugzahl: neben dem Schild, damit sie den Preis nicht verdeckt (s01 F14), sonst über dem Weltpunkt. */
  function flug(p, text, knopf = null) {
    const f = el('div', { class: 'hm-af-flug', text });
    if (knopf?._xy && !knopf.hidden) {
      f.classList.add('seitlich');
      const rechts = knopf._xy.x + knopf._xy.w / 2 + 10;
      const links = rechts + 70 > (rr?.width ?? 9999);
      f.style.left = `${Math.round(links ? knopf._xy.x - knopf._xy.w / 2 - 70 : rechts)}px`;
      f.style.top = `${Math.round(knopf._xy.y - knopf._xy.h / 2)}px`;
    } else {
      const s = p && aufSchirm(p.x, (p.y ?? 0) + 2, p.z);
      if (!s) return;
      f.style.left = `${Math.round(s.x)}px`;
      f.style.top = `${Math.round(s.y)}px`;
    }
    ebene.append(f);
    setTimeout(() => f.remove(), 1500);
  }
  function nein(k) {
    k.classList.remove('nein');
    void k.offsetWidth;
    k.classList.add('nein');
    sfx('fehler');
  }

  const stegKnopf = el('button', { type: 'button', class: 'hm-af steg', 'data-af': 'steg', hidden: true, onclick: () => kaufenKnopf() });
  const gastKnopf = el('button', { type: 'button', class: 'hm-af gast', 'data-af': 'gast', hidden: true, onclick: () => verleihKnopf() });
  const wagenKnopf = el('button', { type: 'button', class: 'hm-af wagen', 'data-af': 'wagen', hidden: true, 'aria-expanded': 'false', onclick: () => ladenUmschalten() });
  const laden = el('div', { class: 'hm-af-laden', hidden: true, role: 'dialog', 'aria-label': 'Am Bollerwagen kaufen' });
  const zeigerFahrt = (z) => { const p = z._ziel; if (p) game.camera?.flyTo?.(p.x, p.z); };
  const stegZeiger = el('button', { type: 'button', class: 'hm-af-zeiger', 'data-af': 'steg-zeiger', hidden: true, 'aria-label': 'Zum Steg-Schild',
    onclick: () => zeigerFahrt(stegZeiger) }, el('span', { class: 'spitze' }), bild('bauen', 16), 'Steg');
  const gastZeiger = el('button', { type: 'button', class: 'hm-af-zeiger', 'data-af': 'gast-zeiger', hidden: true, 'aria-label': 'Zum wartenden Gast',
    onclick: () => zeigerFahrt(gastZeiger) }, el('span', { class: 'spitze' }), bild('holzboot', 16), 'Gast');
  // Fähnchen beim ersten Mal (cozy I8: erklären am Ding); weg, sobald das Ding einmal benutzt ist
  const fahneSteg = el('div', { class: 'hm-af-fahne', hidden: true, text: 'Hier entsteht dein Steg' });
  const fahneGast = el('div', { class: 'hm-af-fahne', hidden: true, text: 'Verleih bringt Geld' });
  const fahnePoller = el('div', { class: 'hm-af-fahne frei', hidden: true, text: 'Hier legen Kanus an' });
  ebene.append(fahneSteg, fahneGast, fahnePoller, stegKnopf, gastKnopf, wagenKnopf, stegZeiger, gastZeiger, laden);
  const muenzKnoepfe = new Map();   // nr -> button

  let speichernT = null;
  function baldSichern() {
    clearTimeout(speichernT);
    speichernT = setTimeout(() => { try { game.spielstand?.speichern?.(); } catch { /* ohne Speicher weiter */ } }, 800);
  }

  function kaufen() {
    const s = st();
    bedarfSetzen();
    const r = R.kaufen(s);
    if (r.ok) {
      api.dispatch(r.events);
      if (r.art === 'planke') sfx('bauen');
      else { sfx('fertig'); game.emit('anfang:box', { platz: r.platz }); }
      baldSichern();
    }
    zeichne();
    return r;
  }
  function kaufenKnopf() {
    const k = R.naechsterKauf(st());
    const r = kaufen();
    if (!r.ok) { nein(stegKnopf); return; }
    const p = r.art === 'box' ? boxPunkt(r.platz) : stegEnde();
    flug(p, `-${euro(k.kosten)}`, stegKnopf);
  }
  function verleihen() {
    const r = R.verleihen(st());
    if (r.ok) { api.dispatch(r.events); sfx('platsch'); }
    zeichne();
    return r;
  }
  function verleihKnopf() {
    const r = verleihen();
    if (!r.ok) nein(gastKnopf);
  }
  function muenze(nr) {
    const s = st();
    const mu = s.modules.anfang?.muenzen?.find((x) => x.nr === nr);
    const ev = R.muenzeNehmen(s, nr, { hand: true });
    if (!ev.length) return false;
    api.dispatch(ev);
    sfx('muenze');
    if (mu) flug(muenzOrt(mu), `+${euro(mu.betrag)}`);
    zeichne();
    return true;
  }
  function ding(id) {
    const r = R.dingKaufen(st(), id);
    if (r.ok) { api.dispatch(r.events); sfx('fertig'); sichtbarkeit(); baldSichern(); }
    zeichne();
    return r;
  }

  function ladenUmschalten(auf = laden.hidden) {
    laden.hidden = !auf;
    wagenKnopf.setAttribute('aria-expanded', String(auf));
    // Offener Laden geht vor: Einstiegs-Blase so lange ausblenden (sie läge am Handy darüber)
    document.body.classList.toggle('hm-af-laden-auf', auf);
    if (auf) zeichneLaden();
  }
  function zeichneLaden() {
    const s = st();
    laden.replaceChildren(el('h3', { text: 'Am Bollerwagen' }), ...R.dinge(s).map((d) => {
      const t = DINGE_TEXT[d.id] ?? { name: d.id, was: '' };
      return el('button', {
        type: 'button', class: d.gekauft ? 'gekauft' : '', disabled: d.gekauft || !d.geht, 'data-ding': d.id,
        onclick: () => { const r = ding(d.id); if (r.ok) ladenUmschalten(false); },
      }, el('span', {}, t.name, el('small', { text: t.was })), el('b', { text: d.gekauft ? 'steht' : euro(d.kosten) }));
    }));
  }

  function boxPunkt(platz) {
    const p = HAFEN.plaetze.find((x) => x.id === platz);
    if (!p?.lage?.['1']) return null;
    const w = W(p.lage['1'][0], p.lage['1'][1]);
    return { x: w.x, y: 0.9, z: w.z };
  }
  function stegEnde() {
    const l = berechneLage();
    const s = st();
    if (!l || !s?.modules?.anfang) return null;
    const bis = Math.max(l.s0 + 0.5, R.stegReichweite(s.modules.anfang.planken, l.s0, l.sBox, (k) => R.plankenBis(k, s)));
    const p = punktAuf(l.pts, bis), w = W(p.x, p.y);
    return { x: w.x, y: 0.9, z: w.z };
  }
  function muenzOrt(mu) {
    const l = lage;
    if (!l) return null;
    if (mu.wo?.art === 'verleih') { const h = l.ruderHeim[mu.wo.boot] ?? l.ruderHeim[0]; return { x: h.x, y: 0.6, z: h.z }; }
    const k = l.kanuPlatz[mu.wo?.poller ?? 0] ?? l.kanuPlatz[0];
    return { x: k.x, y: 0.6, z: k.z };
  }

  // Texte der Schilder (ändern sich selten, darum nicht in jedem Bild)
  let schildSig = '';
  function zeichne() {
    const s = st();
    if (!s) return;
    document.body.classList.toggle('hm-stufe0', R.aktiv(s));
    if (!R.aktiv(s)) {
      for (const k of [stegKnopf, gastKnopf, wagenKnopf, stegZeiger, gastZeiger, fahneSteg, fahneGast, fahnePoller]) k.hidden = true;
      laden.hidden = true;
      document.body.classList.remove('hm-af-laden-auf');
      for (const b of muenzKnoepfe.values()) b.remove();
      muenzKnoepfe.clear();
      return;
    }
    bedarfSetzen();
    const a = s.modules.anfang;
    const k = R.naechsterKauf(s);
    const sig = JSON.stringify([k, s.money >= (k?.kosten ?? 0), a.verleih.gast?.nr, a.muenzen.map((m) => m.nr), R.dinge(s).map((d) => d.geht + '' + d.gekauft)]);
    if (sig === schildSig) return;
    schildSig = sig;
    if (k) {
      const bis = R.plankenBis(a.boxen.length, s);
      const vorher = a.boxen.length ? R.plankenBis(a.boxen.length - 1, s) : 0;
      // replaceChildren schreibt null als Text ("Box 12 €null", s01 F2): leere Teile vorher herausnehmen
      kinder(stegKnopf, bild(k.art === 'planke' ? 'bauen' : 'holzboot', 20),
        k.art === 'planke' ? `Planke ${euro(k.kosten)}` : `Box ${euro(k.kosten)}`,
        k.art === 'planke' ? el('small', { text: ` ${a.planken - vorher}/${bis - vorher}` }) : null);
      stegKnopf.classList.toggle('knapp', s.money < k.kosten);
      stegKnopf.setAttribute('aria-label', k.art === 'planke'
        ? `Planke legen für ${euro(k.kosten)}, ${bis - a.planken} bis zur nächsten Box`
        : `Box ${k.platz} bauen für ${euro(k.kosten)}`);
    }
    kinder(gastKnopf, bild('holzboot', 20), `Rudern? ${euro(R.A().verleih.preis)}`);
    gastKnopf.setAttribute('aria-label', `Ruderboot verleihen, ${euro(R.A().verleih.preis)} je Runde`);
    kinder(wagenKnopf, bild('rettungsring', 16), 'Kaufen');
    // Alles gekauft: kein Schild "Kaufen" mehr (keine toten Knöpfe, s01 F9); der Tick blendet es dann aus
    const offen = R.dinge(s).filter((d) => !d.gekauft);
    wagenKnopf.dataset.leer = offen.length ? '' : '1';
    if (!offen.length && !laden.hidden) ladenUmschalten(false);
    if (!laden.hidden) zeichneLaden();
    // Münzen
    const da = new Set(a.muenzen.map((m) => m.nr));
    for (const [nr, b] of muenzKnoepfe) if (!da.has(nr)) { b.remove(); muenzKnoepfe.delete(nr); }
    for (const m of a.muenzen) {
      if (muenzKnoepfe.has(m.nr)) continue;
      const b = el('button', { type: 'button', class: 'hm-af muenze', 'data-af': 'muenze', 'data-nr': String(m.nr), hidden: true,
        'aria-label': `Münze einstreichen, ${euro(m.betrag)}`, onclick: () => muenze(m.nr) }, bild('muenze', 18), `+${euro(m.betrag)}`);
      ebene.append(b);
      muenzKnoepfe.set(m.nr, b);
    }
  }

  // ---------------------------------------------------------------- Ziel fürs Zielbrett
  function zielDaten() {
    const s = st();
    if (!R.aktiv(s)) return null;
    const z = R.ziel(s);
    const zeilen = [
      { name: 'Planken', ist: Math.min(z.planken, z.plankenSoll), soll: z.plankenSoll, text: `${z.planken} von ${z.plankenSoll}` },
      { name: 'Boxen', ist: z.boxen, soll: z.boxenSoll, text: `${z.boxen} von ${z.boxenSoll}` },
      { name: 'Gäste an den Boxen', ist: z.gaeste, soll: z.gaesteSoll, text: `${z.gaeste} von ${z.gaesteSoll}` },
    ];
    return {
      titel: 'Stufe 0',
      kopf: 'Ein Poller am Strand: Bau den ersten Steg',
      zeilen, fertig: z.fertig,
      aktion: { text: 'Zum Steg', tun: () => { const p = stegEnde(); if (p) game.camera?.flyTo?.(p.x, p.z, 60); } },
    };
  }

  // ---------------------------------------------------------------- Gruß beim ersten Start
  // W2-19 (cozy A1/B2/I8, hoch A1, s01 F1/F15, zr B4, pc C1, einstieg B7): Die Karte liegt am Rand statt über den
  // Schildern (oben unter der Statuszeile, Handy quer rechts), "Los geht's" ist immer zu sehen, die Zeit steht, bis
  // man loslegt, Enter, Esc und Leertaste schließen sie, ebenso ein Tipp daneben oder auf ein Schild. Solange sie
  // steht, warten alle anderen Meldungen (ui/meldungen.js zählt .hm-af-gruss wie die Feier).
  const losKnopf = el('button', { type: 'button', 'data-af': 'los', onclick: () => grussZu() }, 'Los geht’s');
  const gruss = el('div', { class: 'hm-af-gruss', hidden: true, role: 'dialog', 'aria-label': 'Stufe 0: Ein Poller am Strand' },
    el('div', { class: 'text' },
      el('div', { class: 'ober', text: 'Stufe 0' }),
      el('div', { class: 'titel', text: 'Ein Poller am Strand' }),
      el('p', { text: 'Noch gibt es hier nur einen Poller, ein Ruderboot und eine Blechdose. Die Schilder im Hafen zeigen, was geht: Ruderboot verleihen, Planke für Planke einen Steg legen, jede Box selbst kaufen. Dann kommen die ersten Gäste.' })),
    el('div', { class: 'knoepfe' }, el('span', { class: 'klein', text: 'Die Zeit steht, bis du loslegst.' }), losKnopf));
  ebene.append(gruss);
  let grussPause = false;   // hat die Begrüßung die Zeit angehalten?
  const grussOffen = () => !gruss.hidden;
  function grussZu() {
    if (gruss.hidden) return;
    gruss.hidden = true;
    const a = st()?.modules?.anfang;
    if (a) a.gegruesst = true;
    // Nur weiterlaufen lassen, wenn wir angehalten haben und der Spieler nicht inzwischen selbst etwas gedrückt hat
    if (grussPause && game.paused) game.setPaused?.(false);
    grussPause = false;
    game.emit('meldungen:wechsel', {});
    baldSichern();
  }
  // Freie Fläche: oben zwischen Statuszeile/Zielbrett und Zeitsteuerung; Handy quer rechts neben dem Hafen
  function grussLegen() {
    if (gruss.hidden) return null;
    const h = ebene.getBoundingClientRect();
    const W = h.width, H = h.height;
    if (!(W > 0 && H > 0)) return null;
    const quer = W > H && H < 560;
    // Quer rechts neben Statuszeile und Zielbrett (die enden bei rund 290 px), sonst mittig
    const breite = quer ? Math.max(260, Math.min(360, W - 300)) : Math.min(360, W - 24);
    const x = quer ? W - breite - 12 : Math.round((W - breite) / 2);
    const rechtecke = (sel) => [...document.querySelectorAll(sel)].filter((e) => !e.hidden && e.offsetParent !== null)
      .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.right - h.left > x - 4 && r.left - h.left < x + breite + 4);
    const oben = Math.max(8, ...rechtecke('#hud-top .hm-status, #hud-top .hm-werkzeuge, #hud-top button, #hm-zielbrett, #hm-seite > *').map((r) => r.bottom - h.top + 8));
    const unten = Math.min(H - 8, ...rechtecke('#hm-zeit, #btn-collect, #btn-build').map((r) => r.top - h.top - 8));
    gruss.classList.toggle('eng', unten - oben < 260);
    gruss.style.left = `${x}px`;
    gruss.style.top = `${Math.round(oben)}px`;
    gruss.style.maxHeight = `${Math.max(120, Math.round(unten - oben))}px`;
    gruss.style.transform = 'none';
    gruss.style.width = `${breite}px`;
    const r = gruss.getBoundingClientRect();
    // Freie Fläche für den Strand: links neben der Karte (quer) oder darunter
    return quer
      ? { x: Math.max(0, r.left - h.left) / 2, y: (oben + H) / 2, W, H }
      : { x: W / 2, y: (r.bottom - h.top + Math.min(H, unten + 8)) / 2, W, H };
  }
  function grussZeigen() {
    const a = st()?.modules?.anfang;
    if (!a || !a.an || a.gegruesst || a.planken > 0 || /[?&]stufe0gruss=aus\b/.test(location.search)) return;
    if (document.body.classList.contains('hm-ueberblick')) return;   // kommt mit 'ueberblick:ende' wieder
    gruss.hidden = false;
    if (!game.paused) { game.setPaused?.(true); grussPause = !!game.paused; }
    game.emit('meldungen:wechsel', {});
    const frei = grussLegen();
    // Kamera an den Strand: die Startansicht zeigt den ganzen späteren Hafen, Poller und Dose wären winzig.
    // Der Strand kommt in die Mitte der freien Fläche, nicht unter die Karte.
    const l = berechneLage();
    const hoch = (game.camera?.aspect ?? 1.6) < 1;
    const breite = hoch ? 24 : 45;
    if (l) {
      const e = punktAuf(l.pts, l.s0 + 2), ew = W(e.x, e.y);
      const dinge = [l.wagen, l.poller[0], l.ruderHeim[0], ew];
      const mitte = { x: dinge.reduce((n, p) => n + p.x, 0) / dinge.length, z: dinge.reduce((n, p) => n + p.z, 0) / dinge.length };
      let ziel = mitte;
      const cam = game.camera;
      if (frei && cam?.screenToWorld && cam.viewWidth > 0) {
        const a0 = cam.screenToWorld(frei.W / 2, frei.H / 2), a1 = cam.screenToWorld(frei.x, frei.y);
        if (a0 && a1) {
          const k = breite / cam.viewWidth;
          ziel = { x: mitte.x + (a0.x - a1.x) * k, z: mitte.z + (a0.z - a1.z) * k };
        }
      }
      cam?.flyTo?.(ziel.x, ziel.z, breite);
    }
    // Fokus für Tastatur (PC); am Handy nicht, sonst steht ein Fokusrahmen um den Knopf
    if (globalThis.matchMedia?.('(pointer: fine)')?.matches) { try { losKnopf.focus({ preventScroll: true }); } catch { /* ohne Fokus */ } }
  }
  // Tasten: Enter, Esc und Leertaste schließen die Begrüßung (vor allen anderen Tastenkürzeln)
  document.addEventListener('keydown', (e) => {
    if (gruss.hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      e.stopImmediatePropagation();
      grussZu();
    }
  }, true);
  // Ein Tipp auf ein Schild schließt die Begrüßung und tut, was das Schild sagt
  ebene.addEventListener('pointerdown', (e) => { if (!gruss.hidden && e.target?.closest?.('.hm-af, .hm-af-zeiger')) grussZu(); }, true);
  window.addEventListener('resize', () => { if (!gruss.hidden) grussLegen(); });

  // ---------------------------------------------------------------- Ereignisse
  game.on('sim:anfangKanu', (e) => { if (lage) neuesKanu(e.nr, e.modell, e.poller); });
  game.on('sim:anfangKanuWeg', (e) => { const k = kanus.get(e.nr); if (k && k.geht == null) k.geht = 0; zeichne(); });
  game.on('sim:anfangZurueck', () => { zeichne(); });
  game.on('sim:anfangVerleihGast', () => zeichne());
  game.on('sim:anfangVerleihWeg', () => zeichne());
  const hinweisFertig = (k) => { const a = st()?.modules?.anfang; if (a) (a.hinweise ||= {})[k] = true; };
  game.on('sim:anfangRunde', () => hinweisFertig('verleih'));
  game.on('sim:anfangMuenze', (e) => {
    if (e.quelle === 'strand') hinweisFertig('kanu');
    zeichne();
    if (!e.hand && e.quelle) {
      const p = muenzOrt({ wo: e.wo });
      if (p) flug(p, `+${euro(e.betrag)}`);
    }
  });
  game.on('sim:anfangDing', () => sichtbarkeit());
  game.on('sim:stageUp', (e) => {
    if (!e?.anfang) return;
    for (const k of kanus.values()) if (k.geht == null) k.geht = 0;
    grussZu();
    zeichne();
    sichtbarkeit();
    // Jetzt erst die Bauplätze der Dienste zeigen (render/services.js blendet sie in Stufe 0 aus)
    game.services?.neuZeichnen?.();
    kasseAbgleichen();
    baldSichern();
  });
  game.on('sim:dayStart', () => { zeichne(); sichtbarkeit(); });
  game.on('sim:built', () => sichtbarkeit());
  game.on('services:gebaut', (e) => { if (e?.id === 'bootsverleih') setTimeout(() => sichtbarkeit(), 0); });
  game.on('stege', () => { const alt = lageSig; berechneLage(); if (lageSig !== alt) baueTeile(); });
  game.on('region', () => setTimeout(() => { lage = null; lageSig = ''; baueTeile(); }, 0));
  game.on('ueberblick:ende', () => setTimeout(grussZeigen, 400));
  try { game.landscape?.beiNeubau?.(() => { lage = null; lageSig = ''; baueTeile(); }); } catch { /* ohne Landschaft */ }
  // Antippen ins Leere schließt den Laden
  game.on('tap', () => {
    if (!laden.hidden) ladenUmschalten(false);
    grussZu();   // Tipp neben die Begrüßung schließt sie
  });

  // Münzen auch per Strich (W2-19, anlegen C7): wie ab Stufe 1 mit einem Strich über mehrere Münzen. Wer den Finger
  // oder die gedrückte Maus über eine Münze zieht, streicht sie ein; Antippen geht weiter.
  let strich = null;   // Zeiger-id, solange gedrückt
  window.addEventListener('pointerdown', (e) => { strich = aktiv() && muenzKnoepfe.size ? e.pointerId : null; }, true);
  const strichEnde = (e) => { if (e.pointerId === strich) strich = null; };
  window.addEventListener('pointerup', strichEnde, true);
  window.addEventListener('pointercancel', strichEnde, true);
  window.addEventListener('pointermove', (e) => {
    if (strich == null || e.pointerId !== strich || !muenzKnoepfe.size) return;
    const t = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.hm-af.muenze');
    if (t && !t.hidden && t.dataset.nr) muenze(Number(t.dataset.nr));
  }, { capture: true, passive: true });

  function ladeKanus() {
    for (const k of kanus.values()) gruppe.remove(k.obj);
    kanus.clear();
    for (const b of st()?.modules?.anfang?.strand?.boote ?? []) neuesKanu(b.nr, b.modell, b.poller, true);
  }

  /**
   * Laden am Bollerwagen: am PC und Tablet über dem Wagen; Handy quer als Blatt am rechten Rand unter den Knöpfen,
   * Handy hochkant als Blatt von unten über der Zeitsteuerung (W2-19, hoch B6: lag quer unter Zeit und Statuszeile).
   */
  function ladenLegen(l) {
    const W = rr?.width ?? 400, H = rr?.height ?? 600;
    const quer = W > H && H < 560;
    const hoch = W < H && W < 560;
    const w = laden.offsetWidth || 240;
    laden.style.maxHeight = '';
    if (quer) {
      laden.style.left = `${Math.round(W - w - 12)}px`;
      laden.style.top = `${Math.round(rahmen.o - 16)}px`;
      laden.style.maxHeight = `${Math.round(H - rahmen.o + 16 - 8)}px`;
      return;
    }
    if (hoch) {
      const unten = rahmen.u + 24;   // Oberkante der Zeitsteuerung
      const hh = Math.min(laden.offsetHeight || 220, unten - rahmen.o);
      laden.style.left = `${Math.round((W - w) / 2)}px`;
      laden.style.top = `${Math.round(unten - 8 - hh)}px`;
      laden.style.maxHeight = `${Math.round(unten - 8 - (rahmen.o - 16))}px`;
      return;
    }
    const sp = aufSchirm(l.wagen.x, boden(l.wagen.x, l.wagen.z) + 2.6, l.wagen.z);
    if (!sp) return;
    const hh = laden.offsetHeight || 200;
    const x = Math.max(8, Math.min(W - w - 8, sp.x - w / 2));
    const y = Math.max(rahmen.o - 16, Math.min(H - hh - 8, sp.y - hh - 44));
    laden.style.left = `${Math.round(x)}px`;
    laden.style.top = `${Math.round(y)}px`;
  }

  // ---------------------------------------------------------------- Jedes Bild
  let pruefT = 0;
  game.onTick((dt) => {
    const s = st();
    if (!s?.modules?.anfang) { if (gruppe.visible) gruppe.visible = false; return; }
    if (!teile.wagen) { baueTeile(); ladeKanus(); zeichne(); }
    const jetzt = performance.now() / 1000;
    rc = null; rr = null;
    if (performance.now() - pruefT > ZWISCHEN_MS) { pruefT = performance.now(); zeichne(); rahmenMessen(); if (!gruss.hidden) grussLegen(); }
    if (umzug) umzugSchritt(dt, jetzt);
    else for (let b = 0; b < teile.ruder.length; b++) if (teile.ruder[b].visible) ruderStellen(b, jetzt);
    wagenSchritt(dt);
    for (const [nr, k] of [...kanus]) if (kanuStellen(k, dt, jetzt) === 'weg') kanus.delete(nr);
    // Gast am Bollerwagen
    const a = s.modules.anfang;
    const l = lage;
    if (teile.gast && l) {
      teile.gast.visible = R.aktiv(s) && !!a.verleih.gast;
      if (teile.gast.visible) {
        const p = { x: l.wagen.x + l.ins.x * 1.2 + l.quer.x * l.seite * 3.2, z: l.wagen.z + l.ins.z * 1.2 + l.quer.z * l.seite * 3.2 };
        aufBoden(teile.gast, p);
        teile.gast.position.y += Math.abs(Math.sin(jetzt * 3)) * 0.08;
      }
    }
    if (teile.laterne?.visible) {
      const licht = teile.laterne.getObjectByName('licht');
      if (licht) licht.material.color.set(document.body.dataset.phase === 'abend' ? '#ffd56a' : '#fff3c8');
    }
    if (!R.aktiv(s) || !l) return;
    // Schilder an ihre Stelle
    const k = R.naechsterKauf(s);
    belegt.length = 0;
    zeigerBelegt.length = 0;
    const gastP = teile.gast?.visible ? { x: teile.gast.position.x, y: teile.gast.position.y, z: teile.gast.position.z } : null;
    const h = a.hinweise ?? {};
    const neu = (a.boxen?.length ?? 0) === 0;   // Fähnchen nur am Anfang (alte Stände mit Fortschritt ohne)
    setze(stegKnopf, k ? (k.art === 'box' ? boxPunkt(k.platz) : stegEnde()) : null, 1.6, stegZeiger);
    fahneUeber(fahneSteg, stegKnopf, neu && a.planken === 0);
    setze(gastKnopf, gastP, 3.2, gastZeiger);
    fahneUeber(fahneGast, gastKnopf, neu && !h.verleih);
    setze(wagenKnopf, wagenKnopf.dataset.leer === '1' ? null : { x: l.wagen.x, y: boden(l.wagen.x, l.wagen.z), z: l.wagen.z }, 2.6);
    const pol = l.poller[0];
    setze(fahnePoller, neu && !h.kanu ? { x: pol.x, y: boden(pol.x, pol.z), z: pol.z } : null, 1.4);
    if (!laden.hidden) ladenLegen(l);
    // Münzen über Ruderboot und Kanu
    for (const m of a.muenzen) {
      const b = muenzKnoepfe.get(m.nr);
      if (!b) continue;
      const ort = muenzOrt(m);
      // zwei Münzen am selben Ort stehen leicht versetzt
      const gleiche = a.muenzen.filter((x) => x.wo?.art === m.wo?.art && (x.wo?.boot ?? x.wo?.poller) === (m.wo?.boot ?? m.wo?.poller));
      const i = gleiche.indexOf(m);
      setze(b, ort ? { ...ort, y: ort.y + i * 0.9 } : null, 1.4);
    }
  });

  // ---------------------------------------------------------------- Schnittstelle
  const schnitt = {
    aktiv,
    stegBis,
    zielDaten,
    einstiegWartet: () => aktiv() && (st().modules.anfang.boxen?.length ?? 0) === 0,
    kaufen, verleihen, muenze, ding,
    grussOffen, grussZu,
    naechsterKauf: () => R.naechsterKauf(st()),
    ziel: () => (st()?.modules?.anfang ? R.ziel(st()) : null),
    lage: () => {
      const l = berechneLage();
      if (!l) return null;
      return { poller: l.poller[0], wagen: l.wagen, ruderboote: l.ruderHeim, stegEnde: stegEnde(), s0: l.s0, sBox: l.sBox };
    },
  };
  game.anfang = schnitt;
  // Kasse (P97, render/kasse.js): in Stufe 0 steht sie als Blechdose auf dem Bollerwagen. Nur solange Stufe 0
  // läuft, danach (und in jedem anderen Spiel) sucht die Kasse ihren Ort wieder selbst (Bude, Büro, Stegwurzel).
  let kasseBeiUns = null;
  function kasseAbgleichen() {
    const k = game.kasse;
    if (!k?.setzeOrt) return;
    const an = aktiv();
    if (an === kasseBeiUns) return;
    kasseBeiUns = an;
    try {
      k.setzeOrt(an ? () => {
        const w = teile.wagen;
        const d = w?.getObjectByName('blechdose');
        if (!d) return null;
        const p = d.getWorldPosition(new THREE.Vector3());
        return { x: p.x, y: p.y - 0.12, z: p.z, gebaeude: null };
      } : null);
    } catch { /* ohne Kasse */ }
  }
  baueTeile();
  ladeKanus();
  zeichne();
  kasseAbgleichen();
  // Neues Spiel: Stege sofort ohne Planken zeichnen (render/stege.js fragt game.anfang)
  game.emit('build', { id: 'anfang', level: 0 });
  // Bauplätze der Dienste (render/services.js) erst nach Stufe 0
  if (aktiv()) game.services?.neuZeichnen?.();
  // Zielbrett und Oberfläche neu (das Modul ist erst nach dem Laden der Regeln bereit)
  game.emit('sim:change', { reason: 'anfang' });
  game.on('ready', () => { if (aktiv()) game.services?.neuZeichnen?.(); });
  if (!document.body.classList.contains('hm-ueberblick')) setTimeout(grussZeigen, 600);
  return schnitt;
}

export default init;
