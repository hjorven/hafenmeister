// Detailstufen und Sammelzeichnen für Boote und große Schiffe (Paket P68, docs/leistung-boote.md).
//
// Ein großer Hafen hat über hundert Boote, jedes aus 20 bis 30 Teilen. Einzeln gezeichnet kostet
// das am Handy rund 900 Zeichenaufrufe. Dieses Modul teilt die Boote nach ihrer Größe auf dem
// Bildschirm in drei Stufen:
//
//   nah     volles Modell, wie bisher (boat-anim.js schaukelt es Bild für Bild)
//   mittel  ein ruhig liegendes Boot wird zu einem einzigen Netz gebacken (alle sichtbaren Teile,
//           mit Bändchen, Signalflaggen und Fendern). Boote mit gleichem Netz (gleiches Modell,
//           gleiche Farbe, gleicher Zustand) werden gemeinsam in einem Aufruf gezeichnet.
//   fern    ein farbiger Block (Rumpf, Deck, Aufbau, Mast) für alle fernen liegenden Boote in einem Aufruf
//
// Gesammelte Boote schaukeln im Shader, mit genau der Formel aus boat-anim.js (apply, Zweig ohne
// Wasserhöhe). Darum springt nichts, wenn ein Boot zwischen den Stufen wechselt. Während es
// gesammelt ist, rechnet boat-anim.js für dieses Boot nichts (BoatAnim.lodRuht).
//
// Fahrende Boote sind nah echte Modelle; in mittlerer und ferner Stufe zeichnen sie ein Fahrbild
// (ein gebackenes Netz je Art als Kind des Modells, fern ohne Kleinteile, siehe fahrbild()).
// Große Schiffe (XL, XXL, Besuchsschiffe der Services) zeigen schon in mittlerer Entfernung
// keine Kleinteile mehr.
//
// Verstecken geht über Ebenen (layers), nie über .visible: andere Module schalten Teile weiter
// sichtbar oder unsichtbar, ohne dass sich beides stört. Antippen bleibt möglich: ein unsichtbarer
// Treffkasten im Boot (Material unsichtbar, nur für den Strahl) ist dann aktiv.
//
// Speicher (W2-06): leere Sammelnetze werden nach LEER_WEG Sekunden aus der Szene genommen und
// freigegeben. Ebbe und Flut backen nichts neu: der Shader hebt die Boote mit uPegel, Leinen und
// Treffkasten werden nur verschoben. Neues Backen hat ein Zeitbudget je Durchgang (BACK_MS), damit
// bei 8x und nach dem Laden kein Bild hängt; was nicht mehr passt, bleibt bis zum nächsten Durchgang
// ein echtes Modell (sieht gleich aus).
//
// Abschalten zum Vergleichen: ?lod=aus in der Adresse oder game.bootLod.an = false.
// Zahlen für Tests: game.bootLod.stand() -> { nah, mittel, fern, gesammelt, sammlungen, aufrufe }.
import * as THREE from 'three';
import { SIZES } from './boat-anim.js';

const AUS = 31;                         // Ebene, die keine Kamera zeigt
const TAU = Math.PI * 2;
const GROESSEN = ['S', 'M', 'L', 'XL', 'XXL'];

// Schwellen: Länge des Boots in Bildpunkten, gerechnet als CSS-Pixel mal Pixeldichte, die Dichte aber
// höchstens DICHTE_MAX. So entscheidet die Größe auf dem Bildschirm, nicht die Pixelzahl: ein Retina-Mac
// oder 4K-Bildschirm (Dichte 2) zeichnet nicht fast alle Boote voll (Welle 1, leistung B3). Handy
// (Dichte 1,5) und PC (Dichte 1) bleiben wie in P68 gemessen.
export const SCHWELLEN = { mittel: 64, fern: 20, rand: 0.12 };
export const DICHTE_MAX = 1.5;
// Leere Sammelnetze nach so vielen Sekunden (echte Zeit) ohne Boot freigeben
const LEER_WEG = 4;
// Höchstens so viele Millisekunden je Durchgang für neues Backen (sammeln, Fahrbild). Ein Durchgang kommt
// etwa fünfmal je Sekunde; 25 ms halten jedes Bild weit unter 100 ms und sammeln einen vollen Hafen
// nach dem Laden trotzdem in wenigen Sekunden.
const BACK_MS = 25;
// Kleinteile: Teile, deren Umkreis kleiner ist als dieser Anteil der Schiffslänge
const KLEIN = { mittel: 0.025, fern: 0.06 };

const _inv = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _col = new THREE.Color();

// ------------------------------------------------------------------------------------------
// Shader: Schaukeln wie boat-anim.js

const SCHAUKEL_GLSL = /* glsl */`
attribute vec4 iLage;   // x, z, Kurs, Größe (0 S .. 4 XXL)
attribute vec4 iPh;     // Phasen wie BoatAnim.ph
attribute vec4 iAmp;    // heave, roll, pitch aus SIZES, Schutz (shelter)
uniform vec4 uWinkel[5];
uniform float uSway;
uniform float uSee;
uniform float uPegel;
vec3 hmSchaukeln(vec3 p) {
  vec4 w = uWinkel[int(iLage.w + 0.5)];
  float a = uSee * iAmp.w;
  float heave = iAmp.x * a * (sin(w.x + iPh.x) * 0.7 + sin(w.y + iPh.w) * 0.3);
  float roll = iAmp.y * a * sin(w.z + iPh.y);
  float pitch = iAmp.z * a * sin(w.w + iPh.z);
  float sx = sin(uSway + iPh.x) * 0.06 * iAmp.w;
  float cr = cos(roll), sr = sin(roll);
  p = vec3(p.x, cr * p.y - sr * p.z, sr * p.y + cr * p.z);
  float cp = cos(pitch), sp = sin(pitch);
  p = vec3(cp * p.x - sp * p.y, sp * p.x + cp * p.y, p.z);
  float ch = cos(iLage.z), sh = sin(iLage.z);
  p = vec3(ch * p.x + sh * p.z, p.y, -sh * p.x + ch * p.z);
  return p + vec3(iLage.x + ch * sx, heave + uPegel, iLage.y - sh * sx);
}
`;

