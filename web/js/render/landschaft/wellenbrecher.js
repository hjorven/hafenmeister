// Molen und Wellenbrecher ab Stufe 3 (aus gelaende.js ausgelagert, W2-05: die Datei bleibt so unter 60 KB).
// molen(stufe) trennt die Wellenbrecher an Durchlässen (durchlaesse.js) auf.
import { natur } from './formen.js';
import { molenRoh } from './gelaende.js';
import { durchlaesse } from './durchlaesse.js';

/**
 * Ab Stufe 5: Straßendamm (y 192) und Westwall (y 212) sind ein Damm. Das Wasser dazwischen wird verfüllt
 * (Grünstreifen); sonst blieb ein wenige Meter breiter Riss (Welle 1: welt-grafik C3) und der Wall brauchte einen
 * eigenen Schenkel zum Ufer.
 */
export const DAMM_KRONE = { x0: -358, x1: -4, y0: 192, y1: 213 };

/**
 * Molen und Wellenbrecher der Stufe; Wellenbrecher an Durchlässen (durchlaesse) unterbrochen: dort liegt eine
 * kleine Brücke (bruecken) über flachem Wasser.
 */
export function molen(stufe) {
  const roh = molenRoh(stufe);
  const D = durchlaesse(stufe).filter((d) => d.ueber === 'mole');
  if (!D.length) return roh;
  const out = [];
  for (const m of roh) {
    // Nur Wellenbrecher bekommen Lücken; West- und Ostmole bleiben ganz und vorn (hafensignal.js, fahrwasser-karte.js
    // lesen sie als molen(st)[0] und [1])
    if (!m.name.startsWith('Wellenbrecher')) { out.push(m); continue; }
    // Linienzug an jedem Durchlass auftrennen, der ihn quert (Lücke so breit wie der Durchlass)
    let teile = [m.punkte];
    for (const d of D) {
      const neu = [];
      for (const pts of teile) neu.push(...trenneAn(pts, d.mitte, d.halb + 1.5));
      teile = neu;
    }
    teile.filter((pts) => pts.length >= 2 && linienLaenge(pts) >= 4).forEach((pts, i) => out.push({ ...m, name: i ? `${m.name} (${i + 1})` : m.name, punkte: pts }));
  }
  return out;
}
function linienLaenge(pts) { let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return l; }
/** Linienzug ohne das Stück, das näher als r an (mx, my) liegt (ein Schnitt, zwei Teile). */
function trenneAn(pts, [mx, my], r) {
  const teile = [];
  let akt = [pts[0]];
  const innen = (q) => Math.hypot(q[0] - mx, q[1] - my) < r;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.ceil(l / 1));
    let warInnen = innen(a);
    if (warInnen) akt = [];
    for (let k = 1; k <= n; k++) {
      const t = k / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const jetzt = innen(q);
      if (jetzt && !warInnen) { akt.push(q); teile.push(akt); akt = []; }
      else if (!jetzt && warInnen) akt = [q];
      else if (!jetzt && k === n) akt.push(b);
      warInnen = jetzt;
    }
  }
  if (akt.length >= 2) teile.push(akt);
  return teile;
}

/**
 * Wellenbrecher ab Stufe 3: Steinwälle, die den Hafen nach See hin schützen, dort wo die Natur es nicht tut.
 * Sie laufen von den Molenwurzeln nach Westen und Osten, bis sie auf Land treffen oder weit genug sind.
 * Liegt dort schon Land (Nehrung, Landzunge), gibt es keinen Wellenbrecher.
 */
