// Prüft Landstraße, Dämme und Aufschüttungen je Küste, Seed und Stufe ohne Browser (W2-05, Welle 1 kuesten-1-5 A1/B1/C2):
//   1. Straße im Wasser: ein Stück Landstraße (wegePlan id 'strasse') außerhalb der Brücken liegt über Wasser,
//      oder außerhalb des Ortes hat die Straße auf 20 Einheiten Wasser zu beiden Seiten (Sanddamm ins Wasser).
//   2. Abgeschnittenes Wasser: eine Wasserfläche ab 1.300 m², die von der offenen See nicht erreichbar ist, vor dem Bau
//      (natur landigOhneBauten) aber zum größten Teil mit ihr verbunden war, und an etwas Gebautes grenzt (Straße,
//      Damm, Kai, Mole, Steinschüttung). Natürliche Seen und Teiche zählen nicht.
//   3. Brücke ohne Land an beiden Enden.
//   Rohrdurchlässe (gelaende.js rohrDurchlaesse) zählen als Verbindung.
//
//   node tools/kuesten/daemme-pruefen.mjs <kuesten 1-5> <seeds 1-40> <stufen 1,5,7> [ostsee|nordsee]
// Ausgabe je Fund eine Zeile, am Ende die Zahl der Fälle mit Fund. Exit 1, wenn es Funde gibt.
import { formSetzen, gelaendeform } from '../../web/js/render/landschaft/formen.js';
import * as gelaende from '../../web/js/render/landschaft/gelaende.js';
import { REGIONEN } from '../../web/js/render/landschaft/regionen.js';
// Auch auf älteren Ständen nutzbar (Vergleich vorher/nachher): ohne landstrasse() die volle Straße ohne Brücken
const { punkt, wegePlan } = gelaende;
const landstrasse = gelaende.landstrasse ?? (() => ({ bruecken: [] }));
const STRASSE_Y = -88;

const L = (s) => s.split(',').flatMap((t) => { const [a, b] = t.split('-').map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; });
const [K = '1-5', S = '1-40', ST = '1,5,7', REV = 'ostsee'] = process.argv.slice(2);
const reg = REGIONEN[REV];
const ORT = [-284, 170];
const GEBAUT = new Set(['weg', 'pflaster', 'mole', 'steinschuettung']);

