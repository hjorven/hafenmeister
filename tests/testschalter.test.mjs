// Testschalter in der Adresse (W2-35, Welle 1 code C7 und tests I3): Jeder Zusatz, den das Spiel aus der
// Adresse liest (?stufe=, ?testtempo=, ?havarie= ...), steht in der Tabelle in docs/tests.md, Abschnitt
// "Testmodus und Adresszusätze", und jeder Zusatz der Tabelle wird im Spiel noch gelesen.
//
// Gefunden wird ein Schalter in web/js/** so:
// - `x.get('name')` oder `x.has('name')`, wenn x aus `new URLSearchParams(...)` stammt (auch `q?.get`),
// - `new URLSearchParams(...).get('name')` direkt,
// - eine eigene Lese-Hilfe `const lies = (k) => ... URLSearchParams ... .get(k)` mit `lies('name')`,
// - ein regulärer Ausdruck auf die Adresse: /[?&]name=/.
// Neuer Schalter? In docs/tests.md eintragen (Zeile beginnt mit | `?name=...`). Nur die Pixel-Fassung
// (web/pixel/) hat eine eigene Tabelle und wird hier nicht geprüft.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JS = path.join(REPO, 'web', 'js');

function* dateien(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) yield* dateien(p);
    else if (p.endsWith('.js')) yield p;
  }
}

/** Alle Schalter, die das Spiel liest: Map name -> Set der Dateien (relativ zu web/js). */
export function schalterImCode(wurzel = JS) {
  const funde = new Map();
  for (const f of dateien(wurzel)) {
    const src = fs.readFileSync(f, 'utf8');
    if (!/location\.search|URLSearchParams/.test(src)) continue;
    const rel = path.relative(wurzel, f).split(path.sep).join('/');
    const add = (n) => { if (!funde.has(n)) funde.set(n, new Set()); funde.get(n).add(rel); };
    const vars = new Set();
    for (const m of src.matchAll(/(\w+)\s*=[^;\n]*new URLSearchParams/g)) vars.add(m[1]);
    const hilfen = new Set();
    for (const m of src.matchAll(/(?:const|let)\s+(\w+)\s*=\s*\(?\s*\w+\s*\)?\s*=>[^\n]*URLSearchParams[^\n]*\.get\(/g)) hilfen.add(m[1]);
    for (const m of src.matchAll(/(\w+|\))\s*\??\.(?:get|has)\(\s*'([\w-]+)'\s*\)/g)) {
      if (m[1] === ')' ? /URLSearchParams\([^)]*\)\s*$/.test(src.slice(0, m.index + 1)) : vars.has(m[1])) add(m[2]);
    }
    for (const h of hilfen) for (const m of src.matchAll(new RegExp(`\\b${h}\\(\\s*'([\\w-]+)'\\s*\\)`, 'g'))) add(m[1]);
    for (const m of src.matchAll(/\[\?&\]([\w-]+)=/g)) add(m[1]);
  }
  return funde;
}

/** Schalter in der Tabelle von docs/tests.md (Hauptspiel): Zeilen, die mit | `?name beginnen. */
export function schalterInDoku() {
  const md = fs.readFileSync(path.join(REPO, 'docs', 'tests.md'), 'utf8');
  const teil = md.split('## Testmodus und Adresszusätze')[1]?.split('**Pixel-Fassung**')[0] ?? '';
  const namen = new Set();
  for (const z of teil.split('\n')) {
    const m = /^\|\s*`\?([\w-]+)/.exec(z);
    if (!m) continue;
    namen.add(m[1]);
    // Zweitnamen in den Spalten Zusatz und Werte: `?qualitaet=` (auch `?quality=`)
    const zellen = z.split('|').slice(1, 3).join('|');
    for (const w of zellen.matchAll(/`\?([\w-]+)/g)) namen.add(w[1]);
  }
  return namen;
}

test('jeder Adresszusatz aus web/js steht in docs/tests.md', () => {
  const code = schalterImCode();
  const doku = schalterInDoku();
  assert.ok(code.size >= 35, `nur ${code.size} Schalter gefunden: Suche kaputt?`);
  const fehlt = [...code.keys()].filter((n) => !doku.has(n)).sort();
  assert.deepEqual(fehlt.map((n) => `?${n}= (${[...code.get(n)].join(', ')})`), [],
    'Diese Zusätze liest das Spiel, sie fehlen aber in docs/tests.md "Testmodus und Adresszusätze"');
});

test('jeder Adresszusatz in docs/tests.md wird im Spiel noch gelesen', () => {
  const code = schalterImCode();
  const tot = [...schalterInDoku()].filter((n) => !code.has(n)).sort();
  assert.deepEqual(tot, [], 'Diese Zusätze stehen in docs/tests.md, das Spiel liest sie aber nicht (mehr)');
});

test('die Suche findet alle Schreibweisen', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-schalter-'));
  try {
    fs.writeFileSync(path.join(d, 'a.js'), [
      "const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;",
      "if (q?.get('eins') === 'x') {}",
      "const p = new URLSearchParams(location.search); p.has('zwei');",
      "const n = new URLSearchParams(location.search).get('drei');",
      "const lies = (k) => { try { return new URLSearchParams(location.search).get(k); } catch { return null; } };",
      "lies('vier');",
      'if (/[?&]fuenf=aus\\b/.test(location.search)) {}',
      "const m = new Map(); m.get('kein-schalter');",
    ].join('\n'));
    assert.deepEqual([...schalterImCode(d).keys()].sort(), ['drei', 'eins', 'fuenf', 'vier', 'zwei']);
  } finally {
    fs.rmSync(d, { recursive: true, force: true });
  }
});
