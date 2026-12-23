#!/usr/bin/env node
// Abnahme-Übersicht über viele Zeitraffer-Läufe (eine Zeile je Küste und Gerät).
// Erwartet Unterordner <revier>-<küste>-<gerät>/ mit ergebnis-<gerät>.json (so legt sie
// .github/workflows/zeitraffer.yml ab). Schreibt abnahme.md in den Ordner und gibt sie aus.
//
//   node tools/zeitraffer/abnahme.cjs /pfad/zu/den/laeufen
const fs = require('fs');
const path = require('path');

const DIR = path.resolve(process.argv[2] || '.');
// Stufe 0 (lauf.cjs --stufe0 an) zählt zur ersten Gruppe
const GRUPPEN = [[0, 4], [5, 6], [7, 9]];
const ARTEN = ['steg', 'land', 'fest', 'haengt'];

const laeufe = [];
for (const d of fs.readdirSync(DIR).sort()) {
  const m = /^(ostsee|nordsee)-(\d+)-(\w+)$/.exec(d);
  if (!m) continue;
  const f = path.join(DIR, d, `ergebnis-${m[3]}.json`);
  if (!fs.existsSync(f)) { laeufe.push({ revier: m[1], kueste: +m[2], geraet: m[3], fehlt: true }); continue; }
  laeufe.push({ revier: m[1], kueste: +m[2], geraet: m[3], R: JSON.parse(fs.readFileSync(f, 'utf8')) });
}
laeufe.sort((a, b) => a.revier.localeCompare(b.revier) || a.geraet.localeCompare(b.geraet) || a.kueste - b.kueste);

const zaehle = (R, art) => GRUPPEN.map(([a, b]) => Object.values(R.treffer[art] || {}).filter((t) => t.stufe >= a && t.stufe <= b).length).join(' / ');
const md = ['# Zeitraffer-Abnahme', ''];
const c = laeufe.find((l) => l.R)?.R;
if (c) md.push(`Stand ${c.commit ?? 'lokal'}, Start ${c.start.slice(0, 16).replace('T', ' ')} UTC, Tempo ${c.tempo}. Fundzahlen je Stufengruppe 0-4 / 5-6 / 7-9 (verschiedene Boote oder Stellen).`, '');
const summe = { laeufe: 0, fertig: 0, fehler: 0, speichern: 0, speichernN: 0 };
let gruppe = null;
for (const l of laeufe) {
  const g = `${l.revier} ${l.geraet}`;
  if (g !== gruppe) {
    gruppe = g;
    md.push('', `## ${l.revier === 'ostsee' ? 'Ostsee' : 'Nordsee'} ${l.geraet}`, '',
      '| Küste | Stufe 1-9 erreicht an Tag (1 nur nach Stufe 0) | Ziel 6 | Ende | durch Steg | über Land | fest | hängt | Konsolenfehler | Speichern abw. | Quote % | min |',
      '|---|---|---|---|---|---|---|---|---|---|---|---|');
  }
  summe.laeufe++;
  if (l.fehlt) { md.push(`| ${l.kueste} | kein Ergebnis | | | | | | | | | | |`); continue; }
  const R = l.R; const v = R.verlauf; const z = v[v.length - 1] || {};
  const tage = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((s) => R.stufen.find((x) => x.stufe === s)?.tag ?? '-').join(' ');
  const ziel6 = v.find((x) => x.stufe === 6 && x.ziel?.ok)?.tag ?? '-';
  const fertig = z.stufe >= 8 && !/Zeit abgelaufen/.test(R.ende);
  if (fertig) summe.fertig++;
  const sp = R.speichern.filter((s) => s.abweichungen.length).length;
  summe.speichern += sp; summe.speichernN += R.speichern.length; summe.fehler += R.fehler.length;
  const quote = z.abgewiesen != null ? (100 * z.abgewiesen / (z.gaeste + z.abgewiesen)).toFixed(1) : '-';
  md.push(`| ${l.kueste} | ${tage} | ${ziel6} | ${fertig ? 'Stufe ' + z.stufe + ', Tag ' + z.tag : R.ende} | ${ARTEN.map((a) => zaehle(R, a)).join(' | ')} | ${R.fehler.length} | ${sp}/${R.speichern.length} | ${quote} | ${R.dauerMin} |`);
}
md.push('', `Zusammen: ${summe.fertig} von ${summe.laeufe} Läufen bis Stufe 8, ${summe.fehler} Konsolenfehler, Speichern ${summe.speichern} Abweichungen in ${summe.speichernN} Prüfungen.`, '');
const fehler = laeufe.filter((l) => l.R?.fehler.length);
if (fehler.length) {
  md.push('## Konsolenfehler', '');
  for (const l of fehler) for (const e of l.R.fehler.slice(0, 5)) md.push(`- ${l.revier} ${l.kueste} ${l.geraet}, ${e.wann}: ${e.text}${e.stack ? ' (' + e.stack + ')' : ''}`);
}
fs.writeFileSync(path.join(DIR, 'abnahme.md'), md.join('\n') + '\n');
console.log(md.join('\n'));
