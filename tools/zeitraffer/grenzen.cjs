#!/usr/bin/env node
// Verkehrsabnahme mit Grenzen (docs/spielidee.md Abschnitt 7.2, Paket P90): prüft jeden Zeitraffer-Lauf
// (Ordner wie bei abnahme.cjs: <revier>-<küste>-<gerät>/ergebnis-<gerät>.json) gegen feste Grenzen je
// Stufengruppe, schreibt grenzen.md und grenzen.json in den Ordner und endet mit Code 1, wenn ein Lauf
// eine Grenze reißt.
//
//   node tools/zeitraffer/grenzen.cjs /pfad/zu/den/laeufen [--nur-bericht]
//
// Grenzen je Lauf und Stufengruppe (1-4, 5-6, 7-8, 9-10, 11-20):
//   hängt höchstens 5, fest höchstens 5, über Land und durch Steg 0 dauerhaft und höchstens 2 kurz,
//   Speichern abweichend 0 (je Lauf).
// "Dauerhaft": dasselbe Boot steht in mindestens DAUERHAFT_FOLGE Proben nacheinander über Land oder im Steg.
// Proben kommen alle 2 s Echtzeit, bei Tempo 150 bis 400 also alle 5 bis 13 Spielminuten; zweimal
// nacheinander heißt, das Boot war mindestens so lange dort oder kam immer wieder dahin. "Kurz": nur in
// einzelnen Proben (ein Augenblick im Pulk, beim Drehen an der Molenspitze).
//
// Ältere Läufe ohne R.jeBoot (vor P90): Fundzahlen aus R.treffer je Boot zusammengezählt, "dauerhaft" ab
// DAUERHAFT_FOLGE Proben insgesamt (nicht unbedingt nacheinander). Steht so im Bericht.
const fs = require('fs');
const path = require('path');

const GRENZE = { haengt: 5, fest: 5, landKurz: 2, stegKurz: 2, landDauer: 0, stegDauer: 0, speichern: 0 };
const DAUERHAFT_FOLGE = 2;
const GRUPPEN = [[1, 4], [5, 6], [7, 8], [9, 10], [11, 20]];
const gruppeVon = (s) => GRUPPEN.findIndex(([a, b]) => s >= a && s <= b);
const gName = (i) => `${GRUPPEN[i][0]}-${GRUPPEN[i][1]}`;

/** Ein Lauf: Zählungen je Stufengruppe und die Boote über Land / im Steg. */
function pruefeLauf(R) {
  const g = GRUPPEN.map(() => ({ haengt: 0, fest: 0, landKurz: 0, landDauer: 0, stegKurz: 0, stegDauer: 0, dauerBoote: [] }));
  for (const t of Object.values(R.treffer.haengt || {})) { const i = gruppeVon(t.stufe); if (i >= 0) g[i].haengt++; }
  for (const t of Object.values(R.treffer.fest || {})) { const i = gruppeVon(t.stufe); if (i >= 0) g[i].fest++; }
  const alt = !R.jeBoot;
  for (const art of ['land', 'steg']) {
    let boote = R.jeBoot?.[art];
    if (!boote) {
      // Rückfall: je Boot-id zusammenzählen (der Schlüssel beginnt mit der id, danach Größe und Zustand)
      boote = {};
      for (const [n, t] of Object.entries(R.treffer[art] || {})) {
        const id = n.split(' ')[0];
        const b = (boote[id] ||= { mal: 0, folge: 0, stufe: t.stufe, erst: t.erst, p: t.p, wer: n, bild: t.bild ?? null });
        b.mal += t.mal; b.folge = b.mal; if (!b.bild && t.bild) b.bild = t.bild;
      }
    }
    for (const [id, b] of Object.entries(boote)) {
      const i = gruppeVon(b.stufe); if (i < 0) continue;
      if (b.folge >= DAUERHAFT_FOLGE) { g[i][art + 'Dauer']++; g[i].dauerBoote.push({ art, id, ...b }); } else g[i][art + 'Kurz']++;
    }
  }
  const speichern = (R.speichern || []).filter((s) => s.abweichungen?.length).length;
  const verstoesse = [];
  g.forEach((x, i) => {
    for (const k of ['haengt', 'fest', 'landKurz', 'landDauer', 'stegKurz', 'stegDauer']) if (x[k] > GRENZE[k]) verstoesse.push({ gruppe: gName(i), wert: k, ist: x[k], grenze: GRENZE[k] });
  });
  if (speichern > GRENZE.speichern) verstoesse.push({ gruppe: 'alle', wert: 'speichern', ist: speichern, grenze: GRENZE.speichern });
  return { gruppen: g, speichern, speichernN: (R.speichern || []).length, verstoesse, alt };
}

const WERTNAME = { haengt: 'hängt', fest: 'fest', landKurz: 'über Land kurz', landDauer: 'über Land dauerhaft', stegKurz: 'durch Steg kurz', stegDauer: 'durch Steg dauerhaft', speichern: 'Speichern abweichend' };

