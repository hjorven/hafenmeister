#!/usr/bin/env node
// Kurzfassung eines Zeitraffer-Ergebnisses fürs Actions-Protokoll (.github/workflows/zeitraffer.yml):
// nur, was abnahme.cjs und grenzen.cjs brauchen, gzip und base64 in Zeilen "ZR-KURZ <name> <nr>/<n> <teil>".
// Zurück holt sie tools/zeitraffer/aus-logs.cjs.
//
//   node tools/zeitraffer/kurzfassung.cjs zr/ostsee-1-pc/ergebnis-pc.json ostsee-1-pc
const fs = require('fs');
const zlib = require('zlib');

const TEIL = 3000;

/** Was aus einem Ergebnis bleibt (R aus lauf.cjs). */
function kurz(R) {
  const v = R.verlauf ?? [];
  const ziel6 = v.find((x) => x.stufe === 6 && x.ziel?.ok);
  return {
    commit: R.commit, start: R.start, tempo: R.tempo, ende: R.ende, dauerMin: R.dauerMin, stufen: R.stufen,
    verlauf: [ziel6, v[v.length - 1]].filter(Boolean),
    treffer: Object.fromEntries(['land', 'steg', 'fest', 'haengt', 'sim'].map((k) => [k, R.treffer?.[k] ?? {}])),
    jeBoot: R.jeBoot, speichern: R.speichern ?? [], fehler: (R.fehler ?? []).slice(0, 20),
  };
}

function zeilen(R, name) {
  const b64 = zlib.gzipSync(JSON.stringify(kurz(R))).toString('base64');
  const n = Math.ceil(b64.length / TEIL);
  return Array.from({ length: n }, (_, i) => `ZR-KURZ ${name} ${i + 1}/${n} ${b64.slice(i * TEIL, (i + 1) * TEIL)}`);
}

module.exports = { kurz, zeilen };
if (require.main === module) {
  const [f, name] = process.argv.slice(2);
  for (const z of zeilen(JSON.parse(fs.readFileSync(f, 'utf8')), name)) console.log(z);
}
