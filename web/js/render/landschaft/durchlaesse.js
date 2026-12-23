// Durchlässe und Brücken der Landschaft (W2-05, aus gelaende.js ausgelagert, damit die Datei unter 60 KB bleibt).
// Schneidet ein Bauwerk Wasser ab, das vor dem Bau mit der See verbunden war, bekommt es einen offenen Durchlass
// mit Brücke oder ein Rohr unter dem Gelände. Dazu die Brücken der Landstraße (natur.js strassenLauf).
// Beschreibung: docs/landschaft.md, Abschnitt "Landstraße, Brücken und Durchlässe".
import { natur, beiFormwechsel } from './formen.js';
import { STRASSE_Y } from './natur.js';
import { region as regionNach } from './regionen.js';
import { punkt, landstrasse, flaechenCache, PLAN_M } from './gelaende.js';

/**
 * Durchlässe: Schneidet ein Bauwerk (Kai, Straßendamm, Wall, Aufschüttung) Wasser ab, das vor dem Bau mit der
 * offenen See verbunden war, bekommt es eine schmale, flache Öffnung mit kleiner Brücke darüber. Vorher endete ein
 * Fluss ab Stufe 7 an der geraden Kante der Kaifläche, daneben lag ein See; Bodden-Dämme schnitten Lagunen ab
 * (Welle 1: kuesten-1-5 B1, C2). Flach (0,35 m), damit nur Paddel- und Tretboote hindurch könnten; Wege der
 * Gastboote führen nie hindurch.
 */
const DURCHLASS = { halb: 6, tiefe: 0.35, maxLaenge: 72, rohrLaenge: 200, G: 8, x0: -640, x1: 640, y0: -480, y1: 480, minM2: 1000 };
/** Hier entsteht kein Durchlass, solange es einen anderen Weg gibt: Läden (Stufe 7), Werft (Stufe 9). */
const DURCHLASS_MEIDEN = [{ ab: 7, x0: 270, x1: 324, y0: -52, y1: -4 }, { ab: 9, x0: 352, x1: 440, y0: 150, y1: 210 }];
const _durch = new Map(), _rohre = new Map();
beiFormwechsel(() => { _durch.clear(); _rohre.clear(); });
let _ohneDurchlass = false;
/** Rechnet der Planer gerade (punkt ohne Durchlässe)? */
export function durchlassAus() { return _ohneDurchlass; }

/**
 * @param {number} stufe
 * @returns {Array<{ lauf: number[][], mitte: number[], halb: number, tiefe: number, bb: number[], ueber: string }>}
 *   lauf: Linie quer durch das Bauwerk (vom abgeschnittenen Wasser zur See), Planeinheiten; ueber: was darüber liegt
 *   ('mole' Wall oder Mole, 'weg' Straße oder Damm, 'kai' Kai oder Promenade)
 */
