// Code-Gesundheit (W2-01): Regeln, die bei 40 parallelen Paketen sonst langsam verwässern.
// Die Grenzen unten sind der Stand vom 23.12.2026 und dürfen nur sinken. Wer eine Zahl senkt (zum Beispiel
// eine Schleife auf game.onTick umstellt oder z-index auf eine Ebene), darf den Wert hier mit senken.
// Regeln und Gründe: docs/code-gesundheit.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');

function alle(ordner, endungen) {
  const aus = [];
  const lauf = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) lauf(p);
      else if (endungen.some((x) => e.name.endsWith(x))) aus.push(p);
    }
  };
  lauf(ordner);
  return aus.sort();
}
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');
const JS = alle(path.join(WEB, 'js'), ['.js']);
const CSS = alle(path.join(WEB, 'css'), ['.css']).concat(alle(path.join(WEB, 'js'), ['.css']));

// ------------------------------------------------------------------ 1. Große Dateien
// Über 60 KB wird eine Datei für parallele Pakete zum Engpass. Daten (web/js/data/) zählen nicht.
const GROSS_KB = 60;
const GROSSE_DATEIEN = new Set([
  'web/js/audio/audio.js',
  'web/js/features/dauerlieger.js',
  'web/js/render/boat-anim.js',
  'web/js/render/landschaft/natur.js',
  'web/js/render/services-besuch.js',
  'web/js/render/services-models.js',
  'web/js/save/save-panel.js',
  'web/js/sim.js',
]);

test(`keine neue Datei über ${GROSS_KB} KB in web/js und web/css (außer Daten)`, () => {
  const gross = [...JS, ...CSS]
    .filter((p) => !rel(p).startsWith('web/js/data/'))
    .filter((p) => fs.statSync(p).size > GROSS_KB * 1024)
    .map(rel);
  const neu = gross.filter((p) => !GROSSE_DATEIEN.has(p));
  assert.deepEqual(neu, [], `Neue Datei über ${GROSS_KB} KB: ${neu.join(', ')}. Bitte in Teile aufteilen (Beispiel web/js/ui/bauen/).`);
  assert.ok(gross.length <= GROSSE_DATEIEN.size);
});

// ------------------------------------------------------------------ 2. Eigene Bildschleifen
// Eine Funktion, die sich selbst mit requestAnimationFrame wieder einplant, ist eine eigene Bildschleife.
// Außerhalb von web/js/core/ und web/js/render/ sollen neue Module game.onTick (Spielzeit) oder game.uiTakt
// (Oberfläche, auch in der Pause, W2-03, docs/ui-takt.md) nutzen. Die bestehenden stehen hier (kurze Animationen,
// die von selbst enden); die Liste darf nur kürzer werden.
const SCHLEIFEN = new Set([
  'web/js/features/aufstieg.js:frame',
  'web/js/features/baggern.js:schritt',
  'web/js/features/momente.js:bild',
  'web/js/features/stimmung.js:bild',
  'web/js/main.js:schritt',
  'web/js/ui/input-touch.js:step',
  'web/js/ui/logbuch-bild.js:arbeite',
  'web/js/ui/touch-view.js:step',
]);

// Ende des Blocks, der bei Index i mit "{" beginnt (Zeichenketten und Kommentare übersprungen)
function blockEnde(s, i) {
  let tiefe = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '"' || c === "'" || c === '`') {
      for (j++; j < s.length && s[j] !== c; j++) if (s[j] === '\\') j++;
    } else if (c === '/' && s[j + 1] === '/') {
      j = s.indexOf('\n', j); if (j < 0) return s.length;
    } else if (c === '/' && s[j + 1] === '*') {
      j = s.indexOf('*/', j) + 1; if (j <= 0) return s.length;
    } else if (c === '{') tiefe++;
    else if (c === '}') { tiefe--; if (tiefe === 0) return j; }
  }
  return s.length;
}

