// Bodenstruktur im Gelände-Shader (P102 Nahbild, V62): Wiese, Sand, Felder und Pflaster bekommen eine
// feine Struktur statt einer einfarbigen Fläche. Alles rechnet der Shader aus der Weltlage, ohne Textur.
//
// Detailstufen ohne Umschalten: Jede Struktur hat eine Größe in Metern und blendet sich aus, sobald ein
// Bildpunkt größer ist als etwa ein Drittel davon (fwidth der Weltlage). Weit heraus bleiben nur die großen
// Flecken (satte und trockene Stellen, 20 bis 60 m), nah kommen Büschel (3 m), Körnung (0,5 m), Furchen
// auf den Feldern (1,4 m), Rippel im Sand und Watt (0,9 m) und Pflastersteine (0,6 m) dazu.
// Das flimmert nicht, weil nichts feiner gezeichnet wird, als ein Bildpunkt zeigen kann.
//
// Bodenart je Ecke als vec4 'bodenArt' (Gewichte, an Grenzen weich gemischt):
//   x Wiese und Gras   y Sand, Düne, Watt   z Acker und Felder (Furchen)   w Pflaster
import * as THREE from 'three';

const GRAS = new Set(['gras', 'wiese', 'weide', 'dorf', 'deich', 'deichkrone', 'salzwiese', 'waldboden', 'schilfrand', 'duenengras', 'heide']);
const SAND = new Set(['sand', 'duene', 'watt', 'strand']);
const FELD = new Set(['raps', 'korn', 'acker']);
const PFLASTER = new Set(['pflaster']);

/** Gewichte [gras, sand, feld, pflaster] einer Bodenart. Andere Arten (Weg, Fels, Kliff) bekommen nur die Körnung. */
export function bodenArt(typ) {
  return [GRAS.has(typ) ? 1 : 0, SAND.has(typ) ? 1 : 0, FELD.has(typ) ? 1 : 0, PFLASTER.has(typ) ? 1 : 0];
}

/** Bodenarten, auf denen Gras wächst (auch für das Nahbild). */
export const GRAS_ARTEN = GRAS;

const NOISE = /* glsl */`
varying vec3 vBodenWelt;
varying vec4 vBodenArt;
uniform vec2 uFeldRichtung;
uniform float uBodenFein;
float bHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float bNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(bHash(i), bHash(i + vec2(1.0, 0.0)), u.x), mix(bHash(i + vec2(0.0, 1.0)), bHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
// Sichtbarkeit einer Struktur der Größe groesse (m) bei fw Metern je Bildpunkt
const mat2 B_DREH1 = mat2(0.80, -0.60, 0.60, 0.80);
const mat2 B_DREH2 = mat2(0.34, 0.94, -0.94, 0.34);
float bSicht(float groesse, float fw) { return 1.0 - smoothstep(groesse * 0.12, groesse * 0.4, fw); }
`;