export function durchlaesse(stufe) {
  // Lage hängt nur von Küste und Stufe ab, nicht vom Revier (gerechnet mit der Ostsee): so kennen alle, die
  // molen(stufe) ohne Revier fragen (Wind, Fahrwasser, Hafensignal), dieselben Lücken
  const region = regionNach('ostsee');
  const key = stufe;
  if (_durch.has(key)) return _durch.get(key);
  _durch.set(key, []);
  _rohre.set(key, []);
  const N = natur();
  if (!N) return _durch.get(key);   // ab Stufe 0: Ortskern der Straße und Damm zum Festland stehen von Anfang an
  const vorher = N.landigOhneBauten ?? N.landig;
  const { G, x0, y0 } = DURCHLASS;
  const nx = Math.round((DURCHLASS.x1 - x0) / G), ny = Math.round((DURCHLASS.y1 - y0) / G), n = nx * ny;
  const nass = new Uint8Array(n), war = new Uint8Array(n), see = new Uint8Array(n), seeVorher = new Uint8Array(n), typen = new Array(n);
  _ohneDurchlass = true;
  try {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i, px = x0 + (i + 0.5) * G, py = y0 + (j + 0.5) * G;
      const q = punkt(px, py, stufe, region);
      nass[k] = q.h < 0 ? 1 : 0;
      typen[k] = q.typ;
      war[k] = vorher(px, py) < 0 ? 1 : 0;
      see[k] = q.h < 0 && q.see > 0.98 ? 1 : 0;   // offene See jetzt, wie im Prüfwerkzeug (tools/kuesten/daemme-pruefen.mjs)
      seeVorher[k] = war[k] && N.probe(px, py).offenAbstand < 1 ? 1 : 0;   // offene See der Natur, vor dem Bau
    }
  } finally { _ohneDurchlass = false; }
  const NB = [1, -1, nx, -nx];
  const verbunden = new Map();   // Rohrdurchlässe: Zelle an einem Ende -> Zelle am anderen
  const flut = (maske, mitRohren = false, start = see) => {
    const r = new Uint8Array(n), st = [];
    for (let k = 0; k < n; k++) if (maske[k] && start[k]) { r[k] = 1; st.push(k); }
    while (st.length) {
      const k = st.pop(), i = k % nx;
      for (const d of NB) {
        const m = k + d;
        if (m < 0 || m >= n || (d === 1 && i === nx - 1) || (d === -1 && i === 0)) continue;
        if (maske[m] && !r[m]) { r[m] = 1; st.push(m); }
      }
      const m = mitRohren && verbunden.get(k);
      if (m !== undefined && m !== false && maske[m] && !r[m]) { r[m] = 1; st.push(m); }
    }
    return r;
  };
  const warSee = flut(war, false, seeVorher);
  const liste = [];
  const meiden = (px, py) => DURCHLASS_MEIDEN.some((z) => stufe >= z.ab && px > z.x0 && px < z.x1 && py > z.y0 && py < z.y1)
    || flaechenCache(stufe).some((f) => px >= f.bb[0] && px <= f.bb[2] && py >= f.bb[1] && py <= f.bb[3]);
  const rohre = [];
  for (let runde = 0; runde < 4; runde++) {
    const jetzt = flut(nass, true);
    // abgeschnittene Gruppen: jetzt Wasser, vorher mit der See verbunden, jetzt nicht mehr
    const gruppe = new Int32Array(n).fill(-1), gruppen = [];
    for (let k0 = 0; k0 < n; k0++) {
      if (!nass[k0] || jetzt[k0] || !warSee[k0] || gruppe[k0] >= 0) continue;
      const zellen = [k0], st = [k0];
      gruppe[k0] = gruppen.length;
      while (st.length) {
        const k = st.pop(), i = k % nx;
        for (const d of NB) {
          const m = k + d;
          if (m < 0 || m >= n || (d === 1 && i === nx - 1) || (d === -1 && i === 0)) continue;
          if (nass[m] && !jetzt[m] && gruppe[m] < 0) { gruppe[m] = gruppen.length; zellen.push(m); st.push(m); }
        }
      }
      gruppen.push(zellen);
    }
    let neu = 0;
    for (const zellen of gruppen) {
      if (zellen.length * G * G * PLAN_M * PLAN_M < DURCHLASS.minM2) continue;
      let best = null;
      for (const k of zellen) {
        const i = k % nx, j = (k - i) / nx;
        // nur quer zu den Achsen: Bauwerke liegen achsparallel, und die Öffnung bleibt im Raster durchgehend
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          // nie längs unter der Landstraße entlang (Küste 3 Seed 16: Graben unter der Fahrbahn statt quer)
          if (dj === 0 && Math.abs(y0 + (j + 0.5) * G - STRASSE_Y) < 20) continue;
          const schritt = G;
          for (let s = 1; s * schritt <= DURCHLASS.maxLaenge; s++) {
            const a = i + di * s, b = j + dj * s;
            if (a < 0 || b < 0 || a >= nx || b >= ny) break;
            const m = b * nx + a;
            if (nass[m]) {
              if (jetzt[m] && s > 1) {
                const ax = x0 + (i + 0.5) * G, ay = y0 + (j + 0.5) * G, bx = x0 + (a + 0.5) * G, by = y0 + (b + 0.5) * G;
                let kosten = s * schritt;
                for (let t = 1; t < s; t++) if (meiden(x0 + (i + di * t + 0.5) * G, y0 + (j + dj * t + 0.5) * G)) kosten += 400;
                if (!best || kosten < best.kosten) best = { kosten, ax, ay, bx, by, di, dj, s, i, j };
              }
              break;
            }
            // nur durch Aufgeschüttetes: dort war vorher Wasser (kein Kanal durch natürliches Land)
            if (!war[m]) break;
          }
        }
      }
      if (!best) {
        // Kein offener Durchlass möglich (zu lang, oder der Weg führte längs unter dem Kai): Rohrdurchlass unter dem
        // Gelände, wie ein verrohrter Bach. Kein Graben, kein Boot passt hindurch; am Ende je ein Mauerkopf.
        let rohr = null;
        for (const k of zellen) {
          const i = k % nx, j = (k - i) / nx;
          for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            for (let s = 2; s * G <= DURCHLASS.rohrLaenge; s++) {
              const a = i + di * s, b = j + dj * s;
              if (a < 0 || b < 0 || a >= nx || b >= ny) break;
              const m = b * nx + a;
              if (!nass[m]) continue;
              if (jetzt[m] && (!rohr || s < rohr.s)) rohr = { s, k, m, i, j, a, b };
              break;
            }
          }
        }
        if (!rohr) continue;
        verbunden.set(rohr.k, rohr.m); verbunden.set(rohr.m, rohr.k);
        const mx = (q) => x0 + (q + 0.5) * G;
        rohre.push({ von: [mx(rohr.i), y0 + (rohr.j + 0.5) * G], nach: [mx(rohr.a), y0 + (rohr.b + 0.5) * G] });
        neu++;
        continue;
      }
      // Was liegt darüber? (für die Brücke: Wall, Straße/Damm oder Kai)
      const arten = [];
      for (let t = 1; t < best.s; t++) {
        const m = (best.j + best.dj * t) * nx + best.i + best.di * t;
        arten.push(typen[m]);
        nass[m] = 1;   // für die nächste Runde: der Durchlass ist offen
      }
      const ueber = arten.includes('mole') ? 'mole' : arten.includes('weg') ? 'weg' : 'kai';
      // ein Stück ins Wasser verlängert, damit die Öffnung beidseits sicher anschließt
      const lx = best.bx - best.ax, ly = best.by - best.ay, l = Math.hypot(lx, ly);
      const lauf = [[best.ax - lx / l * 4, best.ay - ly / l * 4], [best.bx + lx / l * 4, best.by + ly / l * 4]];
      const halb = DURCHLASS.halb;
      liste.push({
        lauf, mitte: [(best.ax + best.bx) / 2, (best.ay + best.by) / 2], halb, tiefe: DURCHLASS.tiefe, ueber,
        bb: [Math.min(lauf[0][0], lauf[1][0]) - halb, Math.min(lauf[0][1], lauf[1][1]) - halb, Math.max(lauf[0][0], lauf[1][0]) + halb, Math.max(lauf[0][1], lauf[1][1]) + halb],
      });
      neu++;
    }
    if (!neu) break;
  }
  _durch.set(key, liste);
  _rohre.set(key, rohre);
  return liste;
}