// Block für ferne Boote: Teile 0 Bordwand, 1 Deck, 2 Aufbau, 3 Mast und Stagen (als Linien, immer
// ein Bildpunkt breit wie die Takelage der echten Modelle), 4 Licht (leuchtende Teile, z. B. Bändchen)
// Farben sind je 8 Bit in eine Zahl gepackt (r * 65536 + g * 256 + b), damit wenige Attribute reichen.
const BLOCK_GLSL = /* glsl */`
attribute float teil;
attribute vec4 iMass;     // Länge, Breite, Freibord, Masthöhe über Deck (Meter)
attribute vec4 iAuf;      // Aufbau: Mitte x, halbe Länge, halbe Breite, Höhe über Deck (Meter)
attribute vec4 iFarben;   // Bordwand, Deck, Aufbau, Mast (gepackt)
attribute vec4 iFarben2;  // Takelage, Licht (gepackt), Leuchtkraft des Lichts, Lage des Masts x (Meter)
attribute vec3 iLicht;    // Lage des Lichts im Boot (Meter)
varying vec3 vHmLeucht;
vec3 hmFarbe(float f) {
  float r = floor(f / 65536.0);
  float g = floor((f - r * 65536.0) / 256.0);
  float b = f - r * 65536.0 - g * 256.0;
  return vec3(r, g, b) / 255.0;
}
vec3 hmBlock(vec3 p) {
  if (teil < 1.5) { p.x *= iMass.x; p.z *= iMass.y; p.y *= iMass.z; }
  else if (teil < 2.5) { p.x = iAuf.x + p.x * iAuf.y * 2.0; p.z *= iAuf.z * 2.0; p.y = iMass.z + p.y * iAuf.w; }
  else if (teil < 3.5) {
    // Linienenden: 0 Mastfuß, 1 und 6 Topp, 2 Bug, 3 Heck
    float k = p.x;
    vec3 q = vec3(iFarben2.w, iMass.z, 0.0);
    if ((k > 0.5 && k < 1.5) || k > 5.5) q.y = iMass.z + iMass.w;
    else if (k > 1.5 && k < 2.5) q = vec3(iMass.x * 0.47, iMass.z, 0.0);
    else if (k > 2.5 && k < 3.5) q = vec3(-iMass.x * 0.47, iMass.z, 0.0);
    p = q;
  }
  else { p = iLicht + p * (iFarben2.z > 0.0 ? 0.45 : 0.0); }
  return p;
}
vec3 hmBlockFarbe() {
  vHmLeucht = vec3(0.0);
  if (teil < 0.5) return hmFarbe(iFarben.x);
  if (teil < 1.5) return hmFarbe(iFarben.y);
  if (teil < 2.5) return hmFarbe(iFarben.z);
  if (teil < 3.5) return position.x < 1.5 ? hmFarbe(iFarben.w) : hmFarbe(iFarben2.x);
  vec3 c = hmFarbe(iFarben2.y);
  vHmLeucht = c * iFarben2.z;
  return c;
}
`;

function uniformsNeu() {
  return {
    uWinkel: { value: GROESSEN.map(() => new THREE.Vector4()) },
    uSway: { value: 0 },
    uSee: { value: 0 },
    uPegel: { value: 0 },
  };
}

function patchen(material, U, block = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, U);
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', `${SCHAUKEL_GLSL}${block ? BLOCK_GLSL : ''}\nvoid main() {`)
      .replace('#include <begin_vertex>', block
        ? 'vec3 transformed = hmSchaukeln(hmBlock(vec3(position)));'
        : 'vec3 transformed = hmSchaukeln(vec3(position));');
    if (block) {
      shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>',
        '#ifdef USE_COLOR\n vColor = vec4(hmBlockFarbe(), 1.0);\n#endif');
      if (material.isMeshLambertMaterial) {
        shader.fragmentShader = shader.fragmentShader
          .replace('void main() {', 'varying vec3 vHmLeucht;\nvoid main() {')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vHmLeucht;');
      }
    } else if (material.isMeshLambertMaterial) {
      shader.vertexShader = shader.vertexShader
        .replace('void main() {', 'attribute vec3 emissiv;\nvarying vec3 vEmissiv;\nvoid main() {\n vEmissiv = emissiv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'varying vec3 vEmissiv;\nvoid main() {')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vEmissiv;');
    }
  };
  material.customProgramCacheKey = () => `hm-boot-lod-${block ? 'block-' : ''}${material.type}`;
  return material;
}

// Lambert mit Leuchtfarbe je Ecke (Attribut emissiv), ohne Schaukeln: für das Fahrbild
function leuchtend(material) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 emissiv;\nvarying vec3 vEmissiv;\nvoid main() {\n vEmissiv = emissiv;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'varying vec3 vEmissiv;\nvoid main() {')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vEmissiv;');
  };
  material.customProgramCacheKey = () => 'hm-boot-lod-fahrbild';
  return material;
}

// ------------------------------------------------------------------------------------------
// Netze backen

function sichtbarIn(o, wurzel) {
  for (let p = o; p && p !== wurzel; p = p.parent) if (p.visible === false) return false;
  return true;
}

// Welche Art Sammelnetz passt zu diesem Teil? null = bleibt einzeln (durchsichtig, Textur, Punkte ...)
function artVon(o) {
  const m = o.material;
  if (!m || Array.isArray(m) || m.visible === false || m.transparent || m.map || m.alphaMap || (m.opacity ?? 1) < 1) return null;
  if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.morphTargetInfluences) {
    if (m.isMeshLambertMaterial) return 'licht';
    if (m.isMeshBasicMaterial) return 'basis';
    return null;
  }
  if (o.isLineSegments && m.isLineBasicMaterial) return 'linie';
  return null;
}

// Liefert Arrays je Art im Modellraum, die gebackenen Teile und eine Prüfsumme je Art
// weg(o): true für Teile, die nicht mitgebacken werden (Kleinteile ferner fahrender Boote)
// mitKey = false: keine Prüfsumme (das Fahrbild braucht keine, sie kostete bei 8x ein Drittel der Backzeit)
function backe(model, ausnahme, weg = null, mitKey = true) {
  model.updateMatrixWorld(true);
  _inv.copy(model.matrixWorld).invert();
  const roh = { licht: [], basis: [], linie: [] };
  const teile = [];
  model.traverse((o) => {
    if (o === model || o === ausnahme || o.userData.lodFahrbild || !(o.isMesh || o.isLine)) return;
    if (!sichtbarIn(o, model)) return;
    if (weg?.(o)) return;
    const art = artVon(o);
    if (!art || !o.geometry?.attributes?.position) return;
    roh[art].push(o);
    teile.push(o);
  });
  const netze = {};
  for (const art of Object.keys(roh)) {
    if (!roh[art].length) continue;
    const pos = [], col = [], emi = [];
    for (const o of roh[art]) {
      const g = o.geometry, m = o.material;
      const p = g.attributes.position, c = m.vertexColors ? g.attributes.color : null;
      _m.multiplyMatrices(_inv, o.matrixWorld);
      const idx = g.index;
      const n = idx ? idx.count : p.count;
      const em = art === 'licht' && m.emissive ? [m.emissive.r * (m.emissiveIntensity ?? 1), m.emissive.g * (m.emissiveIntensity ?? 1), m.emissive.b * (m.emissiveIntensity ?? 1)] : null;
      for (let k = 0; k < n; k++) {
        const i = idx ? idx.getX(k) : k;
        _v.fromBufferAttribute(p, i).applyMatrix4(_m);
        pos.push(_v.x, _v.y, _v.z);
        _col.copy(m.color ?? _col.setRGB(1, 1, 1));
        if (c) _col.multiply(new THREE.Color(c.getX(i), c.getY(i), c.getZ(i)));
        col.push(_col.r, _col.g, _col.b);
        if (art === 'licht') emi.push(em ? em[0] : 0, em ? em[1] : 0, em ? em[2] : 0);
      }
    }
    const netz = { art, pos: new Float32Array(pos), col: new Float32Array(col), emi: art === 'licht' ? new Float32Array(emi) : null };
    netz.key = mitKey ? `${art}:${pruefsumme(netz)}` : art;
    netze[art] = netz;
  }
  return { netze, teile };
}

