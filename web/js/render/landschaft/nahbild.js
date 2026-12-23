// Nahbild (P102, V60/V62): Grasbüschel, Blumen und Steine, die nur beim Hineinzoomen erscheinen.
//
// Detailstufen (LOD):
//   - Ganz nah (Ausschnitt bis "voll" Meter breit) steht alles, was die Zellen hergeben.
//   - Weiter heraus wird ausgedünnt: Jedes Ding hat einen festen Rang 0..1, sichtbar ist nur, was unter
//     "behalten" liegt (fällt mit dem Quadrat der Ausschnittbreite). Die übrigen Büschel werden dafür etwas
//     größer. So bleibt die Zahl der Dinge im Bild etwa gleich, egal wie weit man herauszoomt.
//   - Ab "bis" Meter Ausschnitt ist das Nahbild ganz weg (kein Zeichenaufruf). Dazwischen wachsen die Dinge
//     weich aus dem Boden bzw. sinken hinein, nichts springt.
//   - Am Rand des Umkreises um den Blickpunkt schrumpfen die Dinge ebenfalls weich auf null.
// Die Grenzen hängen an der Grafik-Stufe (P103): Akku wenig und nur ganz nah, Schön am meisten.
//
// Leistung: drei InstancedMesh (Gras, Blumen, Steine), also höchstens drei Zeichenaufrufe. Die Dinge werden
// je Zelle (6 m) einmal ausgewürfelt (fest aus der Lage, gleich bei jedem Besuch) und zwischengespeichert;
// je Bild höchstens ein paar Millisekunden Zellen rechnen. Höhe, Bodenart und Bodenfarbe kommen aus dem
// gezeichneten Geländenetz (nicht aus punkt()), damit nichts schwebt oder versinkt.
// Wind wiegt die Halme im Shader. Was unter dem aktuellen Wasserstand liegt (Nordsee-Flut), verschwindet.
import * as THREE from 'three';
import { KERN, PLAN_M } from './gelaende.js';

const U = PLAN_M;
export const ZELLE = 6;          // Meter
const FACH = 4;                  // Meter, Raster für die Dreieckssuche

/** Grenzen je Grafik-Stufe: voll = volle Dichte bis zu dieser Ausschnittbreite (m), bis = ab hier aus. */
export const NAHBILD_STUFEN = {
  akku:       { voll: 30, bis: 60,  dichte: 0.6, gras: 4000,  blumen: 500,  steine: 300 },
  ausgewogen: { voll: 42, bis: 115, dichte: 1.0, gras: 10000, blumen: 1200, steine: 600 },
  schoen:     { voll: 55, bis: 170, dichte: 1.3, gras: 18000, blumen: 2400, steine: 1000 },
};

// Dinge je Quadratmeter bei voller Dichte, je Bodenart
const GRAS = { wiese: 3.0, gras: 2.5, weide: 2.7, dorf: 1.8, deich: 2.2, deichkrone: 1.5, salzwiese: 2.0, waldboden: 0.8, schilfrand: 2.2, duenengras: 1.2, heide: 1.5, duene: 0.25, sand: 0.03 };
const BLUMEN = { wiese: 0.3, gras: 0.14, weide: 0.12, deich: 0.16, deichkrone: 0.1, salzwiese: 0.12, dorf: 0.08, heide: 0.3, waldboden: 0.03 };
const STEINE = { sand: 0.05, duene: 0.015, fels: 0.3, kliff: 0.16, waldboden: 0.04, gras: 0.012, wiese: 0.008, weide: 0.01, watt: 0.02, feldweg: 0.03, weg: 0.012, salzwiese: 0.008, dorf: 0.01 };
const MAX = (t) => Math.max(...Object.values(t));

// Blütenfarben je Jahreszeit (sRGB). Salzwiese und Heide blühen lila (Strandflieder, Heidekraut).
const BLUETEN = {
  fruehling: ['#ffffff', '#ffffff', '#ffd21f', '#ffd21f', '#ffe3ee', '#8fa8f0'],
  sommer:    ['#ffffff', '#e0281e', '#e0281e', '#3f66e0', '#ffd21f', '#f08cb4'],
  herbst:    ['#ffffff', '#b77fd6', '#f0b81f'],
  winter:    [],
};
const LILA = ['#9a6cc8', '#b083dc', '#8458b4'];