/**
 * Rohrdurchlässe (Rückfall von durchlaesse): Wasser, das ein Bauwerk abschneidet und für das kein offener Durchlass
 * passt, ist über ein Rohr unter dem Gelände mit der See verbunden. Nur Bild (Mauerköpfe) und Prüfung, kein Weg.
 * @param {number} stufe
 * @returns {Array<{ von: number[], nach: number[] }>} Enden in Planeinheiten, je im Wasser
 */
export function rohrDurchlaesse(stufe) {
  durchlaesse(stufe);
  return _rohre.get(stufe) ?? [];
}

/**
 * Brücken für das Bild (render/landschaft/bruecken.js) und das Wegenetz: Landstraße über Flüsse und Durchlässe
 * im Ort (natur.js strassenLauf) und je Durchlass eines Bauwerks eine kurze Brücke (durchlaesse).
 * @returns {Array<{ id: string, a: number[], b: number[], breite: number, art: 'strasse'|'durchlass', ueber?: string }>}
 *   a, b: Enden der Fahrbahn in Planeinheiten; breite: Fahrbahnbreite in Planeinheiten
 */
export function bruecken(stufe, region) {
  const out = [];
  landstrasse().bruecken.forEach(([xa, xb], i) => out.push({ id: `strasse-${i + 1}`, a: [xa - 3, STRASSE_Y], b: [xb + 3, STRASSE_Y], breite: 9, art: 'strasse' }));
  durchlaesse(stufe).forEach((d, i) => {
    const [[ax, ay], [bx, by]] = d.lauf, l = Math.hypot(bx - ax, by - ay);
    // Fahrbahn quer zum Wasserlauf, so lang wie die Öffnung plus Auflager; so breit wie das Bauwerk
    const qx = -(by - ay) / l, qy = (bx - ax) / l, h = d.halb + 3;
    const neu = { id: `durchlass-${i + 1}`, a: [d.mitte[0] - qx * h, d.mitte[1] - qy * h], b: [d.mitte[0] + qx * h, d.mitte[1] + qy * h], breite: Math.min(l - 6, d.ueber === 'mole' ? 9 : 14), art: 'durchlass', ueber: d.ueber };
    // Durchlass unter der Landstraße, der eine Straßenbrücke berührt: eine Brücke über beides statt zwei übereinander
    const aufStrasse = Math.abs(neu.a[1] - STRASSE_Y) < 1 && Math.abs(neu.b[1] - STRASSE_Y) < 1;
    const xa = Math.min(neu.a[0], neu.b[0]), xb = Math.max(neu.a[0], neu.b[0]);
    const nachbar = aufStrasse && out.find((b) => b.art === 'strasse' && b.a[0] <= xb + 2 && b.b[0] >= xa - 2);
    if (nachbar) { nachbar.a[0] = Math.min(nachbar.a[0], xa); nachbar.b[0] = Math.max(nachbar.b[0], xb); } else out.push(neu);
  });
  return out;
}

/** Höhe der Fahrbahn einer Brücke (Meter): etwas über dem höheren Ufer, mindestens 1,4 m über dem Wasser. */
export function brueckenHoehe(b, stufe, region) {
  const ha = punkt(b.a[0], b.a[1], stufe, region).h, hb = punkt(b.b[0], b.b[1], stufe, region).h;
  return Math.max(1.4 + (region?.gelaende?.landPlus || 0), Math.max(ha, hb) + 0.15);
}