function pruefsumme(netz) {
  let h = 2166136261 >>> 0;
  const add = (x) => { h ^= (x | 0); h = Math.imul(h, 16777619) >>> 0; };
  add(netz.pos.length);
  for (let i = 0; i < netz.pos.length; i++) add(Math.round(netz.pos[i] * 256));
  for (let i = 0; i < netz.col.length; i++) add(Math.round(netz.col[i] * 1023));
  if (netz.emi) for (let i = 0; i < netz.emi.length; i++) add(Math.round(netz.emi[i] * 1023));
  return h.toString(36);
}

// Farbe in 8 Bit je Kanal in eine Zahl packen (linear, wie die Farben im Shader)
function packen([r, g, b]) {
  const k = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  return k(r) * 65536 + k(g) * 256 + k(b);
}

// Fläche je Farbe sammeln; am Ende zählt die Farbe mit der größten Fläche (kein Mischton aus Teak und Weiß)
function farbtopf() {
  const m = new Map();
  return {
    add(r, g, b, fl) {
      const key = (Math.round(r * 24) << 12) | (Math.round(g * 24) << 6) | Math.round(b * 24);
      const e = m.get(key) ?? [0, 0, 0, 0];
      e[0] += r * fl; e[1] += g * fl; e[2] += b * fl; e[3] += fl;
      m.set(key, e);
    },
    farbe(ersatz) {
      let best = null;
      for (const e of m.values()) if (!best || e[3] > best[3]) best = e;
      return best ? [best[0] / best[3], best[1] / best[3], best[2] / best[3]] : ersatz;
    },
  };
}

// Farben und Maße für den fernen Block aus den gebackenen Netzen
function blockAus(netze, info) {
  const netz = netze.licht;
  const L = info.length, B = info.beam;
  const fb = Math.max(0.25, info.freeboard ?? L * 0.07);
  const seite = farbtopf(), deck = farbtopf(), aufbau = farbtopf(), mastF = farbtopf();
  let hoch = 0, hochX = 0;
  // Aufbau: Flächenschwerpunkt und Streuung der nach oben zeigenden Flächen über Deck
  let aw = 0, ax = 0, axx = 0, az = 0, ah = 0;
  // Leuchtende Teile (Bändchen, Lampen): Schwerpunkt und Farbe
  let lw = 0, lx = 0, ly = 0, lz = 0, lr = 0, lg = 0, lb = 0, le = 0;
  if (netz) {
    const p = netz.pos, c = netz.col, e = netz.emi;
    for (let i = 0; i + 8 < p.length; i += 9) {
      _a.set(p[i], p[i + 1], p[i + 2]); _b.set(p[i + 3], p[i + 4], p[i + 5]); _c.set(p[i + 6], p[i + 7], p[i + 8]);
      for (const q of [_a, _b, _c]) if (q.y > hoch) { hoch = q.y; hochX = q.x; }
      _n.subVectors(_b, _a).cross(_v.subVectors(_c, _a));
      const fl = _n.length() / 2;
      if (fl < 1e-6) continue;
      const ny = Math.abs(_n.y) / (fl * 2);
      const x = (_a.x + _b.x + _c.x) / 3, y = (_a.y + _b.y + _c.y) / 3, z = (_a.z + _b.z + _c.z) / 3;
      const r = (c[i] + c[i + 3] + c[i + 6]) / 3, g = (c[i + 1] + c[i + 4] + c[i + 7]) / 3, bl = (c[i + 2] + c[i + 5] + c[i + 8]) / 3;
      const em = e ? (e[i] + e[i + 1] + e[i + 2] + e[i + 3] + e[i + 4] + e[i + 5] + e[i + 6] + e[i + 7] + e[i + 8]) / 9 : 0;
      if (em > 0.02) {
        const w = fl + 0.05;
        lw += w; lx += x * w; ly += y * w; lz += z * w; lr += r * w; lg += g * w; lb += bl * w;
        le += em / Math.max(0.05, (r + g + bl) / 3) * w;
        continue;
      }
      if (ny < 0.45 && y < fb && y > -0.3) seite.add(r, g, bl, fl);
      else if (ny >= 0.6 && y <= fb + 0.2 && y > 0) deck.add(r, g, bl, fl);
      else if (ny >= 0.6 && y > fb + 0.2 && y < fb + Math.max(2.5, L * 0.15)) {
        aufbau.add(r, g, bl, fl);
        aw += fl; ax += x * fl; axx += x * x * fl; az += Math.abs(z) * fl; ah += (y - fb) * fl;
      }
      if (y > fb + 2.5) mastF.add(r, g, bl, fl);
    }
  }
  const fSeite = seite.farbe([0.85, 0.85, 0.85]);
  const fDeck = deck.farbe(fSeite);
  const fAufbau = aufbau.farbe(fDeck);
  const mast = info.kind === 'sail' && hoch > fb + 2 ? hoch - fb : 0;
  const fMast = mastF.farbe([0.8, 0.8, 0.78]);
  // Takelage: Farbe der gebackenen Linien, sonst wie die Linien der Modelle (#3d4450)
  let fTak = [0.047, 0.058, 0.081];
  const lin = netze.linie;
  if (lin?.col?.length) {
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < lin.col.length; i += 3) { r += lin.col[i]; g += lin.col[i + 1]; b += lin.col[i + 2]; }
    const n = lin.col.length / 3;
    fTak = [r / n, g / n, b / n];
  }
  // Aufbau nur, wenn er einen nennenswerten Teil der Decksfläche ausmacht
  let auf = [0, 0, 0, 0];
  if (aw > L * B * 0.04) {
    const mx = ax / aw;
    const sx = Math.sqrt(Math.max(0, axx / aw - mx * mx));
    auf = [mx, Math.min(L * 0.4, sx * 1.7), Math.min(B * 0.42, (az / aw) * 2), Math.min(ah / aw * 1.5, L * 0.2)];
  }
  const licht = lw > 0 ? [lx / lw, ly / lw, lz / lw] : [0, 0, 0];
  const lichtFarbe = lw > 0 ? [lr / lw, lg / lw, lb / lw] : [0, 0, 0];
  return {
    mass: [L, B, fb, mast],
    auf,
    farben: [packen(fSeite), packen(fDeck), packen(fAufbau), packen(fMast)],
    farben2: [packen(fTak), packen(lichtFarbe), lw > 0 ? Math.min(2, le / lw) : 0, mast ? hochX : 0],
    licht,
  };
}

