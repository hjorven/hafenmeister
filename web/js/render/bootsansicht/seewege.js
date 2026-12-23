// Bootsansicht: Wege hinaus auf See, Vorbeifahrer, Punkte fuer Tagestoerns und kuerzere Anfahrt.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import { HAFEN } from '../../data/harbor.js';
import { route, bootMass, erreichbar, befahrbar, zellMitte } from '../../world/fahrwasser.js';

export function seewege(v) {
  const { game, stufe } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const karteJetzt = (...a) => v.karteJetzt(...a);
  const karteSig = (...a) => v.karteSig(...a);
  const tiefePlan = (...a) => v.tiefePlan(...a);
  const flaeche = (...a) => v.flaeche(...a);
  const grosserSeeweg = (...a) => v.grosserSeeweg(...a);
  const vorbeiWegDraussen = (...a) => v.vorbeiWegDraussen(...a);

  // --- Wege fuer Kulisse und Besuchsschiffe (render/boats/verkehr.js, render/services-besuch.js) ---
  // Alles aus der Karte: kein fester Punkt auf See, damit jede Gelaendeform (auch aus Seed) passt.
  // Masse: hart = Rumpf plus Rand (darf nie unterschritten werden), weich = Wunschabstand (bootMass).
  function masse(info) {
    const m = bootMass(info);
    const B = info.beam ?? (info.length ?? 6) * 0.33;
    return { r: m.r, hart: Math.min(m.r, B / 2 + ({ S: 1, M: 1.2, L: 1.5, XL: 2.5, XXL: 3.5 }[info.size] ?? 1.5)), t: m.t };
  }
  // Randzellen der Karte in einer befahrbaren Flaeche, mit Richtung nach draussen
  function randZellen(k, ok) {
    const out = [];
    for (let i = 0; i < k.nx; i += 2) {
      if (ok[i]) out.push({ c: i, nx: 0, nz: -1 });
      const u = (k.nz - 1) * k.nx + i;
      if (ok[u]) out.push({ c: u, nx: 0, nz: 1 });
    }
    for (let j = 0; j < k.nz; j += 2) {
      if (ok[j * k.nx]) out.push({ c: j * k.nx, nx: -1, nz: 0 });
      if (ok[j * k.nx + k.nx - 1]) out.push({ c: j * k.nx + k.nx - 1, nx: 1, nz: 0 });
    }
    return out.map((e) => ({ ...zellMitte(k, e.c), nx: e.nx, nz: e.nz }));
  }
  // Vom Kartenrand weiter hinaus, bis man es nicht mehr sieht (hoechstens 24 Schritte zu 15 m).
  // Nur ueber Wasser mit mindestens t Tiefe (ausserhalb der Karte kennt nur das Gelaende die Tiefe).
  // B: Rumpfbreite. Geprueft wird die ganze Breite (plus 1 m), nicht nur die Mittellinie: Ein 13 m
  // breites Schiff streifte sonst eine Sandbank neben seinem Kurs (Haertetest 15.11., Korvette).
  // Der Kurs folgt dem tiefen Wasser bis 60 Grad schraeg zum Rand (schraeges Seegatt im Bodden),
  // bleibt aber immer nach draussen gerichtet.
  // Ergebnis: Punkte nach p (ohne p); leer, wenn es von p aus nicht weitergeht.
  function hinaus(p, L, t = 1, B = 0) {
    const h = B > 0 ? B / 2 + 1 : 0;
    const tief1 = (x, z) => (tiefePlan(x, z) ?? 99) >= t;
    const frei = (x, z, ux, uz) => tief1(x, z) && (!h || (tief1(x - uz * h, z + ux * h) && tief1(x + uz * h, z - ux * h)));
    if (!(p.nx || p.nz)) return [];
    const out = [];
    let q = { x: p.x, z: p.z }, ux = p.nx, uz = p.nz;
    for (let i = 0; i < 24 && game.boatAnim.imBild?.(q.x, q.z, L + 6); i++) {
      // Erst ein Kurs, auf dem auch der Bug (halbe Laenge voraus) im tiefen Wasser liegt, sonst kuerzer
      let kurs = null;
      for (const bug of [L / 2, L / 4, 0]) {
        for (const w of [0, 20, -20, 40, -40, 60, -60]) {
          const a = w * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
          const vx = ux * c - uz * s, vz = ux * s + uz * c;
          if (vx * p.nx + vz * p.nz < 0.45) continue;
          if (!frei(q.x + vx * 7.5, q.z + vz * 7.5, vx, vz)) continue;
          let ok = true;
          for (let d = 15; ok && d <= 15 + bug + 0.1; d += 8) ok = frei(q.x + vx * d, q.z + vz * d, vx, vz);
          if (ok) { kurs = [vx, vz]; break; }
        }
        if (kurs) break;
      }
      if (!kurs) break;
      [ux, uz] = kurs;
      q = { x: q.x + ux * 15, z: q.z + uz * 15 };
      out.push(q);
    }
    return out;
  }
  // Kuerzt den Weg ab Index ab: laesst Ecken aus, wo die gerade Linie samt Rumpfbreite (plus 1 m) im
  // tiefen Wasser liegt. Nur am Ende des Wegs (Kartenrand und draussen, weit weg von Stegen, die das
  // Gelaende nicht kennt). Sonst fuhr die Korvette im Bodden erst in die Ecke am Kartenrand und streifte
  // dort das Ufer, bevor sie ins Seegatt drehte.
  function eckenKappen(weg, ab, t, B) {
    const h = B / 2 + 1;
    const tief1 = (x, z) => (tiefePlan(x, z) ?? 99) >= t;
    const linieFrei = (a, b) => {
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d < 1) return true;
      const ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
      for (let s = 0; s <= d; s += 4) {
        const x = a.x + ux * s, z = a.z + uz * s;
        if (!tief1(x, z) || !tief1(x - uz * h, z + ux * h) || !tief1(x + uz * h, z - ux * h)) return false;
      }
      return true;
    };
    const out = weg.slice(0, ab + 1);
    let i = ab;
    while (i < weg.length - 1) {
      let j = Math.min(weg.length - 1, i + 6);
      while (j > i + 1 && !linieFrei(weg[i], weg[j])) j--;
      out.push(weg[j]);
      i = j;
    }
    return out;
  }
  // Liegeplaetze der Stufe in Weltmetern (Vorbeifahrer bleiben davon weg)
  function plaetzeWelt() {
    const st = String(stufe());
    const U = HAFEN.einheiten?.meterProEinheit ?? 0.62;
    const out = [];
    for (const p of HAFEN.plaetze ?? []) {
      const l = p.lage?.[st];
      if (l) out.push({ x: l[0] * U, z: -l[1] * U });
    }
    return out;
  }

  /**
   * Weg von einem Punkt im Revier hinaus auf See, ausserhalb des Bildes.
   * o: { breiteM, laengeM, tiefgangM, groesse, nahBei: {x, z} (bevorzugter Ausgang, z. B. der alte Seepunkt) }
   * Ergebnis: Punkte ab von (ohne von) bis draussen, oder null, wenn kein Rand erreichbar ist.
   */
  const seeWegCache = new Map();
  function seeWeg(von, o = {}) {
    const k = karteJetzt();
    const info = { size: o.groesse ?? 'XL', beam: o.breiteM ?? 8, length: o.laengeM ?? 30, draft: o.tiefgangM ?? 2 };
    const key = `${karteSig()}|${von.x.toFixed(1)}|${von.z.toFixed(1)}|${info.size}|${info.beam}|${info.length}|${info.draft}|${o.nahBei ? `${o.nahBei.x.toFixed(0)},${o.nahBei.z.toFixed(0)}` : ''}`;
    if (seeWegCache.has(key)) return seeWegCache.get(key)?.map((p) => ({ ...p })) ?? null;
    if (seeWegCache.size > 64) seeWegCache.clear();
    const m = masse(info);
    // Grosse Schiffe (Besuche der Services): ganzer Weg bis hinter den Aussenring ueber das grobe Raster,
    // unabhaengig von der Kamera. Der alte Weg (Kartenrand und ein Stueck hinaus) bleibt Rueckfall.
    let erg = grosserSeeweg(von, info, m);
    if (erg) { seeWegCache.set(key, erg); return erg.map((p) => ({ ...p })); }
    for (const t of [m.t, Math.min(m.t, 2.5)]) {
      const ok = erreichbar(k, von.x, von.z, m.hart, t);
      const rand = randZellen(k, ok);
      if (!rand.length) continue;
      const ziel = o.nahBei ?? von;
      rand.sort((a, b) => Math.hypot(a.x - ziel.x, a.z - ziel.z) - Math.hypot(b.x - ziel.x, b.z - ziel.z));
      // Lieber ein Ausgang, hinter dem das ganze Schiff frei aus dem Bild kommt; sonst der, hinter dem
      // es am weitesten im tiefen Wasser hinaus kommt (nicht am Kartenrand stehen bleiben)
      let notfall = null, notfallN = -1;
      // die naechsten Ausgaenge und dazu welche rundum verteilt (der alte Seepunkt kann in einer Bucht liegen)
      const weit = rand.slice(10);
      const wahl = [...rand.slice(0, 10), ...Array.from({ length: Math.min(10, weit.length) }, (_, i) => weit[Math.floor(i * weit.length / Math.min(10, weit.length))])];
      for (const p of wahl) {
        const w = route(k, von, p, { r: m.r, rMin: m.hart, t, rechts: 0, flachErlaubt: false });
        if (!w.ok || !w.amZiel) continue;
        const raus = hinaus(p, info.length, t, info.beam);
        const weg = eckenKappen([...w.punkte, ...raus], Math.max(0, w.punkte.length - 3), t, info.beam);
        const ende = weg[weg.length - 1];
        if (game.boatAnim.imBild?.(ende.x, ende.z, info.length + 6)) {
          if (raus.length > notfallN) { notfall = weg; notfallN = raus.length; }
          continue;
        }
        erg = weg;
        break;
      }
      erg ??= notfall;
      if (erg) break;
    }
    seeWegCache.set(key, erg);
    return erg?.map((p) => ({ ...p })) ?? null;
  }

  /**
   * Weg eines Vorbeifahrers: von einem Rand der Karte zu einem anderen, ueber offenes Wasser,
   * mit Abstand zu allen Liegeplaetzen. Ergebnis { start, punkte } oder null.
   */
  function vorbeiWeg(info) {
    // Vor dem ersten Spielstand noch keinen Weg: im Testmodus (?stufe=6/7) plante ein Vorbeifahrer sonst auf
    // der Karte der Stufe 1 und fuhr durch die Pieren P und MA (Pruefwelle 29.11.). Die Karte nicht mit der
    // Stufe aus der Adresse vorab rechnen: das kostete auf grossen Kuesten rund 20 s beim Laden.
    if (!game.state) return null;
    const k = karteJetzt();
    // Randabschnitte, die mit dem Hafen verbunden sind (fuer ein kleines Boot); ob das grosse Schiff
    // durchpasst, entscheidet die Wegsuche mit seinem eigenen Mass
    const f = flaeche({ size: 'S', length: 7, beam: 2.5, draft: 1 });
    // Die See im Spiel ist am Kartenrand 5 bis 7 m tief: grosse Schiffe rechnen hoechstens mit 4,5 m
    const m0 = masse(info), m = { ...m0, t: Math.min(m0.t, 4.5) };
    const sek = f.sektoren.filter(([n]) => !n.startsWith('see-'));
    if (sek.length < 2) return null;
    const plaetze = plaetzeWelt();
    const L = info.length ?? 8;
    // Wartebojen, Ankerplaetze und Bojenfeld: dort liegen Boote. Der Vorbeifahrer bleibt ausserhalb ihres
    // Schwoikreises (Welle 1, Kuesten 1-5 B2: ein XXL-Vorbeifahrer fuhr im Bodden Stufe 6 durch ankernde Gaeste)
    const wp = game.landscape?.warteplaetze ?? {};
    const halb = (info.beam ?? L * 0.3) / 2 + 6;
    const liegen = [
      ...(wp.bojen ?? []).map((q) => ({ x: q.x, z: q.z, r: 6 + halb })),
      ...(wp.ankerplaetze ?? []).map((q) => ({ x: q.x, z: q.z, r: (q.schwoikreisM ?? 8) + halb })),
      ...(game.landscape?.bojenfeld ?? []).map((q) => ({ x: q.x, z: q.z, r: 6 + halb })),
    ];
    const nah = (p, d) => plaetze.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < d) || liegen.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r);
    for (let versuch = 0; versuch < 10; versuch++) {
      const i = Math.floor(Math.random() * sek.length);
      let j = Math.floor(Math.random() * (sek.length - 1));
      if (j >= i) j++;
      const a = sek[i][1][Math.floor(Math.random() * sek[i][1].length)];
      const b = sek[j][1][Math.floor(Math.random() * sek[j][1].length)];
      if (Math.hypot(a.x - b.x, a.z - b.z) < 150) continue;
      if (!befahrbar(k, a.x, a.z, m.hart, m.t) || !befahrbar(k, b.x, b.z, m.hart, m.t)) continue;
      const w = route(k, a, b, { r: m.r + 4, rMin: m.hart, t: m.t, rechts: Math.min(4, m.r), flachErlaubt: false });
      if (!w.ok || !w.amZiel) continue;
      // Abstand zu den Liegeplaetzen: Vorbeifahrer fahren nicht durch den Hafen
      const abstand = 25 + L * 0.3;
      if (w.punkte.some((p) => nah(p, abstand))) continue;
      const pts = [];
      for (let n = 1; n < w.punkte.length; n++) {
        const p = w.punkte[n - 1], q = w.punkte[n];
        const d = Math.hypot(q.x - p.x, q.z - p.z), st = Math.ceil(d / 6);
        for (let s = 1; s <= st; s++) pts.push({ x: p.x + (q.x - p.x) * s / st, z: p.z + (q.z - p.z) * s / st });
      }
      if (pts.some((p) => nah(p, abstand))) continue;
      const rein = hinaus(a, L, m.t, info.beam).reverse();
      const start = rein.shift() ?? { x: a.x + a.nx * 15, z: a.z + a.nz * 15 };
      const raus = hinaus(b, L, m.t, info.beam);
      const weg = { start, punkte: [...rein, { x: a.x, z: a.z }, ...w.punkte, ...(raus.length ? raus : [{ x: b.x + b.nx * 15, z: b.z + b.nz * 15 }])] };
      // Ausserhalb der Karte kennt die Wegsuche das Gelaende nicht (Kueste 4: das Stueck hinaus endete
      // auf einer Sandbank): den ganzen Weg alle 4 m gegen flaches Wasser pruefen
      if (game.landscape?.tiefeBei && !wegTief([weg.start, ...weg.punkte], Math.min(m.t, 1.5))) continue;
      return weg;
    }
    return info.size === 'XXL' || L > 40 ? vorbeiWegDraussen(info, m) : null;
  }

  function wegTief(pts, t) {
    const tb = tiefePlan;
    for (let j = 1; j < pts.length; j++) {
      const a = pts[j - 1], b = pts[j], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4));
      for (let q = 0; q < n; q++) if (tb(a.x + (b.x - a.x) * q / n, a.z + (b.z - a.z) * q / n) < t) return false;
    }
    return true;
  }

  // Punkt fuer einen Tagestoern: freies, tiefes Wasser mit Platz fuer einen grossen Kreis
  function rundePunkt(info, wunsch, radius) {
    const k = karteJetzt();
    const f = flaeche(info);
    let best = null, bw = -Infinity;
    for (let c = 0; c < f.ok.length; c += 2) {
      if (!f.ok[c]) continue;
      const p = zellMitte(k, c);
      // Hinter dem Kartenrand kennt das Abstandsfeld kein Land: freies Wasser hoechstens bis zum Rand zaehlen.
      // Sonst kreiste ein Tagestoern an einer Kueste dicht hinter dem Rand (Kueste 12, Stufe 7, z -372) ueber Land.
      const fr = Math.min(k.frei[c], p.x - k.x0, k.x1 - p.x, p.z - k.z0, k.z1 - p.z);
      if (fr < f.r + 6) continue;
      const w = Math.min(fr, radius + f.r + 4) * 3 - Math.hypot(p.x - wunsch.x, p.z - wunsch.z) * 0.15;
      if (w > bw) { bw = w; best = { x: p.x, z: p.z, frei: fr }; }
    }
    return best ?? { ...wunsch, frei: radius + f.r };
  }

  // Anfahrt kuerzen: Der Start am Kartenrand liegt oft weit ausserhalb des Bildes. Das Boot beginnt
  // stattdessen auf seinem Weg kurz bevor es ins Bild kommt; was niemand sieht, muss es nicht fahren.
  // So dauert die Anfahrt zur Boje bei jeder Kameraeinstellung etwa gleich lang.
  function naeherStart(info, start, ziel) {
    if (!game.boatAnim.imBild || !ziel) return start;
    const L = info.length ?? 8;
    const { r, t } = bootMass(info);
    const w = route(karteJetzt(), start, ziel, { r, rMin: (info.beam ?? 3) / 2 + 0.35, t });
    if (!w.ok) return start;
    const frei = (p) => game.boatAnim.boats.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > (L + o.info.length) / 2 + 8);
    let vorher = start;
    let px = start.x, pz = start.z;
    for (const q of w.punkte) {
      const d = Math.hypot(q.x - px, q.z - pz), n = Math.max(1, Math.ceil(d / 5));
      for (let i = 1; i <= n; i++) {
        const p = { x: px + (q.x - px) * i / n, z: pz + (q.z - pz) * i / n };
        if (game.boatAnim.imBild(p.x, p.z, L + 6)) return vorher;
        // hoechstens bis 40 m vor das Ziel (dort soll man es noch heranfahren sehen)
        if (Math.hypot(ziel.x - p.x, ziel.z - p.z) < 40 + L) return vorher;
        // Kurs zum naechsten Wegpunkt mitgeben (wer schon faehrt, soll nicht erst wenden)
        if (frei(p) && befahrbar(karteJetzt(), p.x, p.z, r * 0.8, t)) vorher = { ...p, h: Math.atan2(-(q.z - pz), q.x - px) };
      }
      px = q.x; pz = q.z;
    }
    return vorher;
  }

  Object.assign(v, { seeWeg, vorbeiWeg, rundePunkt, naeherStart });
}
