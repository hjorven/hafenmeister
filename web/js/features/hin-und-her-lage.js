// Gretes Geschichte (P148, docs/hin-und-her.md): wo Her, Platz zwei und das Boot von Hinrichs liegen.
// Reine Rechnung ohne Browser (tests/hin-und-her.test.mjs), das Bild baut features/hin-und-her.js.
//
// Platz eins und zwei sind Bild, keine Liegeplätze der Regeln: Sie liegen längsseits an der Wurzel von
// Steg A, gleich hinter der Uferkante, auf der Seite, auf der die wenigsten Boxen nah am Ufer liegen.
// Kein Ruderboot darf eine Box, einen anderen Liegeplatz oder Land berühren; passt es auf keiner Seite,
// rücken die Plätze weiter hinaus oder fallen weg (dann zeigt das Spiel sie nicht, die Briefe kommen trotzdem).

export const BOOT = { laenge: 4.2, breite: 1.5 };   // Holzruderboot S1-1 (data/boats/s.js: 4,0 x 1,4 m), mit etwas Luft
export const ABSTAND_STEG = 0.35;                    // Lücke zwischen Bordwand und Stegkante
export const LUECKE = 0.6;                           // zwischen zwei Ruderbooten in Längsrichtung
export const RAND = 0.7;                             // Mindestabstand zu fremden Liegeplätzen
export const UFER_LUFT = 1.6;                        // Wasser hinter dem Heck von Her (Kaimauer, Uferkante)

/** Punkt und Richtung auf einer Linie (Weltpunkte [{x, z}]) nach s Metern ab dem ersten Punkt. */
export function aufLinie(pts, s) {
  let rest = Math.max(0, s);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    if (l <= 0) continue;
    if (rest <= l || i === pts.length - 2) {
      const t = Math.min(1, rest / l);
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l };
    }
    rest -= l;
  }
  const p = pts[0] ?? { x: 0, z: 0 };
  return { x: p.x, z: p.z, dx: 1, dz: 0 };
}

export function linienLaenge(pts) {
  let l = 0;
  for (let i = 0; i < pts.length - 1; i++) l += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
  return l;
}

/** Ecken eines Rechtecks: Mitte (x, z), Länge entlang Winkel w (Bogenmaß, Welt: x = cos, z = -sin), Breite quer. */
export function ecken(x, z, w, laenge, breite) {
  const ux = Math.cos(w), uz = -Math.sin(w);
  const vx = -uz, vz = ux;
  const l = laenge / 2, b = breite / 2;
  return [[l, b], [l, -b], [-l, -b], [-l, b]].map(([a, c]) => ({ x: x + ux * a + vx * c, z: z + uz * a + vz * c }));
}

// Trennende Achse: berühren sich zwei konvexe Vielecke (mit Rand)?
function achsen(poly) {
  return poly.map((p, i) => { const q = poly[(i + 1) % poly.length]; const l = Math.hypot(q.x - p.x, q.z - p.z) || 1; return { x: -(q.z - p.z) / l, z: (q.x - p.x) / l }; });
}
export function beruehrt(a, b, rand = 0) {
  for (const ax of [...achsen(a), ...achsen(b)]) {
    const pa = a.map((p) => p.x * ax.x + p.z * ax.z), pb = b.map((p) => p.x * ax.x + p.z * ax.z);
    if (Math.max(...pa) + rand < Math.min(...pb) || Math.max(...pb) + rand < Math.min(...pa)) return false;
  }
  return true;
}

/**
 * Lage der Plätze. linie: Steg A als Weltpunkte, erster Punkt an Land (Wurzel). breite: Stegbreite in Metern.
 * plaetze: [{ x, z, richtung (Grad, Bug), laenge, breite }] alle gezeichneten Liegeplätze. wasser(x, z) -> bool.
 * -> { seite, eins, zwei, hinrichs, schild1, schild2, sitz, ufer } (Punkte { x, z, w } mit w = Drehung um die
 *    Hochachse wie bei Booten: Bug zeigt nach (cos w, -sin w)) oder null.
 */