function blockGeometrie() {
  const pos = [], teil = [];
  const quad = (a, b, c, d, t) => { for (const q of [a, b, c, a, c, d]) { pos.push(...q); teil.push(t); } };
  // Rumpf: Umriss mit spitzem Bug und schmalerem Heck, unten etwas schmaler
  const um = [[-0.5, -0.4], [-0.2, -0.5], [0.14, -0.5], [0.36, -0.3], [0.5, 0], [0.36, 0.3], [0.14, 0.5], [-0.2, 0.5], [-0.5, 0.4]];
  const oben = um.map(([x, z]) => [x, 1, z]);
  const unten = um.map(([x, z]) => [x * 0.94, -0.2, z * 0.75]);
  for (let i = 0; i < um.length; i++) {
    const j = (i + 1) % um.length;
    quad(unten[i], unten[j], oben[j], oben[i], 0);
  }
  for (let i = 1; i + 1 < um.length; i++) for (const q of [oben[0], oben[i], oben[i + 1]]) { pos.push(...q); teil.push(1); }
  // Aufbau: Kasten mit Mitte im Ursprung, Kanten 1 (Maße im Shader)
  const p = (x, y, z) => [x, y, z];
  const x0 = -0.5, x1 = 0.5, z0 = -0.5, z1 = 0.5;
  quad(p(x0, 0, z0), p(x1, 0, z0), p(x1, 1, z0), p(x0, 1, z0), 2);
  quad(p(x1, 0, z1), p(x0, 0, z1), p(x0, 1, z1), p(x1, 1, z1), 2);
  quad(p(x0, 0, z1), p(x0, 0, z0), p(x0, 1, z0), p(x0, 1, z1), 2);
  quad(p(x1, 0, z0), p(x1, 0, z1), p(x1, 1, z1), p(x1, 1, z0), 2);
  quad(p(x0, 1, z0), p(x1, 1, z0), p(x1, 1, z1), p(x0, 1, z1), 2);
  // Licht: kleiner Würfel um den Ursprung (Größe im Shader, 0 ohne Licht)
  const w = (x, y, z) => [x * 2 - 1, y * 2 - 1, z * 2 - 1];
  quad(w(0, 0, 0), w(1, 0, 0), w(1, 1, 0), w(0, 1, 0), 4);
  quad(w(1, 0, 1), w(0, 0, 1), w(0, 1, 1), w(1, 1, 1), 4);
  quad(w(0, 0, 1), w(0, 0, 0), w(0, 1, 0), w(0, 1, 1), 4);
  quad(w(1, 0, 0), w(1, 0, 1), w(1, 1, 1), w(1, 1, 0), 4);
  quad(w(0, 1, 0), w(1, 1, 0), w(1, 1, 1), w(0, 1, 1), 4);
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('teil', new THREE.Float32BufferAttribute(teil, 1));
  return g;
}

// Mast und Stagen ferner Segelboote als Linien (ein Bildpunkt breit wie die Takelage der echten Modelle)
function mastGeometrie() {
  const g = new THREE.InstancedBufferGeometry();
  const enden = [0, 1, 6, 2, 6, 3];
  g.setAttribute('position', new THREE.Float32BufferAttribute(enden.flatMap((k) => [k, 0, 0]), 3));
  g.setAttribute('teil', new THREE.Float32BufferAttribute(enden.map(() => 3), 1));
  return g;
}

// ------------------------------------------------------------------------------------------
// Sammlungen: ein Zeichenaufruf für alle Boote mit gleichem Netz

const INST = { iLage: 4, iPh: 4, iAmp: 4 };
const INST_BLOCK = { ...INST, iMass: 4, iAuf: 4, iFarben: 4, iFarben2: 4, iLicht: 3 };

class Sammlung {
  constructor(key, geometrie, material, art, felder, game, tiefe) {
    this.key = key;
    this.art = art;
    this.felder = felder;
    this.recs = [];
    this.cap = 0;
    this.geo = geometrie;
    this.geo.instanceCount = 0;
    this.obj = art === 'linie' || art === 'mast' ? new THREE.LineSegments(this.geo, material) : new THREE.Mesh(this.geo, material);
    this.obj.name = `boot-lod-${art}`;
    this.obj.frustumCulled = false;
    this.obj.matrixAutoUpdate = false;
    if (art === 'licht' || art === 'block') {
      this.obj.receiveShadow = true;
      this.obj.castShadow = true;
      this.obj.customDepthMaterial = tiefe;
    }
    this.raycastAus();
    this.platz(art === 'block' || art === 'mast' ? 64 : 4);
    game.scene.add(this.obj);
    this.schmutzig = false;
    this.leerSeit = null;      // echte Zeit (ms), seit der kein Boot mehr darin ist
  }
  entsorgen() {
    this.obj.parent?.remove(this.obj);
    this.geo.dispose();
    this.recs.length = 0;
  }
  raycastAus() { this.obj.raycast = () => {}; }
  platz(n) {
    if (n <= this.cap) return;
    const cap = Math.max(n, this.cap * 2, 4);
    for (const [name, k] of Object.entries(this.felder)) {
      const alt = this.geo.attributes[name];
      const neu = new THREE.InstancedBufferAttribute(new Float32Array(cap * k), k);
      neu.setUsage(THREE.DynamicDrawUsage);
      if (alt) neu.array.set(alt.array.subarray(0, Math.min(alt.array.length, cap * k)));
      this.geo.setAttribute(name, neu);
    }
    this.cap = cap;
    // Three.js merkt sich die größte Instanzzahl beim ersten Binden; nach dem Wachsen neu bestimmen lassen
    delete this.geo._maxInstanceCount;
  }
  rein(rec, daten) {
    this.platz(this.recs.length + 1);
    const i = this.recs.length;
    this.leerSeit = null;
    this.recs.push(rec);
    this.schreibe(i, daten);
    this.geo.instanceCount = this.recs.length;
    return i;
  }
  schreibe(i, daten) {
    for (const [name, k] of Object.entries(this.felder)) {
      const a = this.geo.attributes[name];
      a.array.set(daten[name], i * k);
      a.needsUpdate = true;
    }
  }
  raus(rec) {
    const i = this.recs.indexOf(rec);
    if (i < 0) return;
    const last = this.recs.length - 1;
    if (i !== last) {
      const r2 = this.recs[last];
      this.recs[i] = r2;
      for (const [name, k] of Object.entries(this.felder)) {
        const a = this.geo.attributes[name];
        a.array.copyWithin(i * k, last * k, last * k + k);
        a.needsUpdate = true;
      }
    }
    this.recs.pop();
    this.geo.instanceCount = this.recs.length;
    if (!this.recs.length) this.leerSeit = performance.now();
  }
}

// ------------------------------------------------------------------------------------------

