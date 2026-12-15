#!/usr/bin/env node
// Meldungsbudget (P94): vergleicht zwei Läufe von ueberladung.cjs (vorher, nachher) und zählt je Spieltag,
// wie viele Meldungen kamen. Regel aus der Spielidee (Abschnitt 6): je Spieltag bei 1x nicht mehr Meldungen als
// beim Stand vom 14.12.2026. Gezählt werden neue Wünsche je Art (bautipp nicht: das ist ein stehender Rat, keine
// Meldung). Nur ganze Tage zählen: der erste (Start, Einstieg) und der letzte (abgebrochen) fallen weg.
//
// Aufruf:
//   node tools/pruefwelle/budget.cjs VORHER/ergebnis.json NACHHER/ergebnis.json
//   node tools/pruefwelle/budget.cjs VORHER/ergebnis.json NACHHER/ergebnis.json --toleranz 0.1
// Endet mit Fehlercode 1, wenn nachher im Mittel mehr Meldungen je Tag kommen als vorher, mehr als die Toleranz
// (Standard 10 %). Ein Lauf ist kein fester Versuch: Seltene Besucher, Havaristen, Ereignisse und Bewertungen außerhalb
// des Bildes kommen nach Zufall und Kamera, zwei Läufe desselben Stands liegen darum oft einen Punkt auseinander.

const fs = require('fs');

const lies = (datei) => JSON.parse(fs.readFileSync(datei, 'utf8'));
const OHNE = new Set(['bautipp']);

function tage(r) {
  const liste = Object.entries(r.tage || {}).map(([tag, t]) => ({ tag: Number(tag), ...t })).sort((a, b) => a.tag - b.tag);
  return liste.slice(1, -1);   // ganze Tage
}
function zaehle(r) {
  const t = tage(r);
  const jeArt = {};
  const jeTag = t.map((x) => {
    let n = 0;
    for (const [id, k] of Object.entries(x.wuensche || {})) {
      if (OHNE.has(id)) continue;
      n += k;
      jeArt[id] = (jeArt[id] || 0) + k;
    }
    return { tag: x.tag, n };
  });
  const summe = jeTag.reduce((a, x) => a + x.n, 0);
  return { jeTag, jeArt, tage: jeTag.length, mittel: jeTag.length ? summe / jeTag.length : 0 };
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  const ti = argv.indexOf('--toleranz');
  const TOLERANZ = ti >= 0 ? Number(argv[ti + 1]) : 0.1;
  const [a, b] = argv.filter((x, i) => !x.startsWith('--') && (ti < 0 || i !== ti + 1));
  if (!a || !b) { console.error('Aufruf: node tools/pruefwelle/budget.cjs VORHER/ergebnis.json NACHHER/ergebnis.json'); process.exit(2); }
  const vor = zaehle(lies(a));
  const nach = zaehle(lies(b));
  const f = (x) => x.toLocaleString('de-DE', { maximumFractionDigits: 1 });
  console.log(`Ganze Spieltage: vorher ${vor.tage}, nachher ${nach.tage}`);
  console.log(`Meldungen je Tag: vorher ${f(vor.mittel)} (${vor.jeTag.map((x) => x.n).join(', ')}), nachher ${f(nach.mittel)} (${nach.jeTag.map((x) => x.n).join(', ')})`);
  const arten = [...new Set([...Object.keys(vor.jeArt), ...Object.keys(nach.jeArt)])].sort();
  console.log('Je Art und Tag (vorher -> nachher):');
  for (const id of arten) {
    const v = (vor.jeArt[id] || 0) / Math.max(1, vor.tage);
    const n = (nach.jeArt[id] || 0) / Math.max(1, nach.tage);
    console.log(`  ${id.padEnd(14)} ${f(v).padStart(5)} -> ${f(n).padStart(5)}`);
  }
  const abend = lies(b).abend || [];
  if (abend.length) console.log(`Abendzeile nachher: ${abend.map((x) => `Tag ${x.tag}: ${x.abend.join(', ')}`).join('; ')}`);
  if (!vor.tage || !nach.tage) { console.log('Zu wenig ganze Tage für einen Vergleich.'); process.exit(2); }
  const ok = nach.mittel <= vor.mittel * (1 + TOLERANZ);
  console.log(ok ? `Budget gehalten (Toleranz ${Math.round(TOLERANZ * 100)} %).` : `Budget überschritten: nachher mehr Meldungen je Tag als vorher (Toleranz ${Math.round(TOLERANZ * 100)} %).`);
  process.exit(ok ? 0 : 1);
}

module.exports = { zaehle };