function main() {
  const args = process.argv.slice(2);
  const DIR = path.resolve(args.find((a) => !a.startsWith('--')) || '.');
  const nurBericht = args.includes('--nur-bericht');
  const laeufe = [];
  for (const d of fs.readdirSync(DIR).sort()) {
    const m = /^(ostsee|nordsee)-(\d+)-(\w+)$/.exec(d);
    if (!m) continue;
    const f = path.join(DIR, d, `ergebnis-${m[3]}.json`);
    const l = { ordner: d, revier: m[1], kueste: +m[2], geraet: m[3] };
    if (!fs.existsSync(f)) { laeufe.push({ ...l, fehlt: true }); continue; }
    const R = JSON.parse(fs.readFileSync(f, 'utf8'));
    laeufe.push({ ...l, commit: R.commit, stufe: R.verlauf?.at(-1)?.stufe ?? null, ...pruefeLauf(R) });
  }
  laeufe.sort((a, b) => a.revier.localeCompare(b.revier) || a.kueste - b.kueste || a.geraet.localeCompare(b.geraet));
  if (!laeufe.length) { console.error('Keine Läufe in ' + DIR); process.exit(2); }

  const genutzt = GRUPPEN.map((_, i) => i).filter((i) => laeufe.some((l) => (l.stufe ?? 0) >= GRUPPEN[i][0]));
  const md = ['# Verkehrsabnahme mit Grenzen', ''];
  const c = laeufe.find((l) => l.commit)?.commit;
  md.push(`Stand ${c ?? 'lokal'}. Grenzen je Lauf und Stufengruppe (docs/spielidee.md 7.2): hängt <= ${GRENZE.haengt}, fest <= ${GRENZE.fest}, über Land und durch Steg 0 dauerhaft (dasselbe Boot in ${DAUERHAFT_FOLGE} Proben nacheinander) und <= ${GRENZE.landKurz} kurz, Speichern abweichend 0.`, '');
  if (laeufe.some((l) => l.alt)) md.push('Hinweis: Läufe ohne Folge je Boot (vor P90) zählen "dauerhaft" nach Proben insgesamt.', '');
  const ok = laeufe.filter((l) => !l.fehlt && !l.verstoesse.length).length;
  md.push(`**${ok} von ${laeufe.length} Läufen innerhalb aller Grenzen.**`, '');
  md.push('Zellen: hängt / fest / Land kurz+dauerhaft / Steg kurz+dauerhaft, fett = über der Grenze.', '');
  md.push(`| Lauf | ${genutzt.map((i) => 'Stufe ' + gName(i)).join(' | ')} | Speichern | Ergebnis |`, `|---|${genutzt.map(() => '---|').join('')}---|---|`);
  const fett = (v, gr) => (v > gr ? `**${v}**` : `${v}`);
  for (const l of laeufe) {
    if (l.fehlt) { md.push(`| ${l.ordner} | ${genutzt.map(() => '').join(' | ')} | | kein Ergebnis |`); continue; }
    const z = genutzt.map((i) => { const x = l.gruppen[i]; return `${fett(x.haengt, GRENZE.haengt)} / ${fett(x.fest, GRENZE.fest)} / ${fett(x.landKurz, GRENZE.landKurz)}+${fett(x.landDauer, 0)} / ${fett(x.stegKurz, GRENZE.stegKurz)}+${fett(x.stegDauer, 0)}`; });
    md.push(`| ${l.ordner} | ${z.join(' | ')} | ${fett(l.speichern, 0)}/${l.speichernN} | ${l.verstoesse.length ? 'über Grenze' : 'ok'} |`);
  }
  // Küsten mit dauerhaften Fahrten über Land oder durch Stege (Kandidaten für die Sperre, data/kuesten-sperre.js)
  const dauer = laeufe.filter((l) => l.gruppen?.some((x) => x.dauerBoote.length));
  md.push('', '## Dauerhaft über Land oder durch Steg', '');
  if (!dauer.length) md.push('Keine.');
  for (const l of dauer) {
    const b = l.gruppen.flatMap((x) => x.dauerBoote);
    md.push(`- **${l.revier} ${l.kueste} ${l.geraet}**: ${b.length} Boote. ` + b.slice(0, 4).map((x) => `${x.art === 'land' ? 'Land' : 'Steg'} ${x.wer} bei ${x.p?.join('/') ?? '?'}, ${x.erst}, ${x.folge}x nacheinander${x.bild ? `, \`${l.ordner}/${x.bild}\`` : ''}`).join('; '));
  }
  md.push('', '## Verstöße je Wert', '');
  const je = {};
  for (const l of laeufe) for (const v of l.verstoesse || []) (je[v.wert] ||= []).push(`${l.revier} ${l.kueste} ${l.geraet} (${v.gruppe}: ${v.ist})`);
  if (!Object.keys(je).length) md.push('Keine.');
  for (const [k, v] of Object.entries(je)) md.push(`- ${WERTNAME[k]} (Grenze ${GRENZE[k]}): ${v.length} Läufe. ${v.join(', ')}`);
  fs.writeFileSync(path.join(DIR, 'grenzen.md'), md.join('\n') + '\n');
  fs.writeFileSync(path.join(DIR, 'grenzen.json'), JSON.stringify({ commit: c ?? null, grenze: GRENZE, dauerhaftFolge: DAUERHAFT_FOLGE, laeufe: laeufe.map(({ gruppen, ...r }) => ({ ...r, gruppen: gruppen?.map((x, i) => ({ stufen: gName(i), ...x })) })) }, null, 1));
  console.log(md.join('\n'));
  if (!nurBericht && ok < laeufe.length) process.exit(1);
}

module.exports = { pruefeLauf, GRENZE, DAUERHAFT_FOLGE, GRUPPEN };
if (require.main === module) main();