export function bildschleifen(text) {
  const namen = new Set([...text.matchAll(/requestAnimationFrame\(\s*([A-Za-z_$][\w$]*)\s*\)/g)].map((m) => m[1]));
  const aus = [];
  for (const n of namen) {
    const def = new RegExp(`(?:function\\s+${n}\\s*\\(|(?:const|let|var)\\s+${n}\\s*=\\s*(?:async\\s*)?(?:function\\s*)?\\(?[^=;{]*\\)?\\s*=?>?\\s*)`, 'g');
    for (const m of text.matchAll(def)) {
      const auf = text.indexOf('{', m.index + m[0].length - 1);
      if (auf < 0) continue;
      const rumpf = text.slice(auf, blockEnde(text, auf) + 1);
      if (new RegExp(`requestAnimationFrame\\(\\s*${n}\\s*\\)`).test(rumpf)) { aus.push(n); break; }
    }
  }
  return aus.sort();
}

test('keine neue eigene Bildschleife (requestAnimationFrame) außerhalb von core/ und render/', () => {
  const gefunden = [];
  for (const p of JS) {
    const r = rel(p);
    if (r.startsWith('web/js/core/') || r.startsWith('web/js/render/')) continue;
    const text = fs.readFileSync(p, 'utf8');
    if (!text.includes('requestAnimationFrame')) continue;
    for (const n of bildschleifen(text)) gefunden.push(`${r}:${n}`);
  }
  const neu = gefunden.filter((x) => !SCHLEIFEN.has(x));
  assert.deepEqual(neu, [], `Neue Bildschleife: ${neu.join(', ')}. Bitte game.onTick nutzen (docs/code-gesundheit.md).`);
});

test('Erkennung der Bildschleifen: Selbstaufruf ja, einmaliges Bild nein', () => {
  assert.deepEqual(bildschleifen('function takt(t) { zeichne(); if (an) requestAnimationFrame(takt); }\nrequestAnimationFrame(takt);'), ['takt']);
  assert.deepEqual(bildschleifen('const s = (t) => { x++; requestAnimationFrame(s); };\nrequestAnimationFrame(s);'), ['s']);
  assert.deepEqual(bildschleifen('function lege() { el.style.top = "1px"; }\nrequestAnimationFrame(lege);'), []);
  assert.deepEqual(bildschleifen('requestAnimationFrame(() => requestAnimationFrame(r));'), []);
});

// ------------------------------------------------------------------ 2b. Dauer-Intervalle (W2-03)
// Ein setInterval, dessen Rückgabe niemand behält, läuft für immer, auch in der Pause und am Handy im Akku-Modus.
// Oberfläche nutzt game.uiTakt(fn, { alle }) (core/game.js). Kurze Wartezeiten mit clearInterval bleiben erlaubt.
// Ausnahme: save/pwa.js sieht stündlich nach einer neuen Fassung (auch im Hintergrund, kein Bild nötig).
const DAUER_INTERVALLE = new Set(['web/js/save/pwa.js']);