export function lageBerechnen(linie, breite, plaetze, wasser) {
  if (!Array.isArray(linie) || linie.length < 2) return null;
  const gesamt = linienLaenge(linie);
  // Uferkante: erste Stelle der Linie, an der neben dem Steg auf beiden Seiten Wasser ist
  let s0 = null;
  for (let s = 0; s < Math.min(gesamt, 60); s += 0.5) {
    const p = aufLinie(linie, s);
    const q = { x: -p.dz, z: p.dx };
    const seitlich = (k) => wasser(p.x + q.x * k * (breite / 2 + 1), p.z + q.z * k * (breite / 2 + 1));
    if (wasser(p.x, p.z) && (seitlich(1) || seitlich(-1))) { s0 = s; break; }
  }
  if (s0 == null) return null;
  const rechtecke = plaetze.filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.z))
    .map((p) => ecken(p.x, p.z, ((p.richtung ?? 0) * Math.PI) / 180, p.laenge ?? 8, p.breite ?? 3));
  const L = BOOT.laenge, B = BOOT.breite;
  const versuche = [];
  for (const seite of [1, -1]) {
    for (let start = 0.4; start <= 14; start += 0.4) {
      const stellen = [0, 1, 2].map((i) => s0 + start + L / 2 + i * (L + LUECKE));
      if (stellen[2] + L / 2 > gesamt) break;
      const boote = stellen.map((s) => {
        const p = aufLinie(linie, s);
        const q = { x: -p.dz * seite, z: p.dx * seite };
        const ab = breite / 2 + ABSTAND_STEG + B / 2;
        const w = Math.atan2(-p.dz, p.dx);   // Bug zeigt hinaus (entlang der Linie)
        return { x: p.x + q.x * ab, z: p.z + q.z * ab, w, q, s };
      });
      // Alle drei Rümpfe ganz im Wasser, keiner berührt einen Liegeplatz
      const ok = boote.every((b, i) => {
        const e = ecken(b.x, b.z, b.w, L, B);
        if (!e.every((p) => wasser(p.x, p.z))) return false;
        // Hinter dem Heck des ersten Boots noch UFER_LUFT Meter Wasser: Kaimauer und Uferkante liegen nie darüber
        if (i === 0) {
          const ux = Math.cos(b.w), uz = -Math.sin(b.w);
          const h = { x: b.x - ux * (L / 2 + UFER_LUFT), z: b.z - uz * (L / 2 + UFER_LUFT) };
          if (!wasser(h.x, h.z) || !wasser(h.x + b.q.x * B / 2, h.z + b.q.z * B / 2)) return false;
        }
        return !rechtecke.some((r) => beruehrt(e, r, RAND));
      });
      if (!ok) continue;
      versuche.push({ seite, start, boote });
      break;
    }
  }
  if (!versuche.length) return null;
  // Lieber nah am Ufer; bei gleichem Abstand die Seite +1 (fest, damit das Bild nicht springt)
  versuche.sort((a, b) => a.start - b.start || b.seite - a.seite);
  const { seite, boote } = versuche[0];
  const [eins, zwei, hinrichs] = boote;
  // Schilder auf der Stegkante neben jedem Platz, Sitzplatz für zwei Leute am Steg zwischen eins und zwei
  const kante = (b, m = 0) => ({ x: b.x - b.q.x * (BOOT.breite / 2 + ABSTAND_STEG + 0.15), z: b.z - b.q.z * (BOOT.breite / 2 + ABSTAND_STEG + 0.15), w: b.w + m });
  const sitzS = (eins.s + zwei.s) / 2;
  const sp = aufLinie(linie, sitzS);
  const sq = { x: -sp.dz * seite, z: sp.dx * seite };
  const ohne = ({ x, z, w }) => ({ x, z, w });
  return {
    seite, s0,
    eins: ohne(eins), zwei: ohne(zwei), hinrichs: ohne(hinrichs),
    schild1: kante(eins), schild2: kante(zwei),
    sitz: { x: sp.x + sq.x * (breite / 2 - 0.25), z: sp.z + sq.z * (breite / 2 - 0.25), w: Math.atan2(-sq.z, sq.x) },
    hinaus: { x: zwei.q.x, z: zwei.q.z },
  };
}
