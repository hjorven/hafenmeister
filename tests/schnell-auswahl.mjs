#!/usr/bin/env node
// Welche Browser-Tests laufen bei `bash tests/pruefen.sh --schnell`? (W2-35, Welle 1 tests I5)
//
//   node tests/schnell-auswahl.mjs [basis]      # Standard-Basis origin/main
//
// Gibt die Spec-Dateien (relativ zu tests/) zeilenweise aus:
// - immer der Kern: start.spec.mjs (Laden, Module, Bild) und spielschleife.spec.mjs (Boot kommt, zuweisen, kassieren),
// - jede geänderte Spec unter tests/specs/,
// - zu jeder geänderten Datei unter web/ die Specs mit passendem Namen (features/anfang.js und
//   features/anfang-regeln.js -> anfang.spec.mjs; Ordner ui/bauen/ -> bauen.spec.mjs) und die Specs, die das
//   Modul über window.hafenmeister ansprechen (ui/clip.js -> momente.spec.mjs mit `.clip`).
// Alles andere prüft der PR-Check auf GitHub (alle Specs auf fünf Geräten). Ziel: --schnell rund 6 min.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HIER, '..');
const KERN = ['start.spec.mjs', 'spielschleife.spec.mjs'];
// Endungen, die zum selben Feature gehören (anfang-regeln.js gehört zu anfang)
const ENDUNGEN = /-(regeln|daten|text|lage|bild|ui|wege|zahlen)$/;

function git(...args) {
  try { return execFileSync('git', args, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; }
}

export function geaenderteDateien(basis = 'origin/main') {
  const fest = git('diff', '--name-only', `${basis}...HEAD`);
  const offen = git('status', '--porcelain', '--untracked-files=all').split('\n').map((z) => z.slice(3).split(' -> ').pop());
  return [...new Set([...fest.split('\n'), ...offen].map((z) => z.trim()).filter(Boolean))];
}

const ORDNER = new Set(['js', 'web', 'css', 'features', 'ui', 'render', 'core', 'data', 'world', 'save', 'events', 'audio', 'regeln', 'zahlen', 'oberflaeche', 'landschaft', 'bootsansicht', 'boats', 'services', 'vendor']);

export function auswahl(dateien, specs, inhalt = () => '') {
  const namen = specs.map((s) => s.replace(/\.spec\.mjs$/, ''));
  const out = new Set(KERN.filter((k) => specs.includes(k)));
  for (const d of dateien) {
    if (d.startsWith('tests/specs/') && d.endsWith('.spec.mjs')) {
      const b = path.basename(d);
      if (specs.includes(b)) out.add(b);
      continue;
    }
    if (!d.startsWith('web/')) continue;
    const stamm = path.basename(d).replace(/\.(m?js|css|html|json)$/, '').replace(ENDUNGEN, '');
    const ordner = path.basename(path.dirname(d));
    const staemme = [stamm, ...(ORDNER.has(ordner) ? [] : [ordner])].filter((x) => x.length >= 4);
    for (const st of staemme) {
      for (const n of namen) {
        if (n === st || (n.length >= 4 && (st.startsWith(n + '-') || n.startsWith(st + '-')))) out.add(n + '.spec.mjs');
      }
      // Spec spricht das Modul an: g.clip, hafenmeister.leinen
      if (/^[a-z][a-z0-9]*$/.test(st)) {
        const re = new RegExp(`(?:hafenmeister|\\bg|\\bG)\\.${st}\\b`);
        for (const sp of specs) if (re.test(inhalt(sp))) out.add(sp);
      }
    }
  }
  return [...out].sort();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const specs = fs.readdirSync(path.join(HIER, 'specs')).filter((f) => f.endsWith('.spec.mjs')).sort();
  const inhalt = (sp) => fs.readFileSync(path.join(HIER, 'specs', sp), 'utf8');
  for (const s of auswahl(geaenderteDateien(process.argv[2] || 'origin/main'), specs, inhalt)) console.log('specs/' + s);
}