const FRAGMENT = /* glsl */`
{
  vec2 p = vBodenWelt.xz;
  float fw = max(length(fwidth(p)), 1e-4);
  float gras = vBodenArt.x, sand = vBodenArt.y, feld = vBodenArt.z, pfl = vBodenArt.w;
  vec3 c = diffuseColor.rgb;
  // Große Flecken: satte und trockene Stellen, immer sichtbar (gedrehte Lagen, damit kein Raster durchscheint)
  float wn = bNoise(p / 31.0 + 3.0);
  vec2 w = vec2(wn, 1.0 - wn) * 18.0;
  float g1 = bNoise(B_DREH1 * (p + w) / 23.0), g2 = bNoise(B_DREH2 * (p - w) / 61.0 + 17.0);
  float gross = (g1 - 0.5) * 0.10 + (g2 - 0.5) * 0.08;
  float trocken = smoothstep(0.45, 0.85, g2 * 0.6 + g1 * 0.4);
  vec3 grasC = mix(c * vec3(0.90, 0.98, 0.88), c * vec3(1.10, 1.05, 0.80), trocken);
  c = mix(c, grasC, gras);
  c *= 1.0 + gross;
  // Büschel und Kleeflecken (3 m), zwei gedrehte Lagen, weich. Feinere Lagen nur, wo sie sichtbar sind
  // (die Abfrage spart am Handy die Rechnung für weit entfernte Bildpunkte).
  float sm = bSicht(3.0, fw) * uBodenFein;
  if (sm > 0.0) {
    vec2 pw = p + w * 0.15;
    float m = bNoise(B_DREH1 * pw / 2.7 + 5.0) * 0.6 + bNoise(B_DREH2 * pw / 1.3 + 7.0) * 0.4;
    c *= 1.0 - (m - 0.5) * 0.24 * sm * (gras + 0.4 * sand + 0.5 * feld);
    // Furchen auf Feldern (1,4 m) quer zur Feldrichtung
    if (feld > 0.0) {
      float furche = 0.5 + 0.5 * sin(dot(p, uFeldRichtung) * 4.488);
      c *= 1.0 - feld * bSicht(1.4, fw) * uBodenFein * (furche * furche * 0.16);
    }
    // Rippel in Sand und Watt (0,9 m), leicht gewellt
    if (sand > 0.0) {
      float r = sin(dot(p, vec2(0.83, 0.55)) * 6.98 + bNoise(p / 4.0) * 5.0);
      c *= 1.0 - sand * bSicht(0.9, fw) * uBodenFein * (smoothstep(0.3, 1.0, r) * 0.07);
    }
    // Körnung (0,5 m): Halme, Sandkörner, Kies
    float sf = bSicht(0.5, fw) * uBodenFein;
    if (sf > 0.0) {
      float f = bNoise(B_DREH2 * p / 0.17 + 9.0);
      c *= 1.0 + sf * (f - 0.5) * (0.22 * gras + 0.08 * sand + 0.08);
    }
    // Pflaster (0,6 m): Fugen und Steine mit eigener Farbe
    if (pfl > 0.0) {
      vec2 zelle = p / 0.6;
      vec2 versatz = vec2(floor(zelle.y) * 0.5, 0.0);
      vec2 q = abs(fract(zelle + versatz) - 0.5);
      float fuge = smoothstep(0.40, 0.48, max(q.x, q.y));
      float stein = bHash(floor(zelle + versatz)) - 0.5;
      c *= 1.0 - pfl * bSicht(0.6, fw) * uBodenFein * (fuge * 0.18 - stein * 0.08);
    }
  }
  diffuseColor.rgb = c;
}
`;

/**
 * Automatische Tests (navigator.webdriver) zeichnen die Struktur nur mit ?nahbild=an: Die Software-Grafik
 * der CI braucht dafür am PC etwa doppelt so lange je Bild, und die Tests prüfen das Spiel, nicht den Boden.
 */
export function bodenStrukturAn() {
  const g = globalThis;
  if (g.navigator?.webdriver !== true) return true;
  return /[?&]nahbild=an(&|$)/.test(g.location?.search ?? '');
}

/**
 * Hängt die Bodenstruktur an ein MeshLambertMaterial des Geländes.
 * fein: 0 nur große Flecken (Akku), 1 alle Strukturen.
 * feldDreh: Drehung der Felder in Planeinheiten (vielfalt.js bild.feld.dreh).
 */
export function bodenMaterial(mat, { fein = 1, feldDreh = 0 } = {}) {
  if (!bodenStrukturAn()) return mat;
  // Planachsen: x = px * U, z = -py * U. Furchen laufen längs der Feldlänge, also quer zu b = -px*s + py*c.
  const s = Math.sin(feldDreh), co = Math.cos(feldDreh);
  const uniforms = {
    uFeldRichtung: { value: new THREE.Vector2(-s, -co) },
    uBodenFein: { value: fein },
  };
  mat.userData.boden = uniforms;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFeldRichtung = uniforms.uFeldRichtung;
    shader.uniforms.uBodenFein = uniforms.uBodenFein;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 bodenArt;\nvarying vec3 vBodenWelt;\nvarying vec4 vBodenArt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBodenWelt = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvBodenArt = bodenArt;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${FRAGMENT}`);
  };
  mat.customProgramCacheKey = () => 'boden-v1';
  return mat;
}