let faelle = 0, mitFund = 0;
for (const k of L(K)) for (const seed of L(S)) {
  formSetzen(k, seed);
  for (const st of L(ST)) {
    faelle++;
    const funde = [];
    const p = (x, y) => punkt(x, y, st, reg);
    const LS = landstrasse();
    const strasse = wegePlan(st).find((w) => w.id === 'strasse');
    const [[sx0], [sx1]] = strasse.punkte;
    // Durchlassbrücken quer unter der Straße (gelaende.bruecken, beide Enden bei y -88) tragen sie auch
    const quer = (gelaende.bruecken?.(st, REV) ?? []).filter((b) => b.art === 'durchlass' && Math.abs(b.a[1] - STRASSE_Y) < 4 && Math.abs(b.b[1] - STRASSE_Y) < 4)
      .map((b) => [Math.min(b.a[0], b.b[0]), Math.max(b.a[0], b.b[0])]);
    // Enden der Straßenbrücken, wie gelaende.bruecken sie baut (mit angrenzenden Durchlässen zusammengelegt)
    const enden = gelaende.bruecken ? gelaende.bruecken(st, REV).filter((b) => b.art === 'strasse').map((b) => [b.a[0] + 3, b.b[0] - 3]) : LS.bruecken;
    const aufBruecke = (x) => [...enden, ...quer].some(([a, b]) => x >= a - 2 && x <= b + 2);
    // 1. Straße im Wasser
    let nass = 0, damm = 0, dammAb = null;
    for (let x = sx0; x <= sx1; x += 4) {
      if (aufBruecke(x)) { damm = 0; continue; }
      if (p(x, STRASSE_Y).h < 0) nass++;
      const imOrt = x >= ORT[0] && x <= ORT[1];
      if (!imOrt && p(x, STRASSE_Y + 18).h < 0 && p(x, STRASSE_Y - 18).h < 0) { if (!damm) dammAb = x; damm += 4; } else damm = 0;
      if (damm === 20) funde.push(`Straße als Damm im Wasser ab x ${dammAb}`);
    }
    if (nass) funde.push(`Straße ${nass * 4} Einheiten über Wasser`);
    // 3. Brücken mit Land an beiden Enden
    for (const [a, b] of enden) if (p(a - 2, STRASSE_Y).h < 0 || p(b + 2, STRASSE_Y).h < 0) funde.push(`Brücke ${a}..${b} ohne Land am Ende`);
    // 2. Abgeschnittenes Wasser
    // Raster wie gelaende.js durchlaesse (Mitten bei 4 mod 8), sonst trennen sich schmale Rinnen verschieden
    const G = 8, X0 = -800, X1 = 800, Y0 = -704, Y1 = 704, W = (X1 - X0) / G, H = (Y1 - Y0) / G;
    const wet = new Uint8Array(W * H), bau = new Uint8Array(W * H), offen = new Uint8Array(W * H);
    const N = gelaendeform().natur, vorher = N.landigOhneBauten ?? N.landig;
    const war = new Uint8Array(W * H), warOffen = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const q = p(X0 + (i + 0.5) * G, Y0 + (j + 0.5) * G);
      wet[j * W + i] = q.h < 0 ? 1 : 0;
      bau[j * W + i] = GEBAUT.has(q.typ) ? 1 : 0;
      offen[j * W + i] = q.h < 0 && q.see > 0.98 ? 1 : 0;
      war[j * W + i] = vorher(X0 + (i + 0.5) * G, Y0 + (j + 0.5) * G) < 0 ? 1 : 0;
      warOffen[j * W + i] = war[j * W + i] && N.probe(X0 + (i + 0.5) * G, Y0 + (j + 0.5) * G).offenAbstand < 1 ? 1 : 0;
    }
    const flut = (maske, start) => {
      const r = new Uint8Array(W * H), st = [];
      for (let id = 0; id < W * H; id++) if (start[id]) { r[id] = 1; st.push(id); }
      while (st.length) { const id = st.pop(), i = id % W, j = (id / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue; const m = jj * W + ii; if (maske[m] && !r[m]) { r[m] = 1; st.push(m); } } }
      return r;
    };
    const warSee = flut(war, warOffen);
    // Ausgang ist die offene See (natur.js offenAbstand 0), nicht der Kartenrand: Ein Fluss reicht oft bis an den
    // Südrand der Karte und wäre sonst immer "verbunden"
    const seen = new Uint8Array(W * H), q = [];
    for (let id = 0; id < W * H; id++) if (offen[id]) { seen[id] = 1; q.push(id); }
    const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    // Rohrdurchlässe (gelaende.rohrDurchlaesse) verbinden ihre beiden Enden unter dem Gelände
    // (Raster anders versetzt als in gelaende.js: die nächste nasse Zelle am Rohrende nehmen)
    const zelle = ([x, y]) => {
      let best = -1, bd = Infinity;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const i = Math.floor((x - X0) / G) + di, j = Math.floor((y - Y0) / G) + dj, id = j * W + i;
        const d = Math.hypot(X0 + (i + 0.5) * G - x, Y0 + (j + 0.5) * G - y);
        if (wet[id] && d < bd) { bd = d; best = id; }
      }
      return best;
    };
    const rohr = new Map();
    for (const r of gelaende.rohrDurchlaesse?.(st) ?? []) { rohr.set(zelle(r.von), zelle(r.nach)); rohr.set(zelle(r.nach), zelle(r.von)); }
    while (q.length) {
      const id = q.pop(), i = id % W, j = (id / W) | 0;
      for (const [a, b] of nb) { const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue; const n = jj * W + ii; if (wet[n] && !seen[n]) { seen[n] = 1; q.push(n); } }
      const r = rohr.get(id);
      if (r !== undefined && wet[r] && !seen[r]) { seen[r] = 1; q.push(r); }
    }
    const lab = new Uint8Array(W * H);
    for (let id = 0; id < W * H; id++) {
      if (!wet[id] || seen[id] || lab[id]) continue;
      let n = 0, sx = 0, sy = 0, nWar = 0, grenzt = false; const st2 = [id]; lab[id] = 1;
      while (st2.length) {
        const c = st2.pop(), i = c % W, j = (c / W) | 0; n++; sx += i; sy += j; nWar += warSee[c];
        for (const [a, b] of nb) {
          const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
          const m = jj * W + ii;
          if (bau[m]) grenzt = true;
          if (wet[m] && !seen[m] && !lab[m]) { lab[m] = 1; st2.push(m); }
        }
      }
      const m2 = n * G * G * 0.62 * 0.62;
      if (m2 >= 1300 && grenzt && nWar > n / 2) funde.push(`abgeschnittenes Wasser ${Math.round(m2 / 100) * 100} m² bei (${X0 + Math.round(sx / n) * G}, ${Y0 + Math.round(sy / n) * G})`);
    }
    if (funde.length) { mitFund++; console.log(`K${k} S${seed} St${st}: ${funde.join('; ')}`); }
  }
}
console.log(`${mitFund} von ${faelle} Fällen mit Fund`);
process.exitCode = mitFund ? 1 : 0;
