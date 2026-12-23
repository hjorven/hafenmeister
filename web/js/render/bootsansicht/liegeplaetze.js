// Bootsansicht: Liegeplaetze in Weltkoordinaten (Boje, Anker, Box, Bojenfeld) und ob eine Box frei ist.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import { berthFromPlatz } from '../boat-anim.js';
import { HAFEN } from '../../data/harbor.js';
import { ECONOMY } from '../../data/economy.js';
import { bootMass, befahrbar } from '../../world/fahrwasser.js';

export function liegeplaetze(v) {
  const { game, stufe, windFrom } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const bojenPos = (...a) => v.bojenPos(...a);
  const karteJetzt = (...a) => v.karteJetzt(...a);
  const tiefePlan = (...a) => v.tiefePlan(...a);

  // --- Liegeplaetze -------------------------------------------------------------------------
  function bojeBerth(nr) {
    const list = bojenPos();
    const i = Math.max(0, Math.min(list.length - 1, nr | 0));
    const p = list[i];
    let heading = windFrom(), abstand = Infinity;
    if (list.length > 1) {
      // Boote liegen quer zur Bojenreihe nebeneinander, nicht hintereinander, sonst stossen
      // laengere Boote an das Boot an der Nachbarboje. Von beiden Querrichtungen die luvseitige.
      const a = list[Math.max(0, i - 1)], c = list[Math.min(list.length - 1, i + 1)];
      const rx = c.x - a.x, rz = c.z - a.z;
      const reihe = Math.atan2(-rz, rx);
      const quer = [reihe + Math.PI / 2, reihe - Math.PI / 2];
      const w = windFrom();
      heading = Math.cos(quer[0] - w) >= Math.cos(quer[1] - w) ? quer[0] : quer[1];
      for (const q of list) if (q !== p) abstand = Math.min(abstand, Math.hypot(q.x - p.x, q.z - p.z));
    }
    return { id: `boje-${nr}`, x: p.x, z: p.z, heading, kind: 'buoy', abstand };
  }

  // Eine Boje nur fuer ein Boot. Ist die Boje der Spielregeln noch belegt (das vorige Boot legt
  // gerade ab) oder gibt es weniger Bojen als Warteplaetze, nimmt das Boot die naechste freie Boje,
  // sonst ankert es vor der Bojenreihe.
  function warteplatz(nr, selbst) {
    const list = bojenPos();
    const belegt = new Set(), anker = new Set();
    const jetzt = game.time ?? 0;
    for (const o of game.boatAnim.boats) {
      if (o === selbst) continue;
      // berth: wo es liegt oder hinfaehrt; reserviert: gerade vergeben, Fahrt beginnt im naechsten Bild.
      // Nur, solange das Boot dort liegt, dorthin unterwegs ist oder noch daneben steht (W2-09): Wer von der
      // Boje abgelegt hat (abgewiesen, Tagestoern), behielt sie sonst bis 200 m weit weg als Platz, und eine
      // alte Vergabe galt fuer immer, auch wenn das Boot laengst in seiner Box lag. Dann ankerten Wartende
      // weit draussen neben leeren Bojen, oder zwei Boote steuerten dieselbe Boje an (Welle 1, Reede B2).
      const ids = [];
      const bid = String(o.berth?.id ?? '');
      if (bid && (o.moored || o.state === 'docking' || (o.berth.kind === 'buoy' && Math.hypot(o.x - o.berth.x, o.z - o.berth.z) < o.info.length / 2 + 8))) ids.push(bid);
      // Vergabe gilt fuer die ganze Anfahrt (auch den langen Seeweg), bis das Boot an einem anderen Platz liegt
      // oder einen anderen ansteuert, und nie fuer Auslaufende
      const res = o.reserviert != null ? String(o.reserviert) : '';
      const woanders = bid && bid !== res && (o.moored || o.state === 'docking');
      if (res && (jetzt - (o.reserviertAm ?? -1e9) < 5 || (o.state !== 'leaving' && !woanders))) ids.push(res);
      for (const id of ids) {
        if (id.startsWith('boje-')) belegt.add(Number(id.slice(5)));
        if (id.startsWith('anker-')) anker.add(Number(id.slice(6)));
      }
      // Wer noch sichtbar an einer Boje liegt (gerade zugewiesen, legt erst ab), belegt sie weiter:
      // sonst steuert das naechste Boot dieselbe Boje an und liegt kurz auf ihm (Schichttest F5)
      // (nur Boote, die gerade losfahren: wer fest in seiner Box nahe einer Boje liegt, belegt sie nicht)
      if (o.model?.visible !== false && (o.speed ?? 0) < 0.5 && !o.moored && o.state !== 'idle' && o.state !== 'moored') {
        for (let i = 0; i < list.length; i++) if (Math.hypot(list[i].x - o.x, list[i].z - o.z) < o.info.length / 2 + 6) belegt.add(i);
      }
    }
    const reserviere = (b) => { if (selbst) { selbst.reserviert = b.id; selbst.reserviertAm = jetzt; } return b; };
    const w = Math.max(0, Math.min(list.length - 1, nr | 0));
    if (!belegt.has(w)) return reserviere(bojeBerth(w));
    let best = -1;
    for (let i = 0; i < list.length; i++) {
      if (belegt.has(i)) continue;
      if (best < 0 || Math.abs(i - w) < Math.abs(best - w)) best = i;
    }
    if (best >= 0) return reserviere(bojeBerth(best));
    // Ankerplatz im Ankerbereich der Landschaft (Kreis, ab Stufe 5 ein eigener fuer XL),
    // Raster mit 20 m Abstand, alle Boote liegen im selben Wind und damit parallel.
    let k = 0;
    while (anker.has(k)) k++;
    const b = bojeBerth(Math.floor(list.length / 2));
    // feste Ankerplaetze der Landschaft (PR 98), vorne zuerst, passend zur Bootsgroesse
    const RANG = { S: 0, M: 1, L: 2, XL: 3, XXL: 4 };
    const plaetze = game.landscape?.warteplaetze?.ankerplaetze;
    if (plaetze?.length) {
      const g = RANG[selbst?.info.size] ?? 1;
      // nur Ankerplaetze in freiem, tiefem Wasser (nie im Gelaende oder an einem Steg)
      const mass = selbst ? bootMass(selbst.info) : { r: 3, t: 1 };
      const karteA = karteJetzt();
      // und nicht dort, wo ein Besuchsschiff (Kreuzfahrtschiff, Marine, Windjammer) ein- und auslaeuft oder dreht
      // (game.besuchsKorridor aus render/services-besuch.js; Welle 1 Kuesten 6-10 B1)
      const imWeg = (x, z, r) => !!game.besuchsKorridor?.(x, z, r);
      const idx = plaetze.findIndex((q, i) => !anker.has(i) && (RANG[q.groesse] ?? 2) >= g && befahrbar(karteA, q.x, q.z, mass.r * 0.8, mass.t) && !imWeg(q.x, q.z, (q.schwoikreisM ?? 10) + 2));
      if (idx >= 0) {
        const q = plaetze[idx];
        return reserviere({ id: `anker-${idx}`, x: q.x, z: q.z, heading: b.heading, kind: 'buoy', abstand: (q.schwoikreisM ?? 10) * 2, kreis: q.schwoikreisM ?? 10 });
      }
      k = Math.max(k, plaetze.length);
      while (anker.has(k)) k++;
    }
    const gross = selbst && (selbst.info.size === 'XL' || selbst.info.size === 'XXL');
    const bereiche = game.landscape?.warteplaetze?.ankerbereiche ?? [];
    const bereich = bereiche.find((q) => (q.groesse === 'XL') === !!gross) ?? bereiche[0];
    const mitte = bereich ? { x: bereich.x, z: bereich.z } : (() => {
      const fx = Math.cos(b.heading), fz = -Math.sin(b.heading);
      return { x: b.x + fx * 40, z: b.z + fz * 40 };
    })();
    // Ausweichplatz in Ringen um die Mitte: nur in freiem, tiefem Wasser, nie an Land oder im Flachen
    const d = gross ? 60 : 20;
    const massA = selbst ? bootMass(selbst.info) : { r: 3, t: 1 };
    const karteB = karteJetzt();
    let p = null, dd = d;
    // Erst mit vollem Abstand, dann enger: Fand die Ringsuche gar nichts, lag der Platz vorher ungeprueft im
    // naechsten Ring, ein XL ankerte an Land (Zeitraffer ostsee-3-pc, Stufe 5, anker-26 bei -125/-166)
    for (const abst of [d, d * 0.6, d * 0.4]) {
      for (let n = 0, j = k; n < 240; n++, j++) {
        if (anker.has(j)) continue;
        const q = ankerSlot(j, abst);
        // ausserhalb der Karte gilt befahrbar() als offenes Wasser: dort zusaetzlich die Wassertiefe des
        // Gelaendes pruefen (am Rand der Welt ist sie 0, das Boot laege sonst an Land)
        // Gelaendes pruefen (am Rand der Welt ist sie 0, das Boot laege sonst an Land), und zwar im ganzen
        // Schwoikreis: nur die Mitte zu pruefen liess ein XL dicht vor einer Kueste hinter dem Kartenrand ankern
        // (Kueste 12, Stufe 7, z -375)
        const ax = mitte.x + q.x, az = mitte.z + q.z, rk = Math.max(massA.r, abst * 0.4);
        const tiefOk = (x, z) => (tiefePlan(x, z) ?? 99) >= massA.t + 0.3;
        const kreisOk = tiefOk(ax, az) && [0, 1, 2, 3, 4, 5, 6, 7].every((w) => tiefOk(ax + Math.cos(w * Math.PI / 4) * rk, az + Math.sin(w * Math.PI / 4) * rk));
        // und innerhalb der Fahrwasserkarte: nur dort findet die Anfahrt einen Weg um Land herum
        const inKarte = ax - rk >= karteB.x0 && ax + rk <= karteB.x1 && az - rk >= karteB.z0 && az + rk <= karteB.z1;
        if (inKarte && kreisOk && befahrbar(karteB, ax, az, rk, massA.t) && !game.besuchsKorridor?.(ax, az, rk + 2)) { k = j; p = q; dd = abst; break; }
      }
      if (p) break;
    }
    // Gar kein freier Ankerplatz im Wasser: an die mittlere Warteboje (liegt sicher im Wasser), lieber
    // dicht neben einem anderen Boot als an Land
    if (!p) return reserviere(b);
    return reserviere({ id: `anker-${k}`, x: mitte.x + p.x, z: mitte.z + p.z, heading: b.heading, kind: 'buoy', abstand: dd, kreis: gross ? Math.min(30, dd / 2) : 10 });
  }

  // k-ter Ankerplatz: Mitte, dann Ringe mit dem Abstand d (6, 12, 18 ... Plaetze je Ring)
  function ankerSlot(k, d) {
    if (k === 0) return { x: 0, z: 0 };
    let ring = 1, rest = k - 1;
    while (rest >= ring * 6) { rest -= ring * 6; ring++; }
    const a = (rest / (ring * 6)) * Math.PI * 2;
    return { x: Math.cos(a) * ring * d, z: Math.sin(a) * ring * d };
  }

  // info: das Boot, das an den Platz soll (nur fuer Paeckchenplaetze 'B27+' noetig, P27)
  function platzBerth(platzId, info = null) {
    if (game.sim?.istPaeckchen?.(platzId)) return game.paeckchen?.berth?.(platzId, info) ?? null;
    const p = HAFEN.plaetze.find((q) => q.id === platzId);
    if (!p) return null;
    const st = stufe();
    // Bojenfeld (P36): Muringboje im See, das Boot macht mit dem Bug an der Boje fest und schwojt im Wind
    if (p.art === 'boje') {
      const l = p.lage?.[String(st)];
      if (!l) return null;
      const abstand = (ECONOMY.bojenfeld?.abstand ?? 22) * 0.62;
      return { id: p.id, x: l[0] * 0.62, z: -l[1] * 0.62, heading: windFrom(), kind: 'buoy', abstand, length: 2, width: 2 };
    }
    let b;
    try { b = berthFromPlatz(p, st, HAFEN); } catch { return null; }
    // Was die Stege-Grafik tatsaechlich gezeichnet hat, gewinnt (gleiche Stufe, gleiche Lage)
    const sp = game.stege?.platz?.(platzId);
    if (sp) {
      b.x = sp.x; b.z = sp.z;
      if (sp.richtung !== undefined) b.heading = (sp.richtung * Math.PI) / 180;
      if (sp.laenge) b.length = sp.laenge;
      if (sp.breite) b.width = sp.breite;
    }
    const bauart = p.art === 'kai' ? 'kai' : p.steg === 'D' ? 'schwimmsteg' : 'holz';
    const deck = game.stege?.deckHoehe?.(bauart);
    if (deck) b.deck = deck + 0.1;
    return b;
  }

  /** Ist die Box frei? Kein anderes Boot hat sie als Platz, und keins steht noch in ihr. */
  function platzFrei(platzId, b, selbst) {
    const fx = Math.cos(b.heading), fz = -Math.sin(b.heading);
    for (const o of game.boatAnim.boats) {
      if (o === selbst) continue;
      if (o.berth?.id === platzId) return false;
      // fest an einem anderen Platz (Nachbarbox): stoert nicht
      if (o.moored && o.berth) continue;
      // nur Boote, deren Mitte im Rechteck der Box liegt (Boxachsen), mit etwas Rand fuer den Rumpf
      const rx = o.x - b.x, rz = o.z - b.z;
      const laengs = rx * fx + rz * fz, quer = rx * -fz + rz * fx;
      if (Math.abs(laengs) < b.length / 2 + o.info.length * 0.3 && Math.abs(quer) < b.width / 2) return false;
    }
    return true;
  }

  Object.assign(v, { warteplatz, platzBerth, platzFrei });
}
