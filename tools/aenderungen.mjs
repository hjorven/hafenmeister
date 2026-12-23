// Sammelt die Einträge für "Was ist neu im Spiel" (docs/aenderungen.md).
//
// Seit Welle 2 (W2-01) schreibt jeder PR seine Zeilen in eine eigene Datei
// docs/aenderungen/neu/<thema>.md statt in docs/aenderungen.md. So stoßen 40 parallele Pakete nicht in
// derselben Datei zusammen. Aufbau einer Datei (Datum im Kopf, darunter die Zeilen wie bisher):
//
//   ---
//   datum: 23.12.2026
//   ---
//   - Eine Zeile pro Änderung, in Spielersprache, ohne Dateinamen.
//
// Aufrufe:
//   node tools/aenderungen.mjs                 # ganze Liste (alte Datei plus neue Einträge) ausgeben
//   node tools/aenderungen.mjs --pruefen       # nur prüfen, ob alle Dateien in neu/ richtig aufgebaut sind
//   node tools/aenderungen.mjs --seite <datei> # ganze Liste in eine Datei schreiben (beim Deploy,
//                                              # tools/build-pages.sh: _site/aenderungen.md)
//   node tools/aenderungen.mjs --schreiben     # neue Einträge fest in docs/aenderungen.md übernehmen und
//                                              # die Dateien in neu/ löschen (Aufräum-Paket, nicht je PR)
//
// Die Kopfzeile "Stand: ..." rechnet das Werkzeug aus dem neuesten Datum aus, niemand pflegt sie von Hand.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATEI = path.join(ROOT, 'docs', 'aenderungen.md');
const NEU = path.join(ROOT, 'docs', 'aenderungen', 'neu');

const DATUM = /^(\d{2})\.(\d{2})\.(\d{4})$/;

function datumWert(text) {
  const m = DATUM.exec(text);
  return m ? Number(m[3] + m[2] + m[1]) : 0;
}

// Liest eine Datei aus neu/. Gibt { datum, zeilen } zurück oder wirft mit verständlichem Grund.
export function leseNeu(text, name = 'Datei') {
  const teile = text.replace(/\r\n/g, '\n').split('\n');
  if (teile[0].trim() !== '---') throw new Error(`${name}: erste Zeile muss "---" sein`);
  const ende = teile.indexOf('---', 1);
  if (ende < 0) throw new Error(`${name}: Kopf endet nicht mit "---"`);
  const kopf = Object.fromEntries(teile.slice(1, ende)
    .map((z) => z.split(':'))
    .filter((p) => p.length >= 2)
    .map(([k, ...v]) => [k.trim(), v.join(':').trim()]));
  if (!DATUM.test(kopf.datum ?? '')) throw new Error(`${name}: "datum: TT.MM.JJJJ" fehlt im Kopf`);
  const zeilen = [];
  for (const z of teile.slice(ende + 1)) {
    if (!z.trim()) continue;
    if (z.startsWith('- ')) zeilen.push(z);
    else if (/^\s+\S/.test(z) && zeilen.length) zeilen[zeilen.length - 1] += '\n' + z;
    else throw new Error(`${name}: Zeile "${z.slice(0, 40)}" beginnt nicht mit "- "`);
  }
  if (!zeilen.length) throw new Error(`${name}: keine Zeile mit "- " gefunden`);
  return { datum: kopf.datum, zeilen };
}

export function neueEintraege(ordner = NEU) {
  if (!fs.existsSync(ordner)) return [];
  return fs.readdirSync(ordner).filter((n) => n.endsWith('.md') && n !== 'LIESMICH.md').sort()
    .map((n) => ({ name: n, ...leseNeu(fs.readFileSync(path.join(ordner, n), 'utf8'), n) }));
}

// Zerlegt docs/aenderungen.md in Vorspann (Titel, Stand, Regel) und Abschnitte "## Datum".
export function zerlege(text) {
  const teile = text.split(/\n(?=## )/);
  const vorspann = teile.shift();
  const abschnitte = teile.map((t) => {
    const [kopf, ...rest] = t.split('\n');
    return { kopf: kopf.replace(/^## /, '').trim(), koerper: rest.join('\n').replace(/\s+$/, '') };
  });
  return { vorspann, abschnitte };
}

// Setzt alte Datei und neue Einträge zusammen. Neue Zeilen stehen oben im Abschnitt ihres Datums.
export function zusammen(alt, neu) {
  const { vorspann, abschnitte } = zerlege(alt);
  const nachDatum = new Map();
  for (const e of neu) {
    if (!nachDatum.has(e.datum)) nachDatum.set(e.datum, []);
    nachDatum.get(e.datum).push(...e.zeilen);
  }
  for (const [datum, zeilen] of nachDatum) {
    const da = abschnitte.find((a) => a.kopf === datum);
    if (da) da.koerper = '\n' + zeilen.join('\n') + da.koerper.replace(/^\n?/, '\n');
    else abschnitte.push({ kopf: datum, koerper: '\n' + zeilen.join('\n') });
  }
  // Neueste oben; Abschnitte mit Zusatz ("12.11.2026, früh") behalten ihre Reihenfolge untereinander
  const sortiert = abschnitte
    .map((a, i) => ({ a, i, w: datumWert(a.kopf.split(',')[0].trim()) }))
    .sort((x, y) => (y.w - x.w) || (x.i - y.i))
    .map((x) => x.a);
  const neuestes = sortiert.find((a) => datumWert(a.kopf.split(',')[0].trim()))?.kopf.split(',')[0].trim();
  const kopf = vorspann.replace(/^Stand: [^.]*?\d{2}\.\d{2}\.\d{4}[^.]*?\.(?: Status: gepflegt\.)?/m,
    `Stand: ${neuestes ?? 'unbekannt'}. Status: gepflegt.`);
  return kopf.replace(/\s+$/, '') + '\n\n' + sortiert.map((a) => `## ${a.kopf}\n${a.koerper}\n`).join('\n');
}

function main(args) {
  const neu = neueEintraege();
  if (args[0] === '--pruefen') {
    console.log(`Was ist neu: ${neu.length} Datei(en) in docs/aenderungen/neu/ in Ordnung.`);
    return;
  }
  const text = zusammen(fs.readFileSync(DATEI, 'utf8'), neu);
  if (args[0] === '--seite') {
    if (!args[1]) throw new Error('--seite braucht eine Zieldatei');
    fs.writeFileSync(args[1], text);
    console.log(`Was ist neu: ${args[1]} mit ${neu.length} neuen Datei(en) geschrieben.`);
  } else if (args[0] === '--schreiben') {
    fs.writeFileSync(DATEI, text);
    for (const e of neu) fs.unlinkSync(path.join(NEU, e.name));
    console.log(`docs/aenderungen.md: ${neu.length} Datei(en) übernommen und gelöscht.`);
  } else {
    process.stdout.write(text);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)); } catch (err) { console.error(err.message); process.exit(1); }
}