export function init(game) {
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  let an = q?.get('lod') !== 'aus';
  const U = uniformsNeu();
  const mat = {
    licht: patchen(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), U),
    basis: patchen(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), U),
    linie: patchen(new THREE.LineBasicMaterial({ vertexColors: true }), U),
    block: patchen(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }), U, true),
    mast: patchen(new THREE.LineBasicMaterial({ vertexColors: true }), U, true),
  };
  // Fahrbild: fahrende Boote in der Ferne als ein Netz je Art, als Kind des Modells (bewegt sich mit ihm)
  const fahrMat = {
    licht: leuchtend(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide })),
    basis: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    linie: new THREE.LineBasicMaterial({ vertexColors: true }),
  };
  const tiefe = patchen(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U);
  const tiefeBlock = patchen(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), U, true);
  const sammlungen = new Map();      // key -> Sammlung
  let block = null;
  let masten = null;
  const recs = new Map();            // BoatAnim -> rec
  const gross = new Map();           // fremde große Schiffe (Besuche der Services): Gruppe -> rec
  // Gemeinsame Festmacher-Linie aller gesammelten Boote (Weltkoordinaten, steht still)
  let leinenNeu = false;
  let leinen = null;
  function leinenBauen() {
    leinenNeu = false;
    let n = 0;
    const zahl = (a) => (Number.isFinite(a.lineGeo.drawRange.count) ? a.lineGeo.drawRange.count : 0);
    for (const rec of recs.values()) if (rec.gesammelt && rec.leinen) n += zahl(rec.anim);
    if (!leinen) {
      const mat = [...recs.keys()].find((a) => a.lineObj)?.lineObj.material;
      if (!mat) return;
      leinen = new THREE.LineSegments(new THREE.BufferGeometry(), mat);
      leinen.name = 'boot-lod-leinen';
      leinen.frustumCulled = false;
      leinen.matrixAutoUpdate = false;
      leinen.raycast = () => {};
      game.scene.add(leinen);
    }
    const pos = new Float32Array(Math.max(3, n * 3));
    let k = 0;
    for (const rec of recs.values()) {
      if (!rec.gesammelt || !rec.leinen) continue;
      const g = rec.anim.lineGeo, c = zahl(rec.anim);
      pos.set(rec.anim.linePos.subarray(g.drawRange.start * 3, (g.drawRange.start + c) * 3), k);
      k += c * 3;
    }
    leinen.geometry.dispose();
    leinen.geometry = new THREE.BufferGeometry();
    leinen.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    leinen.geometry.setDrawRange(0, n);
  }

  const trefferMat = new THREE.MeshBasicMaterial({ visible: false });
  const trefferGeo = new THREE.BoxGeometry(1, 1, 1);

  function sammlungFuer(netz) {
    let s = sammlungen.get(netz.key);
    if (s) return s;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(netz.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(netz.col, 3));
    if (netz.emi) g.setAttribute('emissiv', new THREE.BufferAttribute(netz.emi, 3));
    s = new Sammlung(netz.key, g, mat[netz.art], netz.art, INST, game, tiefe);
    sammlungen.set(netz.key, s);
    return s;
  }
  // Leere Sammelnetze aus der Szene nehmen und freigeben (Welle 1, leistung B1 und A1). Block und Masten
  // bleiben: es gibt sie nur je einmal.
  function leereWeg(jetzt) {
    for (const [key, s] of sammlungen) {
      if (s.recs.length || s.leerSeit === null || jetzt - s.leerSeit < LEER_WEG * 1000) continue;
      s.entsorgen();
      sammlungen.delete(key);
    }
  }
  function blockSammlung() {
    block ||= new Sammlung('block', blockGeometrie(), mat.block, 'block', INST_BLOCK, game, tiefeBlock);
    return block;
  }
  function mastSammlung() {
    masten ||= new Sammlung('mast', mastGeometrie(), mat.mast, 'mast', INST_BLOCK, game, null);
    return masten;
  }

  // --- Ebenen ------------------------------------------------------------------------------
  function verstecke(rec, o) {
    if (rec.aus.has(o)) return;
    rec.aus.set(o, o.layers.mask);
    o.layers.set(AUS);
  }
  function zeigeAlle(rec) {
    for (const [o, mask] of rec.aus) o.layers.mask = mask;
    rec.aus.clear();
  }

  function treffer(rec) {
    const a = rec.anim;
    if (!a.model.userData.pick) return null;
    if (!rec.treffer) {
      const L = a.info.length, B = a.info.beam, fb = a.info.freeboard ?? 1;
      const h = new THREE.Mesh(trefferGeo, trefferMat);
      h.name = 'lod-treffer';
      h.scale.set(L, fb + 1.2, B);
      h.position.y = (fb + 1.2) / 2 - 0.3;
      h.layers.set(AUS);
      a.model.add(h);
      rec.treffer = h;
    }
    return rec.treffer;
  }
  function trefferAn(rec, ja) {
    const h = ja ? treffer(rec) : rec.treffer;
    if (h) { if (ja) h.layers.set(0); else h.layers.set(AUS); }
  }

  // --- Daten für den Shader ------------------------------------------------------------------
  function instanzDaten(rec) {
    const a = rec.anim;
    const gi = Math.max(0, GROESSEN.indexOf(a.info.size));
    const cfg = a.cfg;
    return {
      iLage: [a.x, a.z, a.heading, gi],
      iPh: a.ph.slice(0, 4),
      iAmp: [cfg.heave, cfg.roll, cfg.pitch, rec.schutz],
    };
  }

  // Darf das Boot gesammelt werden? Ruhig fest, Standard-Seegang seiner Größe, nicht an einer Boje
  function ruhig(a) {
    if (!a.moored || a.state !== 'moored' || a.task || a.tasks.length || a.bump > 0) return false;
    if (!a.berth || a.berth.kind === 'buoy') return false;
    if (a.sail !== a.sailTarget || a.fender !== a.fenderTarget || a.sail > 0.02) return false;
    for (const l of a.lines ?? []) if ((l.p ?? 1) < 1 || (l.straff ?? 1) < 1) return false;   // Leinen noch in der Luft oder lose (P96)
    if (a.model.visible === false || !a.model.parent || a.versteckt) return false;
    const s = SIZES[a.info.size];
    if (!s || a.cfg.period !== s.period || a.cfg.heave !== s.heave || a.cfg.roll !== s.roll || a.cfg.pitch !== s.pitch) return false;
    if (game.water?.heightAt) return false;
    return true;
  }

  // Kennung des sichtbaren Zustands: ändert sich etwas (Bändchen, Flagge, Fender), wird neu gebacken
  function kennung(model, ausnahme) {
    let h = 7;
    model.traverse((o) => {
      if (o === model || o === ausnahme || o.userData.lodFahrbild || !(o.isMesh || o.isLine)) return;
      const v = sichtbarIn(o, model) ? 1 : 0;
      h = (Math.imul(h, 31) + v + (o.material?.id ?? 0) * 3 + (o.geometry?.id ?? 0) * 7) | 0;
    });
    return h;
  }

  function sammeln(rec, stufe) {
    const a = rec.anim;
    rec.schutz = game.boatAnim?.schutz?.(a.x, a.z) ?? 1;
    const { netze, teile } = backe(a.model, rec.treffer);
    rec.sig = kennung(a.model, rec.treffer);
    rec.sigT = 0;
    rec.nachbacken = rec.spaeter ?? [];
    rec.spaeter = null;
    rec.netze = netze;
    rec.teile = teile;
    rec.blockDaten = blockAus(netze, a.info);
    a.lodPose = { berth: a.berth, x: a.x, z: a.z, heading: a.heading };
    rec.pegel = game.landscape?.pegel ?? 0;
    a.lodRuht = true;
    rec.gesammelt = true;
    rec.stufe = -1;
    stufeSetzen(rec, stufe);
  }

  // Sammlungsplätze und Ebenen nach der Stufe (mittel: eigenes Netz, fern: Block)
  function stufeSetzen(rec, stufe) {
    if (rec.stufe === stufe) return;
    austragen(rec);
    zeigeAlle(rec);
    rec.stufe = stufe;
    const a = rec.anim;
    const d = instanzDaten(rec);
    if (stufe === 2) {
      const bd = rec.blockDaten;
      const daten = { ...d, iMass: bd.mass, iAuf: bd.auf, iFarben: bd.farben, iFarben2: bd.farben2, iLicht: bd.licht };
      const b = blockSammlung();
      b.rein(rec, daten);
      rec.in = [b];
      if (bd.mass[3] > 0) { const m = mastSammlung(); m.rein(rec, daten); rec.in.push(m); }
      // alles am Boot aus (die Festmacher zeichnet die gemeinsame Leinen-Linie)
      a.model.traverse((o) => { if (o !== a.model && o !== rec.treffer && !o.userData.lodFahrbild && (o.isMesh || o.isLine || o.isSprite || o.isPoints)) verstecke(rec, o); });
    } else {
      rec.in = [];
      for (const netz of Object.values(rec.netze)) {
        const s = sammlungFuer(netz);
        s.rein(rec, d);
        rec.in.push(s);
      }
      for (const o of rec.teile) verstecke(rec, o);
    }
    // Festmacher liegen still: alle gesammelten Boote teilen sich eine Linie (ein Aufruf statt einer je Boot)
    if (a.lineObj) { rec.leinen = a.lineObj.visible; verstecke(rec, a.lineObj); }
    leinenNeu = true;
    trefferAn(rec, true);
  }

  function austragen(rec) {
    for (const s of rec.in ?? []) s.raus(rec);
    rec.in = [];
  }

  function freigeben(rec) {
    if (rec.gesammelt) leinenNeu = true;
    austragen(rec);
    zeigeAlle(rec);
    trefferAn(rec, false);
    const a = rec.anim;
    if (a.lodRuht) a.lodRuht = false;
    a.lodPose = null;
    rec.gesammelt = false;
    rec.netze = null;
    rec.teile = null;
    rec.stufe = 0;
  }

  // Kleinteile eines Modells verstecken (fahrende Boote in der Ferne, große Schiffe)
  // Linien (Takelage) bleiben: sie sind immer einen Bildpunkt breit und machen von weitem den Mast aus.
  // Lichter bleiben auch: nachts sind sie das, was man von einem fernen Boot sieht.
  function kleinteile(rec, model, laenge, anteil) {
    zeigeAlle(rec);
    if (!anteil) return;
    model.updateMatrixWorld(true);
    _inv.copy(model.matrixWorld).invert();
    const grenze = laenge * anteil;
    model.traverse((o) => {
      if (o === model || o === rec.treffer || o.userData.lodFahrbild || !(o.isMesh || o.isLine)) return;
      // Linien und Lichter (unbeleuchtetes Material: Positionslichter, Laternen) bleiben immer
      if (o.isLine || o.material?.isMeshBasicMaterial) return;
      const g = o.geometry;
      if (!g) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      _m.multiplyMatrices(_inv, o.matrixWorld);
      const r = g.boundingSphere.radius * _m.getMaxScaleOnAxis();
      if (r < grenze) verstecke(rec, o);
    });
  }

  // --- Fahrbild: fahrende (nicht ruhige) Boote in mittlerer und ferner Stufe ------------------
  // Alle sichtbaren Teile werden zu einem Netz je Art gebacken (meist zwei Aufrufe statt 15 bis 30)
  // und als Kind ans Modell gehängt: Lage, Kurs, Krängung und Schaukeln kommen so von selbst mit.
  // Bewegte Unterteile (Großbaum beim Wenden, Segel setzen) werden neu gebacken, sobald sich ihre
  // Lage spürbar ändert, höchstens einmal je FAHR_NEU Sekunden; Sichtbares (Segel hoch oder runter,
  // Bändchen, Lichter) sofort. Durchsichtiges (Heckwelle) bleibt einzeln.
  const FAHR_NEU = 1.5;
  function fahrKennung(model, ausnahme) {
    let h = 11;
    model.traverse((o) => {
      if (o === model || o === ausnahme || o.userData.lodFahrbild || !(o.isMesh || o.isLine)) return;
      const m = o.material;
      h = (Math.imul(h, 31) + (sichtbarIn(o, model) ? 1 : 0) + (m?.id ?? 0) * 3 + (o.geometry?.id ?? 0) * 7) | 0;
      if (m?.color) h = (Math.imul(h, 31) + m.color.getHex()) | 0;
      if (m?.emissive) h = (Math.imul(h, 31) + m.emissive.getHex() + Math.round((m.emissiveIntensity ?? 1) * 100)) | 0;
    });
    return h;
  }
  // Lage der Unterteile im Modell, grob gerundet (kleines Flattern der Segel zählt nicht)
  // (nur gebackene Teile, also ohne Heckwelle, die mit der Fahrt ständig wächst)
  function fahrPose(model) {
    let h = 5;
    _inv.copy(model.matrixWorld).invert();
    model.traverse((o) => {
      if (o === model || o.userData.lodFahrbild || !(o.isMesh || o.isLine) || !artVon(o)) return;
      _m.multiplyMatrices(_inv, o.matrixWorld);
      const e = _m.elements;
      for (let i = 0; i < 15; i++) if (i % 4 !== 3) h = (Math.imul(h, 31) + Math.round(e[i] * 10)) | 0;
    });
    return h;
  }
  function fahrbildWeg(rec) {
    if (!rec.fahrbild) return;
    for (const m of rec.fahrbild) { m.parent?.remove(m); m.geometry.dispose(); }
    rec.fahrbild = null;
    zeigeAlle(rec);
    trefferAn(rec, false);
  }
  function fahrbildBacken(rec, stufe) {
    fahrbildWeg(rec);
    const a = rec.anim;
    // Modell noch ohne Größe (taucht gerade auf, Maßstab 0): echtes Modell zeigen, später backen
    a.model.updateMatrixWorld(true);
    if (!(Math.abs(a.model.matrixWorld.determinant()) > 1e-9)) return false;
    const L = a.info.length;
    const gross = a.info.size === 'XL' || a.info.size === 'XXL';
    const anteil = stufe === 2 ? KLEIN.fern : gross ? KLEIN.mittel : 0;
    const klein = [];
    let weg = null;
    if (anteil) {
      a.model.updateMatrixWorld(true);
      _inv.copy(a.model.matrixWorld).invert();
      const grenze = L * anteil;
      weg = (o) => {
        if (o.isLine || o.material?.isMeshBasicMaterial || !o.geometry) return false;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        _m.multiplyMatrices(_inv, o.matrixWorld);
        if (o.geometry.boundingSphere.radius * _m.getMaxScaleOnAxis() >= grenze) return false;
        klein.push(o);
        return true;
      };
    }
    const { netze, teile } = backe(a.model, rec.treffer, weg, false);
    for (const netz of Object.values(netze)) if (netz.pos.some((x) => !Number.isFinite(x))) return false;
    const meshes = [];
    for (const netz of Object.values(netze)) {
      if (netz.pos.length < 9) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(netz.pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(netz.col, 3));
      if (netz.emi) g.setAttribute('emissiv', new THREE.BufferAttribute(netz.emi, 3));
      g.computeBoundingSphere();
      const m = netz.art === 'linie' ? new THREE.LineSegments(g, fahrMat.linie) : new THREE.Mesh(g, fahrMat[netz.art]);
      m.name = `lod-fahrbild-${netz.art}`;
      m.userData.lodFahrbild = true;
      m.userData.nichtSammeln = true;
      m.matrixAutoUpdate = false;
      m.raycast = () => {};
      if (netz.art === 'licht') { m.castShadow = true; m.receiveShadow = true; }
      a.model.add(m);
      meshes.push(m);
    }
    for (const o of teile) verstecke(rec, o);
    for (const o of klein) verstecke(rec, o);
    rec.fahrbild = meshes;
    rec.fahrStufe = stufe;
    rec.fahrSig = fahrKennung(a.model, rec.treffer);
    rec.fahrPose = fahrPose(a.model);
    rec.fahrT = 0;
    trefferAn(rec, true);
    return true;
  }
  // backen = false: kein Budget mehr in diesem Durchgang. Dann wird nichts gebacken: ein vorhandenes
  // Fahrbild bleibt bis zum nächsten Durchgang stehen (höchstens 0,2 s alt), ein Boot ohne Fahrbild bleibt
  // ein echtes Modell. Das echte Modell statt eines veralteten Fahrbilds kostete bei vielen Booten mehr
  // Aufrufe, als das Budget spart.
  function fahrbild(rec, stufe, dt, backen = true) {
    const a = rec.anim;
    if (!rec.fahrbild || rec.fahrStufe !== stufe) {
      if (backen) { gemessen(() => fahrbildBacken(rec, stufe)); }
      return;
    }
    rec.fahrT += dt;
    // Treffkasten an: ein Boot kann erst nach dem Backen antippbar werden (userData.pick)
    if (!rec.treffer || !(rec.treffer.layers.mask & 1)) trefferAn(rec, true);
    if (!backen) return;
    if (fahrKennung(a.model, rec.treffer) !== rec.fahrSig) { gemessen(() => fahrbildBacken(rec, stufe)); return; }
    // nur die Lage hat sich bewegt (Großbaum, Segel): kann warten, bis die dringenden Fälle gebacken sind
    if (rec.fahrT >= FAHR_NEU) lageNeu.push([rec, stufe]);
  }
  const lageNeu = [];
  function lagenNachholen() {
    for (const [rec, stufe] of lageNeu) {
      if (!budget()) break;
      if (rec.fahrbild && rec.fahrStufe === stufe && fahrPose(rec.anim.model) !== rec.fahrPose) { gemessen(() => fahrbildBacken(rec, stufe)); }
    }
    lageNeu.length = 0;
  }

  // --- Größe auf dem Bildschirm --------------------------------------------------------------
  const _cam = new THREE.Vector3();
  function bildpunkteJeMeter(x, y, z) {
    const rig = game.camera;
    const cam = rig?.camera;
    if (!cam) return Infinity;
    const dichte = Math.min(game.renderer?.getPixelRatio?.() ?? 1, DICHTE_MAX);
    const h = rig.screenH || 1;
    if (cam.isOrthographicCamera) return (h * cam.zoom) / (cam.top - cam.bottom) * dichte;
    cam.getWorldPosition(_cam);
    const d = Math.max(1, Math.hypot(_cam.x - x, _cam.y - y, _cam.z - z));
    return h / (2 * d * Math.tan((cam.fov * Math.PI) / 360)) * dichte;
  }
  function stufeVon(laengePx, alt) {
    const r = SCHWELLEN.rand;
    const mittel = SCHWELLEN.mittel * (alt === 0 ? 1 - r : 1 + r);
    const fern = SCHWELLEN.fern * (alt === 2 ? 1 + r : 1 - r);
    if (laengePx < fern) return 2;
    if (laengePx < mittel) return 1;
    return 0;
  }

  // --- Zeitbudget für Backen je Durchgang ------------------------------------------------------
  // Gezählt wird nur die Zeit des Backens selbst, nicht die übrige Arbeit des Durchgangs: auf langsamen
  // Rechnern kostet schon das Durchgehen aller Boote mehr als das Budget, dann würde nie mehr gebacken.
  let backZeit = 0;
  let gebacken = 0;
  function budget() { return backZeit < BACK_MS; }
  function gemessen(fn) {
    const t0 = performance.now();
    fn();
    backZeit += performance.now() - t0;
    gebacken++;
  }
  let gesammeltZahl = 0;


  // --- Ebbe und Flut: gesammeltes Boot mit dem Wasser heben, ohne neu zu backen -------------------
  // Das Modell ist versteckt und wird von boat-anim.js nicht bewegt (lodRuht). Seine Höhe folgt hier dem
  // Pegel, damit Treffkasten und Leinen stimmen; die Leinen rechnet boat-anim.js selbst (applyLines).
  function pegelNach(rec, pegel) {
    const a = rec.anim;
    const d = pegel - rec.pegel;
    rec.pegel = pegel;
    a.model.position.y += d;
    a.model.updateMatrixWorld(true);
    a.pegelY = pegel;
    if (a.lines?.length && typeof a.applyLines === 'function') {
      a.applyLines();
      if (rec.leinen) leinenNeu = true;
    }
  }

  // --- Schleife ------------------------------------------------------------------------------
  let zuletztGeprueft = -1e9;
  let startBei = 0;   // echte Zeit (ms): Stufen auch in der Pause prüfen
  const camAlt = new THREE.Vector3(1e9, 0, 0);
  let camYawAlt = 0;

  function allesFrei() {
    for (const rec of recs.values()) { if (rec.gesammelt) freigeben(rec); fahrbildWeg(rec); zeigeAlle(rec); rec.stufe = 0; rec.klein = 0; }
    for (const rec of gross.values()) { zeigeAlle(rec); rec.klein = 0; }
  }

  function grosseSchiffe() {
    const liste = [];
    const besuche = game.scene.getObjectByName('services-besuche');
    if (besuche) for (const o of besuche.children) liste.push(o);
    return liste;
  }

  function uniforms() {
    const t = game.time || 0;
    for (let k = 0; k < GROESSEN.length; k++) {
      const w = TAU / SIZES[GROESSEN[k]].period;
      const wt = w * t;
      U.uWinkel.value[k].set(wt % TAU, (wt * 1.7) % TAU, (wt * 0.8) % TAU, (wt * 1.15) % TAU);
    }
    U.uSway.value = (t * 0.4) % TAU;
    U.uSee.value = (0.3 + 1.7 * (game.boatAnim?.sea ?? 0.25)) * 0.55;
    U.uPegel.value = game.landscape?.pegel ?? 0;
  }

  game.onTick(() => {
    const rig = game.camera;
    const aktiv = an && rig?.projektion !== 'ortho';
    if (!aktiv) {
      if (recs.size || gross.size) { allesFrei(); recs.clear(); gross.clear(); }
      if (leinenNeu) leinenBauen();
      if (sammlungen.size) leereWeg(performance.now());
      return;
    }
    uniforms();
    // 1. jedes Bild: gesammelte Boote noch ruhig? Sonst sofort wieder als echtes Modell
    for (const [a, rec] of recs) {
      if (!rec.gesammelt) continue;
      if (!a.lodRuht || !a.model.parent || !ruhig(a)) freigeben(rec);
    }
    // 2. Stufen neu bestimmen: etwa fünfmal je Sekunde und sofort, wenn die Kamera sich bewegt
    const jetzt = performance.now();
    const seit = (jetzt - zuletztGeprueft) / 1000;
    const cam = rig.camera;
    const bewegt = cam && (cam.position.distanceToSquared(camAlt) > 1 || Math.abs((rig.yaw ?? 0) - camYawAlt) > 0.02);
    if (seit < 0.2 && !bewegt) { if (leinenNeu) leinenBauen(); return; }
    if (bewegt) { camAlt.copy(cam.position); camYawAlt = rig.yaw ?? 0; }
    const tickT = Math.min(seit, 1);
    zuletztGeprueft = jetzt;
    backZeit = 0;
    leereWeg(jetzt);
    const boote = game.boatAnim?.boats ?? [];
    const da = new Set(boote);
    for (const [a, rec] of recs) if (!da.has(a) || !a.model.parent) { freigeben(rec); fahrbildWeg(rec); recs.delete(a); }
    // jeder Durchgang beginnt bei einem anderen Boot: reicht das Budget nicht für alle, kommt keines zu kurz
    const anzahl = boote.length;
    startBei = anzahl ? (startBei + 13) % anzahl : 0;
    for (let i = 0; i < anzahl; i++) {
      const a = boote[(startBei + i) % anzahl];
      let rec = recs.get(a);
      if (!rec) { rec = { anim: a, stufe: 0, klein: 0, aus: new Map(), in: [], gesammelt: false }; recs.set(a, rec); }
      if (a.model.visible === false || !a.model.parent) continue;
      const L = a.info.length;
      const px = L * bildpunkteJeMeter(a.x, 0, a.z);
      const soll = stufeVon(px, rec.gesammelt ? rec.stufe : rec.klein);
      if (soll > 0 && ruhig(a)) {
        if (!rec.gesammelt) {
          // kein Budget mehr: dieses Bild noch als echtes Modell (oder Fahrbild), beim nächsten Durchgang sammeln.
          // Ausnahme: ein Boot, das nur zum Neubacken kurz frei war (rec.spaeter), kommt sofort zurück. Das ist
          // selten (Zustandswechsel wie Bändchen oder Flagge) und darf nicht hinter einem frisch gefüllten Hafen warten.
          if (!budget() && !rec.spaeter) {
            if (rec.fahrbild) { fahrbild(rec, soll, tickT, false); rec.klein = soll; }
            continue;
          }
          fahrbildWeg(rec); zeigeAlle(rec); rec.klein = 0; gemessen(() => sammeln(rec, soll)); gesammeltZahl++;
        }
        else {
          // Zustand geändert (Bändchen, Flagge)? Kurz warten, bis Animationen fertig sind, dann neu backen
          const sig = kennung(a.model, rec.treffer);
          if (sig !== rec.sig) { rec.sig = sig; rec.nachbacken = [0.6, 2.5]; rec.sigT = 0; }
          // Ebbe und Flut (Nordsee): der Shader hebt das Boot schon (uPegel). Nur Leinen und Treffkasten
          // gehen mit dem Wasser; neu gebacken wird nichts (früher alle Boote je 5 cm: Ruckeln bei 8x)
          const pegel = game.landscape?.pegel ?? 0;
          if (Math.abs(pegel - rec.pegel) > 0.02) pegelNach(rec, pegel);
          rec.sigT += tickT;
          if (rec.nachbacken.length && rec.sigT >= rec.nachbacken[0]) {
            // kurz als echtes Modell (sieht gleich aus), beim nächsten Durchgang frisch gebacken
            const rest = rec.nachbacken.slice(1);
            freigeben(rec);
            rec.spaeter = rest;
            continue;
          } else stufeSetzen(rec, soll);
        }
        rec.klein = soll;
        continue;
      }
      if (rec.gesammelt) freigeben(rec);
      // nicht ruhig: nah echtes Modell, sonst Fahrbild (ein Netz je Art, ferne ohne Kleinteile)
      if (soll > 0 && !a.versteckt) {
        fahrbild(rec, soll, tickT, budget());
        rec.klein = soll;
        continue;
      }
      fahrbildWeg(rec);
      if (rec.klein) { zeigeAlle(rec); rec.klein = 0; }
    }
    lagenNachholen();
    // 3. Besuchsschiffe der Services
    const schiffe = grosseSchiffe();
    const daS = new Set(schiffe);
    for (const [o, rec] of gross) if (!daS.has(o)) { zeigeAlle(rec); gross.delete(o); }
    for (const o of schiffe) {
      let rec = gross.get(o);
      if (!rec) {
        const box = new THREE.Box3().setFromObject(o);
        const L = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
        rec = { laenge: L, klein: 0, aus: new Map() };
        gross.set(o, rec);
      }
      if (o.visible === false || rec.laenge < 12) continue;
      o.getWorldPosition(_v);
      const soll = stufeVon(rec.laenge * bildpunkteJeMeter(_v.x, 0, _v.z) * 0.5, rec.klein);
      if (soll !== rec.klein) {
        rec.klein = soll;
        kleinteile(rec, o, rec.laenge, soll === 2 ? KLEIN.fern : soll === 1 ? KLEIN.mittel : 0);
      }
    }
    if (leinenNeu) leinenBauen();
  });

  game.bootLod = {
    get an() { return an; },
    set an(v) { an = !!v; },
    SCHWELLEN,
    DICHTE_MAX,
    stand() {
      const z = { nah: 0, mittel: 0, fern: 0, gesammelt: 0, sammlungen: 0, aufrufe: 0, grossOhneKleinteile: 0, fahrbild: 0, leer: 0, gebacken, gesammeltZahl };
      for (const rec of recs.values()) {
        if (rec.fahrbild) z.fahrbild++;
        const s = rec.gesammelt ? rec.stufe : rec.klein;
        z[['nah', 'mittel', 'fern'][s] ?? 'nah']++;
        if (rec.gesammelt) z.gesammelt++;
      }
      for (const rec of gross.values()) if (rec.klein) z.grossOhneKleinteile++;
      for (const s of [...sammlungen.values(), block, masten].filter(Boolean)) {
        if (s.recs.length) { z.sammlungen++; z.aufrufe++; } else z.leer++;
      }
      return z;
    },
    stufeVon: (a) => { const r = recs.get(a); return r ? (r.gesammelt ? r.stufe : r.klein) : 0; },
    gesammelt: (a) => !!recs.get(a)?.gesammelt,
    // Für Tests: Daten, mit denen der Shader dieses Boot zeichnet, und die gemeinsamen Werte
    pruefDaten: (a) => {
      const r = recs.get(a);
      if (!r?.gesammelt) return null;
      uniforms();
      return { ...instanzDaten(r), winkel: U.uWinkel.value.map((v) => v.toArray()), sway: U.uSway.value, see: U.uSee.value, pegel: U.uPegel.value, teile: r.teile.length, versteckt: r.aus.size };
    },
  };
}

export default init;
