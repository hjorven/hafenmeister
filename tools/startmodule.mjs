// Welche JavaScript-Dateien braucht das Spiel beim Start? (W2-36, Welle 1 leistung B6)
//
// Der Browser entdeckt Module Stufe für Stufe: erst main.js, dann dessen Importe, dann deren Importe ...
// Die Kette ist 15 Stufen tief; bei 150 ms Laufzeit (Handy unterwegs) kostete allein das Warten über 2 s.
// Mit <link rel="modulepreload"> für jede Startdatei lädt der Browser alle gleichzeitig.
//
// Startdateien = js/main.js, alle Dateien aus MODULES in main.js, und alles, was davon statisch
// importiert wird (import ... from, export ... from, import '...'), samt Three.js über die Importmap.
// Dynamische import()-Aufrufe zählen nicht: die laden mit Absicht erst bei Bedarf (z. B. die Karten der
// echten Küsten, data/kuesten-vorbilder.js).
//
// Aufruf (macht tools/offline-liste.mjs beim Bau der Seite):
//   node tools/startmodule.mjs _site            Liste ausgeben
//   node tools/startmodule.mjs _site --schreiben  Links in _site/index.html eintragen
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const STATISCH = /^[ \t]*(?:import|export)\b[^;'"`]*?\bfrom\s*['"]([^'"]+)['"]/gm;
const NUR_IMPORT = /^[ \t]*import\s*['"]([^'"]+)['"]/gm;

/** Importmap aus index.html: { 'three': 'vendor/...', 'three/addons/': 'vendor/.../' } (relativ zum Ordner). */
export function importmapLesen(html) {
  const m = html.match(/<script type="importmap">([\s\S]*?)<\/script>/);
  if (!m) return {};
  const imports = JSON.parse(m[1]).imports ?? {};
  return Object.fromEntries(Object.entries(imports).map(([k, v]) => [k, v.replace(/^\.\//, '')]));
}

/** Auflösen eines Imports von Datei rel (Pfad relativ zum Ordner, mit /). null: nicht auflösbar. */
function aufloesen(spec, rel, map) {
  if (spec.startsWith('./') || spec.startsWith('../')) return path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec));
  if (map[spec]) return map[spec];
  for (const [k, v] of Object.entries(map)) if (k.endsWith('/') && spec.startsWith(k)) return v + spec.slice(k.length);
  return null;
}

/** MODULES-Liste aus main.js (dynamisch geladen, aber jedes Mal beim Start). */
export function modulesAusMain(text) {
  const m = text.match(/const MODULES = \[([\s\S]*?)\n\];/);
  if (!m) return [];
  const block = m[1].split('\n').map((z) => z.replace(/\/\/.*$/, '')).join('\n');
  return [...block.matchAll(/['"](\.[^'"]+\.js)['"]/g)].map((x) => x[1]);
}

/**
 * Alle Startdateien im Ordner (z. B. _site oder web), Reihenfolge: Breitensuche ab main.js.
 * Rückgabe { dateien: ['js/main.js', ...], fehlen: ['js/x.js (aus js/y.js)', ...] }.
 */
export function startmodule(ordner) {
  const html = fs.readFileSync(path.join(ordner, 'index.html'), 'utf8');
  const map = importmapLesen(html);
  const start = 'js/main.js';
  const gesehen = new Set([start]);
  const reihe = [start];
  const fehlen = [];
  for (let i = 0; i < reihe.length; i++) {
    const rel = reihe[i];
    const voll = path.join(ordner, rel);
    if (!fs.existsSync(voll)) { fehlen.push(rel); continue; }
    const text = fs.readFileSync(voll, 'utf8');
    const specs = [...text.matchAll(STATISCH), ...text.matchAll(NUR_IMPORT)].map((x) => x[1]);
    if (rel === start) specs.push(...modulesAusMain(text));
    for (const spec of specs) {
      const ziel = aufloesen(spec, rel, map);
      if (!ziel) { fehlen.push(`${spec} (aus ${rel})`); continue; }
      if (gesehen.has(ziel)) continue;
      gesehen.add(ziel);
      reihe.push(ziel);
    }
  }
  return { dateien: reihe, fehlen };
}

/** Schreibt die modulepreload-Links vor das Hauptskript in index.html (ersetzt frühere). Gibt die Anzahl zurück. */
export function preloadSchreiben(ordner) {
  const datei = path.join(ordner, 'index.html');
  let html = fs.readFileSync(datei, 'utf8');
  const { dateien, fehlen } = startmodule(ordner);
  if (fehlen.length) throw new Error(`startmodule: nicht gefunden: ${fehlen.join(', ')}`);
  html = html.replace(/[ \t]*<link rel="modulepreload"[^>]*>\n/g, '');
  const ziel = /([ \t]*)<script type="module" src="js\/main\.js"><\/script>/;
  const m = html.match(ziel);
  if (!m) throw new Error('startmodule: <script type="module" src="js/main.js"> fehlt in index.html');
  // Three.js zuerst (größte Dateien), sonst Reihenfolge der Entdeckung
  const sortiert = [...dateien.filter((d) => d.startsWith('vendor/')), ...dateien.filter((d) => !d.startsWith('vendor/'))];
  const links = sortiert.map((d) => `${m[1]}<link rel="modulepreload" href="${d}">\n`).join('');
  html = html.replace(ziel, `${links}${m[0]}`);
  fs.writeFileSync(datei, html);
  return sortiert.length;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ordner = path.resolve(process.argv[2] || '_site');
  if (process.argv.includes('--schreiben')) {
    console.log(`modulepreload: ${preloadSchreiben(ordner)} Startdateien in ${path.join(ordner, 'index.html')}`);
  } else {
    const { dateien, fehlen } = startmodule(ordner);
    console.log(dateien.join('\n'));
    if (fehlen.length) { console.error(`Nicht gefunden: ${fehlen.join(', ')}`); process.exitCode = 1; }
  }
}
