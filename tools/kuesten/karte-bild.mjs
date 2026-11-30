// Draufsicht einer Karte als PNG: Tiefe aus gelaende.js punkt(), dazu Stege, Liegeplätze, Wartebojen,
// Ankerplätze, Seezugänge, Seeweg, Anlagenflächen und feste Fahrwasserpunkte der Stufe.
// Zum Prüfen, ob auf einer Küste jeder Ausbau Sinn ergibt (Kartenprüfung 29.11.2026).
//   node tools/kuesten/karte-bild.mjs <ordner> <kuesten 4,5,6> <seeds 1-3> <stufen 1-7> [ostsee|nordsee]
// Je Fall zwei Bilder: -welt (x -1600..1600, y -1600..1400, 5 Einheiten je Pixel) und -hafen (KERN, 1 je Pixel).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { formSetzen, gelaendeform, engpassArt } from '../../web/js/render/landschaft/formen.js';
import { punkt, warteplaetze, molen, wellenbrecher, AUSSEN } from '../../web/js/render/landschaft/gelaende.js';
import { festePunkte } from '../../web/js/render/landschaft/karte.js';
import { seezugaenge } from '../../web/js/render/landschaft/zonen.js';
import { REGIONEN } from '../../web/js/render/landschaft/regionen.js';
import { HAFEN } from '../../web/js/data/harbor.js';
import { anlagenFlaechen } from '../../web/js/data/anlagen-flaechen.js';
const require = createRequire(import.meta.url);
const { PNG } = require('../../tests/node_modules/pngjs');

const L = (s) => s.split(',').flatMap((t) => { const [a, b] = t.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; });
const [OUT = 'karten', K = '4,5,6', S = '1-3', ST = '1-7', REV = 'ostsee'] = process.argv.slice(2);
const reg = REGIONEN[REV];

function farbe(h) {
  if (h > 0) { const t = Math.min(1, h / 25); return [120 + 80 * t, 160 + 20 * t, 90 + 70 * t]; }
  const d = -h;
  if (d < 1.2) return [205, 220, 190];          // flach, kaum befahrbar
  if (d < 2.5) return [150, 200, 215];
  if (d < 5) return [90, 160, 200];
  if (d < 9) return [55, 120, 180];
  return [35, 85, 150];
}
function bild(rect, s, st, zeichne) {
  const w = Math.round((rect.x1 - rect.x0) / s), hh = Math.round((rect.y1 - rect.y0) / s);
  const png = new PNG({ width: w, height: hh });
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
    const px = rect.x0 + (i + 0.5) * s, py = rect.y1 - (j + 0.5) * s;
    const c = farbe(punkt(px, py, st, reg).h); const o = (j * w + i) * 4;
    png.data[o] = c[0]; png.data[o + 1] = c[1]; png.data[o + 2] = c[2]; png.data[o + 3] = 255;
  }
  const set = (px, py, c, r = 0) => {
    const ci = Math.round((px - rect.x0) / s), cj = Math.round((rect.y1 - py) / s);
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= w || j >= hh) continue;
      const o = (j * w + i) * 4; png.data[o] = c[0]; png.data[o + 1] = c[1]; png.data[o + 2] = c[2];
    }
  };
  const linie = (a, b, c, r = 0) => { const n = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / s)); for (let k = 0; k <= n; k++) set(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, c, r); };
  zeichne({ set, linie });
  return png;
}
fs.mkdirSync(OUT, { recursive: true });
const zeilen = [];
for (const k of L(K)) for (const seed of L(S)) {
  formSetzen(k, seed);
  const f = gelaendeform();
  const art = engpassArt();
  const sw = f.natur.seeweg;
  for (const st of L(ST)) {
    const zug = seezugaenge(st, REV);
    const wp = warteplaetze(st, reg);
    const fp = festePunkte(st);
    const zeichne = (s) => ({ set, linie }) => {
      const r = s >= 3 ? 1 : 2;
      for (const z of zug) for (let i = 1; i < z.weg.length; i++) linie([z.weg[i - 1].x / 0.62, -z.weg[i - 1].z / 0.62], [z.weg[i].x / 0.62, -z.weg[i].z / 0.62], [255, 150, 0], 0);
      if (sw) for (let i = 1; i < sw.punkte.length; i++) linie(sw.punkte[i - 1], sw.punkte[i], [255, 0, 255], 0);
      for (const a of anlagenFlaechen(st)) for (let i = 0; i < a.poly.length; i++) linie(a.poly[i], a.poly[(i + 1) % a.poly.length], [120, 120, 120], 0);
      for (const g of HAFEN.stufen[st]?.stege ?? []) for (let i = 1; i < g.punkte.length; i++) linie(g.punkte[i - 1], g.punkte[i], [90, 50, 20], s >= 3 ? 0 : 1);
      for (const p of HAFEN.plaetze) { const l = p.lage[st]; if (l) set(l[0], l[1], p.klasse === 'XXL' || p.klasse === 'XL' ? [255, 0, 0] : [255, 255, 255], p.klasse === 'XXL' ? r + 1 : 0); }
      for (const m of [...(molen(st) ?? []), ...(wellenbrecher(st) ?? [])]) { const pts = m.punkte ?? m; if (Array.isArray(pts)) for (let i = 1; i < pts.length; i++) if (Array.isArray(pts[i])) linie(pts[i - 1], pts[i], [60, 60, 60], 0); }
      for (const b of wp.bojen) set(b.px, b.py, [255, 220, 0], r);
      for (const a of wp.ankerplaetze) set(a.px, a.py, [0, 0, 0], r);
      for (const q of fp.fahrwasser) set(q[0], q[1], [0, 255, 255], 0);
    };
    const name = `${OUT}/kueste-${k}-s${seed}-${REV}-stufe${st}`;
    fs.writeFileSync(`${name}-welt.png`, PNG.sync.write(bild(AUSSEN, 5, st, zeichne(5))));
    fs.writeFileSync(`${name}-hafen.png`, PNG.sync.write(bild({ x0: -460, x1: 480, y0: -200, y1: 700 }, 1, st, zeichne(1))));
    zeilen.push(`${k}\t${seed}\t${st}\t${f.name}\t${art}\tseeweg=${sw ? 'ja' : 'nein'}\tzugaenge=${zug.length} ${zug.map((z) => z.richtung + (z.aufKarte ? '(karte)' : '') + ':' + z.tiefeM + 'm' + (z.umweg ? ' umweg' : '')).join(',')}\tbojen=${wp.bojen.length}\tanker=${wp.ankerplaetze.length}`);
    process.stderr.write(zeilen[zeilen.length - 1] + '\n');
  }
}
fs.writeFileSync(`${OUT}/uebersicht-${REV}.tsv`, zeilen.join('\n') + '\n');