export function wellenbrecher(stufe) {
  if (stufe < 3) return [];
  const N = natur();
  const out = [];
  const wasser = (x, y) => N.landig(x, y) < 1;
  // Von der Molenwurzel nach außen: über Wasser ein Wall, auf Land (Insel, Landzunge) Pause, danach weiter
  // ohneSchenkel: der Wall schwenkt nicht zum Ufer (Westen ab Stufe 5: dort schließt der Straßendamm das Becken)
  const zug = (name, start, richtung, ende, y, ohneSchenkel = false) => {
    let teil = [start, [start[0] + richtung * 10, y], [start[0] + richtung * 10, y]], x = start[0] + richtung * 10, nr = 1;
    const fertig = () => {
      if (teil && teil.length >= 2 && Math.abs(teil[teil.length - 1][0] - teil[0][0]) >= 24) out.push({ name: nr > 1 ? `${name} ${nr}` : name, punkte: teil, breite: 11 });
      if (teil) nr++;
      teil = null;
    };
    while (richtung < 0 ? x > ende : x < ende) {
      // Stufe 5 läuft der Westwall bis an den Straßendamm (ohneSchenkel); trifft er vorher Land (Nehrung), schließt
      // das schon ab: hinter dem Land kein weiteres Stück über den Strand (sonst Wall auf dem Badestrand Küste 1)
      if (ohneSchenkel && stufe === 5 && nr > 1 && !teil) break;
      x += richtung * 8;
      if (wasser(x, y)) {
        if (!teil) teil = [[x - richtung * 4, y]];
        if (teil.length < 2) teil.push([x, y]); else teil[teil.length - 1] = [x, y];
      } else if (teil) {
        teil[teil.length - 1] = [x - richtung * 2, y];
        fertig();
      }
    }
    // Endet der Wall frei im Wasser, schwenkt er zum Ufer: Sonst führe man außen um ihn herum ins Becken,
    // und Einfahrt und Seeschleuse (Nordsee) wären umsonst (Kartenprüfung 29.11.2026)
    // Liegt dort bis zum Ufer nur Wasser (Bucht), läuft er weiter (höchstens 190), bis er Land trifft oder
    // zum Ufer schwenken kann. Geht beides nicht (Inselhafen, Stufe 6 weit im Westen), schließt ein eigener
    // Anschluss weiter innen das Becken zum Ufer hin; der Rest des Walls bleibt als Schutz davor.
    let anschluss = null;
    const ufer = (xe) => { let yy = y - 8; while (yy > -150 && wasser(xe, yy)) yy -= 8; return wasser(xe, yy) ? null : yy + 4; };
    // Ein Teilstück hinter einer Landzunge (nr > 1), deren Ufer den Wall berührt, schützt nur eine Bucht außerhalb
    // des Hafens: kein Schenkel (dort sucht die Seebrücke ihren Strand)
    const angebunden = nr > 1 && teil && (() => { const yu0 = ufer(teil[0][0]); return yu0 != null && y - yu0 <= 16; })();
    if (teil && teil.length >= 2 && !angebunden && !ohneSchenkel) {
      const ende0 = teil[teil.length - 1][0];
      // Ab Stufe 7 liegt der Yachthafen Ost (BECKEN7, x 226 bis 362) südlich des Walls: Der Ostwall schwenkt
      // erst östlich davon zum Ufer, sonst ginge er mitten durch das Becken
      // Ab Stufe 9 (P72) liegt östlich davon das Werftgelände (bis x 472): der Wall schwenkt erst dahinter
      const frei = (xe) => !(richtung > 0 && stufe >= 7 && xe < (stufe >= 9 ? 480 : 370));
      let xe = ende0, yu = frei(xe) ? ufer(xe) : null, land = false;
      for (let n = 0; yu == null && n < 12; n++) {
        const nx = xe + richtung * 16;
        if (!wasser(nx, y) && frei(nx)) { xe = nx - richtung * 4; land = true; break; }
        xe = nx; yu = frei(xe) ? ufer(xe) : null;
      }
      if (land) teil[teil.length - 1] = [xe, y];
      else if (yu != null) { teil[teil.length - 1] = [xe, y]; teil.push([xe, yu]); }
      else {
        // Auch der Anschluss bleibt aus dem Yachthafen Ost heraus: Er lief sonst bei x 284 quer über Steg E
        // (Küste 3 Seed 7, 7/8, 10/5). Ohne Platz für ihn bleibt der Wall vor dem Becken frei im Wasser.
        for (let xb = ende0 - richtung * 16; richtung < 0 ? xb < teil[0][0] - 40 : xb > teil[0][0] + 40; xb -= richtung * 16) {
          if (!frei(xb)) continue;
          const yb = ufer(xb);
          if (yb != null) { anschluss = { name: `${name} Anschluss`, punkte: [[xb, y], [xb, yb]], breite: 11 }; break; }
        }
      }
    }
    fertig();
    if (anschluss) out.push(anschluss);
  };
  // Ab Stufe 5 läuft der Westwall bis über den Straßendamm (strasseNehrung, Ecke bei x -350 bis -370) und ist mit
  // ihm zu einem Damm verfüllt (punkt, DAMM_KRONE). Früher schwenkte er bei x -260 als zweiter Damm zum Ufer, 100 m
  // neben dem Straßendamm, dazwischen ein toter Wasserstreifen (Welle 1: kuesten-1-5 C1, kuesten-6-bis-10 B3)
  if (stufe >= 5) zug('Wellenbrecher West', [-2, 224], -1, stufe >= 6 ? -400 : DAMM_KRONE.x0 - 4, 212, true);
  else zug('Wellenbrecher West', [146, 222], -1, -250, 212);
  zug('Wellenbrecher Ost', [210, 222], 1, 300, 212);
  return out;
}