// Fester Zufall aus Zahlen (gleiches Ergebnis bei jedem Besuch einer Zelle)
function zufallAus(a, b, c) {
  let t = (Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1)) >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// Weiches Rauschen 0..1 in Weltmetern: Gras wächst in Horsten, Blumen in Flecken
function hashXY(i, j, k) {
  let t = (Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ k) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function flecken(x, z, groesse, k = 0) {
  const u = x / groesse, v = z / groesse, i = Math.floor(u), j = Math.floor(v);
  let fx = u - i, fz = v - j;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hashXY(i, j, k), b = hashXY(i + 1, j, k), c = hashXY(i, j + 1, k), d = hashXY(i + 1, j + 1, k);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

// ------------------------------------------------------------------ Geometrien

/** Grasbüschel: fünf breite Halme, die aus einer Mitte nach außen kippen. Normalen nach oben (wie der Boden beleuchtet). */
function grasGeo() {
  const pos = [], col = [];
  const n = 5;
  for (let i = 0; i < n; i++) {
    const w = (i / n) * Math.PI * 2 + (i % 2) * 0.5;
    const r = 0.05 + 0.08 * ((i * 37) % 5) / 4;
    const bx = Math.cos(w) * r, bz = Math.sin(w) * r;
    const h = 0.28 + 0.16 * (((i * 53) % 7) / 6);
    const kipp = 0.12 + 0.08 * (((i * 29) % 3) / 2);
    const qx = -Math.sin(w) * 0.065, qz = Math.cos(w) * 0.065;
    pos.push(bx - qx, 0, bz - qz, bx + qx, 0, bz + qz, bx + Math.cos(w) * kipp, h, bz + Math.sin(w) * kipp);
    col.push(0.58, 0.72, 0.5, 0.58, 0.72, 0.5, 1.1, 1.14, 0.95);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  return g;
}

/** Blume: grüner Stiel und eine nach oben offene Blüte (Sechseck mit hellerer Mitte). 'bluete' = 1 an der Blüte. */
function blumeGeo() {
  const pos = [], col = [], bl = [];
  const h = 0.3;
  // Stiel: zwei gekreuzte schmale Dreiecke
  pos.push(-0.015, 0, 0, 0.015, 0, 0, 0, h, 0, 0, 0, -0.015, 0, 0, 0.015, 0, h, 0);
  for (let i = 0; i < 6; i++) { col.push(0.36, 0.55, 0.3); bl.push(0); }
  // Blüte: sechs Dreiecke um die Mitte
  const r = 0.12;
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2, a1 = ((i + 1) / 6) * Math.PI * 2;
    pos.push(0, h + 0.012, 0, Math.cos(a1) * r, h, Math.sin(a1) * r, Math.cos(a0) * r, h, Math.sin(a0) * r);
    col.push(1, 0.92, 0.55, 1, 1, 1, 1, 1, 1);
    bl.push(0.6, 1, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('bluete', new THREE.Float32BufferAttribute(bl, 1));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  return g;
}

/** Stein: flacher Ikosaeder, halb im Boden. */
function steinGeo() {
  // Ikosaeder ist schon ohne Index (toNonIndexed warnte bei jedem Start, Welle 1 code C8)
  const ico = new THREE.IcosahedronGeometry(0.22, 0);
  const g = ico.index ? ico.toNonIndexed() : ico;
  g.translate(0, 0.04, 0);
  g.computeVertexNormals();
  const n = g.attributes.position.count;
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(n).fill([1, 1, 1]).flat(), 3));
  return g;
}

// ------------------------------------------------------------------ Shader

const VERTEX_KOPF = /* glsl */`
attribute float aRang;
uniform vec3 uZiel;      // x, z Blickpunkt; y Umkreis in Metern
uniform float uBehalten; // Rang-Grenze 0..1
uniform float uAus;      // 0 weg, 1 ganz da (Zoom)
uniform float uZeit;
uniform float uWind;
uniform vec2 uWindRichtung;
uniform float uPegel;
uniform float uWachsen;  // wie stark übrige Dinge beim Ausdünnen größer werden
`;

const VERTEX_KOERPER = /* glsl */`
vec3 nbUrsprung = instanceMatrix[3].xyz;
float nbD = distance(nbUrsprung.xz, uZiel.xz);
float nbS = (1.0 - smoothstep(uZiel.y * 0.72, uZiel.y, nbD)) * (1.0 - smoothstep(uBehalten - 0.12, uBehalten, aRang)) * uAus;
nbS *= step(uPegel + 0.04, nbUrsprung.y);
nbS *= 1.0 + (1.0 - uBehalten) * uWachsen;
#ifdef NB_WIND
// Wind in Weltrichtung: Drehung der Instanz herausrechnen (nur Drehung um y und gleichmäßige Größe)
float nbSkal = dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz);
vec3 nbWind = transpose(mat3(instanceMatrix)) * vec3(uWindRichtung.x, 0.0, uWindRichtung.y) / max(nbSkal, 1e-4);
float nbBoe = 0.55 + 0.45 * sin(uZeit * 0.9 + dot(nbUrsprung.xz, vec2(0.11, 0.07)));
float nbWelle = sin(uZeit * 2.3 + dot(nbUrsprung.xz, vec2(0.37, 0.23)));
float nbH = transformed.y * transformed.y * 2.2;
transformed.xz += nbWind.xz * nbH * uWind * (0.18 + 0.22 * nbBoe * (0.6 + 0.4 * nbWelle));
#endif
transformed *= nbS;
`;

function nahMaterial(uniforms, { wind = false, bluete = false, flach = false } = {}) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: flach });
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    let v = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${wind ? '#define NB_WIND\n' : ''}${VERTEX_KOPF}${bluete ? 'attribute float bluete;\n' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${VERTEX_KOERPER}`);
    // Gras: weiter heraus weniger Hell-Dunkel im Halm, damit die Büschel nicht wie Krümel wirken
    if (wind && !bluete) v = v.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.xyz = mix(instanceColor.xyz, vColor.xyz, 0.35 + 0.65 * uBehalten);');
    // Blumen: nur die Blüte bekommt die Farbe der Instanz, der Stiel bleibt grün
    if (bluete) v = v.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.xyz = mix(color.xyz, vColor.xyz, bluete);');
    shader.vertexShader = v;
  };
  mat.customProgramCacheKey = () => `nahbild-${wind}-${bluete}-${flach}`;
  return mat;
}

// ------------------------------------------------------------------ Dreieckssuche im Geländenetz

/** Raster über das Kernnetz: Höhe, Bodenart und Farbe an jedem Punkt so, wie das Netz es zeichnet. */
export function netzAbfrage(geo) {
  const P = geo.attributes.position.array, C = geo.attributes.color.array, I = geo.index.array;
  const typen = geo.userData.typen || [];
  const x0 = KERN.x0 * U, z0 = -KERN.y1 * U;
  const nx = Math.ceil((KERN.x1 - KERN.x0) * U / FACH) + 1, nz = Math.ceil((KERN.y1 - KERN.y0) * U / FACH) + 1;
  const zahl = new Int32Array(nx * nz + 1);
  const nT = I.length / 3;
  const box = (t, f) => {
    const a = I[3 * t] * 3, b = I[3 * t + 1] * 3, c = I[3 * t + 2] * 3;
    const i0 = Math.max(0, Math.floor((Math.min(P[a], P[b], P[c]) - x0) / FACH)), i1 = Math.min(nx - 1, Math.floor((Math.max(P[a], P[b], P[c]) - x0) / FACH));
    const j0 = Math.max(0, Math.floor((Math.min(P[a + 2], P[b + 2], P[c + 2]) - z0) / FACH)), j1 = Math.min(nz - 1, Math.floor((Math.max(P[a + 2], P[b + 2], P[c + 2]) - z0) / FACH));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * nx + i);
  };
  for (let t = 0; t < nT; t++) box(t, (k) => { zahl[k + 1]++; });
  for (let k = 1; k <= nx * nz; k++) zahl[k] += zahl[k - 1];
  const liste = new Int32Array(zahl[nx * nz]);
  const fuell = zahl.slice(0, nx * nz);
  for (let t = 0; t < nT; t++) box(t, (k) => { liste[fuell[k]++] = t; });
  const erg = { h: 0, typ: null, r: 0, g: 0, b: 0 };
  return function abfrage(x, z) {
    const i = Math.floor((x - x0) / FACH), j = Math.floor((z - z0) / FACH);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return null;
    const k = j * nx + i;
    for (let n = zahl[k]; n < zahl[k + 1]; n++) {
      const t = liste[n];
      const ia = I[3 * t], ib = I[3 * t + 1], ic = I[3 * t + 2];
      const ax = P[ia * 3], az = P[ia * 3 + 2], bx = P[ib * 3], bz = P[ib * 3 + 2], cx = P[ic * 3], cz = P[ic * 3 + 2];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(d) < 1e-9) continue;
      const wa = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
      const wb = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
      const wc = 1 - wa - wb;
      if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
      erg.h = wa * P[ia * 3 + 1] + wb * P[ib * 3 + 1] + wc * P[ic * 3 + 1];
      erg.typ = typen[wa >= wb && wa >= wc ? ia : wb >= wc ? ib : ic];
      erg.r = wa * C[ia * 3] + wb * C[ib * 3] + wc * C[ic * 3];
      erg.g = wa * C[ia * 3 + 1] + wb * C[ib * 3 + 1] + wc * C[ic * 3 + 1];
      erg.b = wa * C[ia * 3 + 2] + wb * C[ib * 3 + 2] + wc * C[ic * 3 + 2];
      return erg;
    }
    return null;
  };
}

// ------------------------------------------------------------------ Zellen

const STRIDE = 10;   // x, y, z, drehung, groesse, hoehe (y-Größe), r, g, b, rang

/** Würfelt die Dinge einer Zelle aus. Rückgabe { gras, blumen, steine } als Float32Array mit STRIDE. */
export function zelleBauen(ci, cj, { abfrage, jahreszeit, dichte = 1, seed = 0, frei = null }) {
  const zz = zufallAus(ci, cj, 7919 + seed);
  const flaeche = ZELLE * ZELLE;
  const out = { gras: [], blumen: [], steine: [] };
  const blueten = BLUETEN[jahreszeit] ?? BLUETEN.sommer;
  const farbe = new THREE.Color();
  const art = (tabelle, liste, f, haeufung) => {
    const max = MAX(tabelle) * haeufung.max;
    const n = Math.round(max * flaeche * dichte);
    for (let k = 0; k < n; k++) {
      const x = (ci + zz()) * ZELLE, z = (cj + zz()) * ZELLE, w = zz(), rang = zz(), a = zz(), b = zz();
      const p = abfrage(x, z);
      if (!p || !p.typ) continue;
      const d = (tabelle[p.typ] || 0) * haeufung.f(x, z);
      if (w * max >= d) continue;
      if (p.h < 0.12) continue;
      if (frei && !frei(x, z)) continue;
      f(liste, x, z, p, rang, a, b);
    }
  };
  art(GRAS, out.gras, (l, x, z, p, rang, a, b) => {
    // Halm in der Farbe des Bodens, etwas satter; trockene Büschel gelblicher
    const t = 0.82 + 0.25 * a;
    const tr = b > 0.85 ? 1.12 : 1;
    l.push(x, p.h, z, a * 6.283, 0.85 + 0.75 * b, 0, p.r * t * 0.86 * tr, p.g * t, p.b * t * 0.72, rang);
  }, { max: 1.5, f: (x, z) => 0.3 + 1.2 * flecken(x, z, 3.1, 11) * (0.6 + 0.4 * flecken(x, z, 11, 12)) });
  if (blueten.length) {
    art(BLUMEN, out.blumen, (l, x, z, p, rang, a, b) => {
      const lila = p.typ === 'salzwiese' || p.typ === 'heide';
      const liste = lila ? LILA : blueten;
      farbe.set(liste[Math.floor(a * liste.length) % liste.length]);
      l.push(x, p.h, z, b * 6.283, 0.8 + 0.5 * a, 0, farbe.r, farbe.g, farbe.b, rang);
    }, { max: 3, f: (x, z) => { const n = flecken(x, z, 5.3, 21); return 3 * n * n * n; } });
  }
  art(STEINE, out.steine, (l, x, z, p, rang, a, b) => {
    // Grau mit einem Hauch Bodenfarbe, je Stein heller oder dunkler
    const g = 0.42 + 0.3 * a;
    const s = 0.5 + 1.3 * b * b;
    l.push(x, p.h, z, a * 6.283, s, s * (0.45 + 0.35 * a), g * 0.8 + p.r * 0.2, g * 0.8 + p.g * 0.2, g * 0.82 + p.b * 0.2, rang);
  }, { max: 2, f: (x, z) => 2 * flecken(x, z, 7.7, 31) ** 2 });
  return { gras: new Float32Array(out.gras), blumen: new Float32Array(out.blumen), steine: new Float32Array(out.steine) };
}

// ------------------------------------------------------------------ Nahbild im Spiel

/** Wie viel vom Nahbild bei dieser Ausschnittbreite steht: { behalten, aus } (reine Rechnung, für Tests). */
export function nahbildStand(breite, stufe) {
  const s = NAHBILD_STUFEN[stufe] || NAHBILD_STUFEN.ausgewogen;
  const behalten = breite <= s.voll ? 1 : Math.max(0.04, (s.voll / breite) ** 2);
  const t = Math.min(1, Math.max(0, (breite - s.bis * 0.72) / (s.bis * 0.28)));
  const aus = 1 - t * t * (3 - 2 * t);
  return { behalten, aus };
}

/**
 * Erzeugt das Nahbild und hängt es an die Szene.
 * land: game.landschaft (kernNetz, stufe, jahreszeit, pegel, licht, beiNeubau)
 * Jedes Bild aktualisiere(rig, zeit, grafikStufe) aufrufen.
 */
export function erzeugeNahbild(szene, land) {
  const uniforms = {
    uZiel: { value: new THREE.Vector3(0, 30, 0) },
    uBehalten: { value: 1 },
    uAus: { value: 0 },
    uZeit: { value: 0 },
    uWind: { value: 0.4 },
    uWindRichtung: { value: new THREE.Vector2(0.8, 0.6) },
    uPegel: { value: 0 },
    uWachsen: { value: 0 },
  };
  const gruppe = new THREE.Group();
  gruppe.name = 'nahbild';
  szene.add(gruppe);

  const ARTEN = ['gras', 'blumen', 'steine'];
  const geos = { gras: grasGeo(), blumen: blumeGeo(), steine: steinGeo() };
  const wachsen = { gras: 0.7, blumen: 0.5, steine: 0.3 };
  const mats = {};
  const netze = {};
  let kapazitaet = { gras: 0, blumen: 0, steine: 0 };

  function netzFuer(art, n) {
    if (netze[art] && kapazitaet[art] >= n) return netze[art];
    if (netze[art]) { gruppe.remove(netze[art]); netze[art].dispose(); }
    const u = { ...uniforms, uWachsen: { value: wachsen[art] } };
    mats[art] ??= nahMaterial(u, { wind: art !== 'steine', bluete: art === 'blumen', flach: art === 'steine' });
    const geo = geos[art].clone();
    const rang = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    rang.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aRang', rang);
    const m = new THREE.InstancedMesh(geo, mats[art], n);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.name = `nahbild-${art}`;
    m.count = 0;
    m.frustumCulled = false;   // nur nah um den Blickpunkt, Umkreis begrenzt die Menge
    m.raycast = () => {};      // nie antippbar, kostet beim Tippen nichts
    m.castShadow = false;
    m.receiveShadow = false;
    m.renderOrder = 1;
    gruppe.add(m);
    netze[art] = m;
    kapazitaet[art] = n;
    return m;
  }

  // Zellen-Speicher und Geländeabfrage, nach jedem Neubau und Jahreszeitwechsel frisch
  let zellen = new Map();
  let abfrage = null, abfrageNetz = null;
  let jahreszeit = land.jahreszeit;
  let an = true;
  const leeren = () => { zellen = new Map(); dirty = true; };
  land.beiNeubau(() => { abfrage = null; abfrageNetz = null; leeren(); });

  let dirty = true;
  let knapp = 1;   // < 1, wenn die Kapazität nicht reicht: dann gleichmäßig dünner statt nur nah
  let letzt = { x: Infinity, z: Infinity, r: 0, behalten: -1, stufe: null };
  const stand = { gras: 0, blumen: 0, steine: 0, zellen: 0, offen: 0, behalten: 1, aus: 0, umkreis: 0, bauMs: 0 };

  function sammeln(cx, cz, R, behalten, grenzen) {
    // Zellen nach Abstand zum Blickpunkt, nahe zuerst (falls die Kapazität nicht reicht)
    const r = Math.ceil(R / ZELLE);
    const ci0 = Math.floor(cx / ZELLE), cj0 = Math.floor(cz / ZELLE);
    const liste = [];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const dx = Math.max(0, Math.abs((ci0 + i + 0.5) * ZELLE - cx) - ZELLE / 2), dz = Math.max(0, Math.abs((cj0 + j + 0.5) * ZELLE - cz) - ZELLE / 2);
      const d = Math.hypot(dx, dz);
      if (d <= R) liste.push([d, ci0 + i, cj0 + j]);
    }
    liste.sort((a, b) => a[0] - b[0]);
    const fehlen = [];
    const zahl = { gras: 0, blumen: 0, steine: 0 };
    const netzListe = {};
    for (const art of ARTEN) netzListe[art] = netzFuer(art, grenzen[art]);
    for (const [, ci, cj] of liste) {
      const z = zellen.get(ci * 100003 + cj);
      if (!z) { fehlen.push([ci, cj]); continue; }
      for (const art of ARTEN) {
        const d = z[art], m = netzListe[art], M = m.instanceMatrix.array, C = m.instanceColor.array, Rg = m.geometry.attributes.aRang.array;
        for (let o = 0; o < d.length; o += STRIDE) {
          if (d[o + 9] >= behalten) continue;
          const n = zahl[art];
          if (n >= grenzen[art]) break;
          if (Math.hypot(d[o] - cx, d[o + 2] - cz) > R) continue;
          const s = d[o + 4], sy = d[o + 5] || s, co = Math.cos(d[o + 3]), si = Math.sin(d[o + 3]);
          const e = n * 16;
          M[e] = co * s; M[e + 1] = 0; M[e + 2] = -si * s; M[e + 3] = 0;
          M[e + 4] = 0; M[e + 5] = sy; M[e + 6] = 0; M[e + 7] = 0;
          M[e + 8] = si * s; M[e + 9] = 0; M[e + 10] = co * s; M[e + 11] = 0;
          M[e + 12] = d[o]; M[e + 13] = d[o + 1]; M[e + 14] = d[o + 2]; M[e + 15] = 1;
          C[n * 3] = d[o + 6]; C[n * 3 + 1] = d[o + 7]; C[n * 3 + 2] = d[o + 8];
          Rg[n] = d[o + 9];
          zahl[art] = n + 1;
        }
      }
    }
    for (const art of ARTEN) {
      const m = netzListe[art];
      m.count = zahl[art];
      m.instanceMatrix.needsUpdate = true;
      m.instanceColor.needsUpdate = true;
      m.geometry.attributes.aRang.needsUpdate = true;
      stand[art] = zahl[art];
    }
    return fehlen;
  }

  // Belegte Flächen (Gebäude, Dienste, Plätze): Raster 1 m über dem Kern, dort wächst nichts
  let belegt = null;
  const bx0 = KERN.x0 * U, bz0 = -KERN.y1 * U;
  const bnx = Math.ceil((KERN.x1 - KERN.x0) * U) + 1, bnz = Math.ceil((KERN.y1 - KERN.y0) * U) + 1;
  const frei = (x, z) => {
    if (!belegt) return true;
    const i = Math.floor(x - bx0), j = Math.floor(z - bz0);
    if (i < 0 || j < 0 || i >= bnx || j >= bnz) return true;
    return belegt[j * bnx + i] === 0;
  };

  const api = {
    gruppe,
    uniforms,
    /** Flächen, auf denen nichts wachsen soll: [{ x0, z0, x1, z1 }] in Weltmetern. Rechnet die Zellen neu. */
    setzeBelegt(flaechen) {
      belegt = new Uint8Array(bnx * bnz);
      for (const f of flaechen) {
        const i0 = Math.max(0, Math.floor(f.x0 - bx0)), i1 = Math.min(bnx - 1, Math.floor(f.x1 - bx0));
        const j0 = Math.max(0, Math.floor(f.z0 - bz0)), j1 = Math.min(bnz - 1, Math.floor(f.z1 - bz0));
        for (let j = j0; j <= j1; j++) belegt.fill(1, j * bnx + i0, j * bnx + i1 + 1);
      }
      leeren();
    },
    /** Ob an (x, z) etwas wachsen darf (für Tests). */
    frei,
    get an() { return an; },
    set an(v) { an = !!v; gruppe.visible = an; },
    /** Zählwerte für Tests und Messungen. */
    stand: () => ({ ...stand }),
    /** Jedes Bild: rig = game.camera, zeit in s, grafikStufe 'akku' | 'ausgewogen' | 'schoen'. */
    aktualisiere(rig, zeit, grafikStufe = 'ausgewogen') {
      const basis = NAHBILD_STUFEN[grafikStufe] || NAHBILD_STUFEN.ausgewogen;
      // Einfaches Gelände (Handy, Akku): nur gut die Hälfte der Dinge
      const k = land.qualitaet === 'niedrig' ? 0.55 : 1;
      const grenzen = { ...basis, gras: Math.round(basis.gras * k), blumen: Math.round(basis.blumen * k), steine: Math.round(basis.steine * k) };
      const breite = rig?.viewWidth ?? 999;
      const roh = nahbildStand(breite, grafikStufe);
      const aus = roh.aus;
      const behalten = roh.behalten * knapp;
      stand.behalten = behalten; stand.aus = aus;
      const sichtbar = an && aus > 0.001 && rig?.projektion !== 'ortho' && !!land.kernNetz;
      gruppe.visible = sichtbar;
      if (!sichtbar) { stand.gras = stand.blumen = stand.steine = 0; return; }
      const netz = land.kernNetz;
      if (!abfrage || abfrageNetz !== netz) { abfrage = netzAbfrage(netz); abfrageNetz = netz; leeren(); }
      if (land.jahreszeit !== jahreszeit) { jahreszeit = land.jahreszeit; leeren(); }
      if (letzt.stufe && grafikStufe !== letzt.stufe) leeren();   // andere Dichte
      // Umkreis: so weit, wie der Ausschnitt reicht (hochkant tiefer), höchstens 1,3 Ausschnittbreiten
      const tief = (breite * (rig.screenH || 1) / (rig.screenW || 1)) / Math.max(0.35, Math.sin(rig.pitch ?? 1));
      const R = Math.min(breite * 1.2, 120, 0.78 * Math.max(breite, tief)) + ZELLE;
      const cx = rig.target.x, cz = rig.target.z;
      uniforms.uZiel.value.set(cx, R - ZELLE, cz);
      uniforms.uBehalten.value = behalten;
      uniforms.uAus.value = aus;
      uniforms.uZeit.value = zeit;
      uniforms.uPegel.value = land.pegel || 0;
      const w = land.licht?.zustand?.wetter?.wind;
      if (Number.isFinite(w)) uniforms.uWind.value = 0.25 + 0.75 * w;
      const neu = dirty || grafikStufe !== letzt.stufe || Math.hypot(cx - letzt.x, cz - letzt.z) > ZELLE * 0.5
        || Math.abs(R - letzt.r) > letzt.r * 0.08 || Math.abs(behalten - letzt.behalten) > 0.02;
      if (!neu) return;
      const t0 = performance.now();
      let fehlen = sammeln(cx, cz, R, Math.min(1, behalten + 0.001), grenzen);
      // Fehlende Zellen rechnen, nahe zuerst, höchstens 4 ms je Bild
      if (fehlen.length) {
        let k = 0;
        for (; k < fehlen.length && performance.now() - t0 < 4; k++) {
          const [ci, cj] = fehlen[k];
          zellen.set(ci * 100003 + cj, zelleBauen(ci, cj, { abfrage, jahreszeit, dichte: grenzen.dichte, frei }));
        }
        if (k) fehlen = sammeln(cx, cz, R, Math.min(1, behalten + 0.001), grenzen);
        if (zellen.size > 6000) leeren();
      }
      // Kapazität knapp: nächstes Mal dünner; viel Luft: langsam wieder dichter
      const voll = ARTEN.some((a) => stand[a] >= grenzen[a]);
      if (voll) { knapp = Math.max(0.1, knapp * 0.85); dirty = true; } else if (stand.gras < 0.7 * grenzen.gras && knapp < 1) { knapp = Math.min(1, knapp * 1.06); dirty = true; }
      stand.zellen = zellen.size; stand.offen = fehlen.length; stand.umkreis = Math.round(R); stand.bauMs = +(performance.now() - t0).toFixed(1);
      dirty = fehlen.length > 0;
      letzt = { x: cx, z: cz, r: R, behalten, stufe: grafikStufe };
    },
    entsorge() {
      szene.remove(gruppe);
      for (const m of Object.values(netze)) { m.geometry.dispose(); m.dispose(); }
      for (const m of Object.values(mats)) m.dispose();
      for (const g of Object.values(geos)) g.dispose();
    },
  };
  return api;
}