export function dauerIntervalle(text) {
  const ohne = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  let n = 0;
  for (const m of ohne.matchAll(/setInterval\(/g)) {
    const zeile = ohne.slice(ohne.lastIndexOf('\n', m.index) + 1, m.index);
    if (!/[=:]\s*$/.test(zeile)) n++;
  }
  return n;
}

test('keine neuen Dauer-Intervalle (setInterval ohne gemerkte Rückgabe)', () => {
  const gefunden = JS.filter((p) => dauerIntervalle(fs.readFileSync(p, 'utf8')) > 0).map(rel);
  const neu = gefunden.filter((x) => !DAUER_INTERVALLE.has(x));
  assert.deepEqual(neu, [], `Dauer-Intervall in ${neu.join(', ')}. Bitte game.uiTakt(fn, { alle }) nutzen (docs/ui-takt.md).`);
  assert.equal(dauerIntervalle('setInterval(takt, 250);'), 1);
  assert.equal(dauerIntervalle('const t = setInterval(() => { clearInterval(t); }, 100);'), 0);
  assert.equal(dauerIntervalle('a.b = setInterval(f, 50);'), 0);
  assert.equal(dauerIntervalle('// setInterval(alt, 250);'), 0);
});

// ------------------------------------------------------------------ 3. z-index ohne Ebene
// Seit W2-01 gibt es Ebenen als CSS-Variablen (web/css/base.css, docs/ui/ebenen.md). Gezählt werden
// feste Zahlen über 2 (0 bis 2 bleiben für Stapel innerhalb eines Elements erlaubt), in CSS-Dateien und
// in CSS, das Module als Text in den <head> schreiben, sowie style.zIndex = ... in JS.
const Z_GRENZE = 80;

export function zIndexOhneEbene(text) {
  let n = 0;
  for (const m of text.matchAll(/z-index\s*:\s*(-?\d+)/g)) if (Math.abs(Number(m[1])) > 2) n++;
  for (const m of text.matchAll(/zIndex\s*=\s*['"]?(-?\d+)/g)) if (Math.abs(Number(m[1])) > 2) n++;
  return n;
}

test(`z-index ohne Ebene: höchstens ${Z_GRENZE} Stellen, neue nur mit var(--ebene-...)`, () => {
  const je = [...JS, ...CSS].map((p) => [rel(p), zIndexOhneEbene(fs.readFileSync(p, 'utf8'))]).filter(([, n]) => n);
  const summe = je.reduce((a, [, n]) => a + n, 0);
  assert.ok(summe <= Z_GRENZE, `${summe} statt höchstens ${Z_GRENZE} z-index-Stellen ohne Ebene. Neue Regeln nehmen var(--ebene-...) (docs/ui/ebenen.md).`);
  assert.equal(zIndexOhneEbene('a { z-index: var(--ebene-meldung); } b { z-index: calc(var(--ebene-karte) + 1); } c { z-index: 1; }'), 0);
  assert.equal(zIndexOhneEbene('a { z-index: 25; } el.style.zIndex = "40";'), 2);
});

test('die Ebenen-Variablen stehen in web/css/base.css', () => {
  const base = fs.readFileSync(path.join(WEB, 'css', 'base.css'), 'utf8');
  for (const v of ['welt', 'schild', 'leiste', 'meldung', 'karte', 'fenster', 'feier', 'fehler']) {
    assert.match(base, new RegExp(`--ebene-${v}:\\s*\\d+;`), `--ebene-${v} fehlt`);
  }
});

// ------------------------------------------------------------------ 4. Sammelstellen
test('MODULES: Block "Welle 2" steht am Ende und ist alphabetisch', () => {
  const main = fs.readFileSync(path.join(WEB, 'js', 'main.js'), 'utf8');
  const liste = main.slice(main.indexOf('const MODULES = ['), main.indexOf('];', main.indexOf('const MODULES = [')));
  const i = liste.indexOf('// Welle 2');
  assert.ok(i > 0, 'Block "// Welle 2" fehlt in MODULES');
  const welle2 = [...liste.slice(i).matchAll(/^\s*'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(welle2, [...welle2].sort(), 'Zeilen im Block "Welle 2" bitte alphabetisch nach Pfad');
});

test('kein Ereignis "spielstand-geladen" mehr (Laden startet die Seite neu, docs/grundgeruest.md)', () => {
  const treffer = JS.filter((p) => fs.readFileSync(p, 'utf8').includes('spielstand-geladen')).map(rel);
  assert.deepEqual(treffer, []);
});

test('Spielzahlen nur in Teildateien: economy.js setzt zusammen, rechnet nichts', () => {
  const eco = fs.readFileSync(path.join(WEB, 'js', 'data', 'economy.js'), 'utf8');
  const ohneKommentare = eco.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  // Erlaubt sind Importe, die Liste der Abschnitte (Name oder Name: name) und format: 1
  const zeilen = ohneKommentare.split('\n').map((z) => z.trim()).filter(Boolean)
    .filter((z) => !/^import \w+ from '\.\/zahlen\/[\w-]+\.js';$/.test(z))
    .filter((z) => !/^[\w$]+(: [\w$]+)?,?$/.test(z))
    .filter((z) => !/^(export const ECONOMY = \{|\};|format: 1,|export default ECONOMY;)$/.test(z));
  assert.deepEqual(zeilen, [], 'In economy.js stehen nur Importe aus data/zahlen/ und die Liste der Abschnitte');
});
