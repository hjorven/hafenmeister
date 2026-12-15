// Bootsansicht: Fahrwasserkarte des Gelaendes (world/fahrwasser.js), Start- und Randpunkte, Wegsuche
// fuer boat-anim und game.fahrwasser fuer andere Module.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import * as THREE from 'three';
import { HAFEN } from '../../data/harbor.js';
import { seebrueckeStrecke } from '../landschaft/strand.js';
import { molen, SCHWIMMWELLENBRECHER } from '../landschaft/gelaende.js';
import { baueKarte, route, hindernisseAusHafen, bootMass, erreichbar, befahrbar, sichtlinie, zellMitte, einfahrtAlsEinbahn } from '../../world/fahrwasser.js';

// In offenem Wasser liegen die Bahnen der Ein- und der Auslaufenden so weit auseinander (Meter)
export const BAHN_ABSTAND_M = 24;

export function fahrwasserKarte(v) {
  const { game, stufe } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const bojenPos = (...a) => v.bojenPos(...a);
  const seeWeg = (...a) => v.seeWeg(...a);
  const freiRadius = (...a) => v.freiRadius(...a);
  const grobRaster = (...a) => v.grobRaster(...a);
  const rumpfAnLand = (...a) => v.rumpfAnLand(...a);
  const grobAbstand = (...a) => v.grobAbstand(...a);
  const vorbeiWeg = (...a) => v.vorbeiWeg(...a);

  // --- Fahrwasser: Wege, Start- und Zielpunkte aus der Karte des Gelaendes (world/fahrwasser.js) ---
  // Kein Boot faehrt durch Land, Strand, Molen oder Stege: jede Fahrt sucht ihren Weg im Raster aus
  // Wassertiefe (game.landscape.tiefeBei) und Hindernissen (Stege und Liegeplaetze aus HAFEN).
  // Grundbereich; liegt die Seebruecke (landschaft/strand.js) weiter draussen, waechst das Raster fuer
  // diese Karte bis 20 m um die Bruecke (ausserhalb gilt offenes Wasser, eine Bruecke dort waere unsichtbar).
  // Tiefe fuer Wege und Karten: bei Niedrigwasser (Nordsee, game.landscape.tiefeNiedrig), damit ein bei Flut
  // geplanter Weg auch bei Ebbe im Wasser bleibt. Ostsee: wie tiefeBei.
  const tiefePlan = (x, z) => (game.landscape?.tiefeNiedrig ?? game.landscape?.tiefeBei)?.(x, z);
  const BEREICH = { x0: -430.5, x1: 320, z0: -361, z1: 140 };
  function bereichMit(sb) {
    if (!sb) return BEREICH;
    const U = HAFEN.einheiten?.meterProEinheit ?? 0.62, xs = [sb.fuss[0] * U, sb.kopf[0] * U], zs = [-sb.fuss[1] * U, -sb.kopf[1] * U];
    // Zellen bleiben auf dem Gitter des Grundbereichs (sonst verschieben sich alle Abstaende leicht)
    const ab = (v, o) => o + Math.floor((v - o) / 1.5) * 1.5;
    return {
      x0: Math.min(BEREICH.x0, ab(Math.min(...xs) - 20, BEREICH.x0)), x1: Math.max(BEREICH.x1, Math.max(...xs) + 20),
      z0: Math.min(BEREICH.z0, ab(Math.min(...zs) - 20, BEREICH.z0)), z1: Math.max(BEREICH.z1, Math.max(...zs) + 20),
    };
  }
  // Einfahrt zwischen den Molen (Einbahn-Abschnitt): so viele Boote je Richtung zugleich
  const EINFAHRT_KONVOI = 6;

  let einfahrtNr = -1;
  let einfahrtLage = null;            // { x, z, a, b }: Mitte und Molenkoepfe der Einfahrt (Hafensignal, P91)
  let karte = null, karteSig = '', karteAlt = true, karteHindernisse = { linien: [], rechtecke: [] };
  const flaechen = new Map();         // Groessenklasse -> { r, t, sektoren }
  function karteJetzt() {
    const st = stufe();
    const ls = game.landscape;
    // Seebruecke: liegt je Form, Seed und Stufe anders und steht erst fest, wenn das Gelaende gebaut
    // ist (vorher null) - deshalb Teil der Signatur, sonst bliebe eine frueh gebaute Karte ohne Bruecke
    const sb = seebrueckeStrecke(st, (ls?.region?.id ?? ls?.region) === 'nordsee' ? 'nordsee' : 'ostsee');
    const bfSig = (ls?.bojenfeld ?? []).slice(0, 1).map((b) => `${Math.round(b.x)},${Math.round(b.z)}`).join('') || '-';
    const sig = `${bfSig}|${sb ? sb.fuss.map(Math.round).join(',') : '-'}|${st}|${ls?.stufe ?? ''}|${ls?.region ?? ''}|${game.stegbild?.aktuell?.()?.nr ?? HAFEN.stegbild?.nr ?? 0}|${game.gelaende?.aktuell?.()?.nr ?? 1}|${game.gelaende?.aktuell?.()?.seed ?? 1}`;
    if (karte && !karteAlt && sig === karteSig) return karte;
    const tiefe = ls?.tiefeBei ? (x, z) => tiefePlan(x, z) : () => 3;
    const w = ls?.warteplaetze ?? {};
    const weich = [];
    for (const bj of w.bojen ?? []) weich.push({ x: bj.x, z: bj.z, r: 14, kosten: 8 });
    for (const a of w.ankerplaetze ?? []) weich.push({ x: a.x, z: a.z, r: (a.schwoikreisM ?? 8) + 4, kosten: 6 });
    // Bojenfeld (P36): Durchfahrt zwischen den Muringbojen meiden (wer zu einer Boje will, kommt trotzdem hin)
    for (const bj of ls?.bojenfeld ?? []) weich.push({ x: bj.x, z: bj.z, r: 12, kosten: 6 });
    // Molen samt Steinschuettung am Kopf (terrain.js: Steine bis 0,95 Breiten um den Kopf) sind hart,
    // auch wo das Gelaenderaster sie zwischen zwei Zellen verliert (Feature-Test: Bug im Molenkopf)
    const h = hindernisseAusHafen(HAFEN, st, { seebruecke: sb });
    const linien = [...(h.linien ?? [])];
    if (st >= 3) for (const m of molen(st)) {
      const pts = m.punkte.map(([px, py]) => ({ x: px * 0.62, z: -py * 0.62 }));
      const w = m.breite * 0.62;
      linien.push({ punkte: pts, breite: w * 0.9 });
      const k = pts[pts.length - 1];
      linien.push({ punkte: [k, { x: k.x + 0.01, z: k.z }], breite: 2 * (w * 0.95 + 0.9) });
    }
    // Schwimmwellenbrecher ab Stufe 4 (Pontonkette, render/buildings.js): hart, sonst fuhren Boote hindurch.
    // Dieselbe Kurve wie das Modell (Spline durch die Punkte), die Pontons sind 2,6 m breit.
    if (st >= SCHWIMMWELLENBRECHER.ab) {
      const kurve = new THREE.CatmullRomCurve3(SCHWIMMWELLENBRECHER.punkte.map(([px, py]) => new THREE.Vector3(px * 0.62, 0, -py * 0.62)));
      linien.push({ punkte: kurve.getSpacedPoints(40).map((q) => ({ x: q.x, z: q.z })), breite: SCHWIMMWELLENBRECHER.breite * 0.62 });
    }
    karte = baueKarte({ tiefe, bereich: bereichMit(sb), ...h, linien, weich, engRadius: 5 });
    // Hafeneinfahrt zwischen den Koepfen von West- und Ostmole: Einbahn mit Konvois, Auslaufende zuerst
    einfahrtNr = -1;
    einfahrtLage = null;
    if (st >= 3) {
      const [west, ost] = molen(st);
      if (west && ost) {
        const kopf = (m) => { const [px, py] = m.punkte[m.punkte.length - 1]; return { x: px * 0.62, z: -py * 0.62 }; };
        const a = kopf(west), b = kopf(ost);
        einfahrtNr = einfahrtAlsEinbahn(karte, a, b, 16);
        if (einfahrtNr >= 0) einfahrtLage = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, a, b };
      }
    }
    karteHindernisse = { linien, rechtecke: h.rechtecke ?? [] };
    karteSig = sig;
    karteAlt = false;
    flaechen.clear();
    game.boatAnim.engstellenNeu?.();
    ausDemLandHeben(karte);
    if (einfahrtNr >= 0) game.boatAnim.engstellen?.konvoi?.set(einfahrtNr, EINFAHRT_KONVOI);
    game.emit('fahrwasser:karte', { stufe: st, engstellen: karte.eng.liste.length });
    return karte;
  }
  // Neue Stufe: Molen, Kai und Damm entstehen auf einen Schlag. Ein Boot, das genau dort faehrt oder wartet,
  // stand danach im neuen Land und fuhr ueber die Mole weiter (Zeitraffer P90: am Morgen des Aufstiegs auf
  // Stufe 5 bis zu neun Boote zugleich auf der neuen Mole an der Einfahrt). Solche Boote ruecken unauffaellig ins
  // naechste freie Wasser; ihre Fahrt plant danach ohnehin neu (neue Karte, engstellenNeu).
  function ausDemLandHeben(k) {
    const wasser = game.landschaft?.istWasser;
    if (typeof wasser !== 'function') return;
    for (const a of game.boatAnim?.boats ?? []) {
      if (!a.info || a.moored || a.model?.visible === false || !a.model?.parent) continue;
      if (wasser(a.x, a.z)) continue;
      const r = (a.info.beam ?? a.info.length * 0.33) / 2 + 0.5;
      let ziel = null;
      for (let d = 2; d <= 40 && !ziel; d += 2) {
        for (let w = 0; w < 16; w++) {
          const x = a.x + Math.cos((w / 16) * Math.PI * 2) * d, z = a.z + Math.sin((w / 16) * Math.PI * 2) * d;
          if (wasser(x, z) && befahrbar(k, x, z, r, 0.3)) { ziel = { x, z }; break; }
        }
      }
      if (!ziel) continue;
      a.x = ziel.x; a.z = ziel.z;
      a.model.position.x = ziel.x; a.model.position.z = ziel.z;
    }
  }
  // Sofort neu bauen (nicht erst bei der naechsten Fahrt): laufende Fahrten planen dann neu
  let neuBauen = null;
  const karteVeraltet = () => {
    karteAlt = true;
    if (!neuBauen) neuBauen = setTimeout(() => { neuBauen = null; if (karteAlt && karte) karteJetzt(); }, 0);
  };
  game.on('stufe', karteVeraltet);
  game.on('stege', karteVeraltet);
  game.on('landschaft:geaendert', karteVeraltet);
  game.on('stegbild', karteVeraltet);

  const klasse = (info) => info.size ?? 'M';
  // Erreichbares Wasser je Bootsgroesse und die Stellen am Rand, an denen Boote ins Revier kommen
  // und es verlassen. Sektoren: Westen, Nordwesten, Norden, Nordosten, Osten (offene See am Kartenrand),
  // sonst die entfernten Enden des Binnensees.
  function flaeche(info) {
    const k = karteJetzt();
    const g = klasse(info);
    if (flaechen.has(g)) return flaechen.get(g);
    const { r, t } = bootMass(info);
    const bj = bojenPos();
    const m = bj.length ? bj[Math.floor(bj.length / 2)] : { x: 0, z: 0 };
    const ok = erreichbar(k, m.x, m.z, r, t);
    const sek = new Map();
    const add = (name, c, nx, nz) => {
      if (!sek.has(name)) sek.set(name, []);
      const p = zellMitte(k, c);
      sek.get(name).push({ x: p.x, z: p.z, nx, nz });
    };
    // Rand der Karte: dort geht das offene Wasser weiter
    for (let i = 0; i < k.nx; i++) {
      const c = i;                                     // Nordkante (j = 0)
      if (ok[c]) add(i < k.nx * 0.33 ? 'nordwest' : i < k.nx * 0.66 ? 'nord' : 'nordost', c, 0, -1);
    }
    for (let j = 0; j < k.nz; j++) {
      if (ok[j * k.nx]) add('west', j * k.nx, -1, 0);
      if (ok[j * k.nx + k.nx - 1]) add('ost', j * k.nx + k.nx - 1, 1, 0);
    }
    let see = sek.size > 0;
    if (!see) {
      // Binnensee ohne Zufahrt fuer diese Groesse: die entferntesten Ecken des erreichbaren Wassers
      const pts = [];
      for (let c = 0; c < ok.length; c += 3) if (ok[c] && k.frei[c] >= r + 2) pts.push(zellMitte(k, c));
      pts.sort((a, b) => Math.hypot(b.x - m.x, b.z - m.z) - Math.hypot(a.x - m.x, a.z - m.z));
      for (const p of pts.slice(0, Math.max(8, Math.floor(pts.length * 0.2)))) {
        const name = p.x < m.x ? 'see-west' : 'see-ost';
        if (!sek.has(name)) sek.set(name, []);
        sek.get(name).push({ x: p.x, z: p.z, nx: 0, nz: 0 });
      }
    }
    // Sektoren von Westen ueber Norden nach Osten ordnen (Herkunft 0 = Westen, 1 = Osten)
    const winkel = (l) => {
      let sx = 0, sz = 0;
      for (const p of l) { sx += p.x; sz += p.z; }
      return Math.atan2(-(sz / l.length - m.z), sx / l.length - m.x);
    };
    const sektoren = [...sek.entries()].filter(([, l]) => l.length >= 2)
      .map(([n, l]) => [n, l.sort((a, b) => (a.x - b.x) || (a.z - b.z)), winkel(l)])
      // Winkel: Osten 0, Norden pi/2, Westen pi; Suedwesten zaehlt als ganz westlich
      .map((e) => [e[0], e[1], e[2] < -Math.PI / 2 ? e[2] + 2 * Math.PI : e[2]])
      .sort((a, b) => b[2] - a[2])
      .map(([n, l]) => [n, l]);
    const f = { r, t, ok, see, sektoren };
    flaechen.set(g, f);
    return f;
  }

  // Zufaelliger Punkt am Revierrand ausserhalb des Bildes. Auf See wird vom Kartenrand weiter nach
  // aussen geschoben (dort ist nur offenes Wasser), im Binnensee eine Stelle gesucht, die man nicht sieht.
  let letzterSektor = '';
  function randPunkt(info, { meide, herkunft } = {}) {
    const f = flaeche(info);
    const L = info.length ?? 8;
    if (!f.sektoren.length) return null;
    let name, liste, anteil = null;
    if (Number.isFinite(herkunft)) {
      // Herkunft aus den Spielregeln (0 = Westen bis 1 = Osten, je Spiel anders verteilt)
      const h = Math.min(0.9999, Math.max(0, herkunft)) * f.sektoren.length;
      [name, liste] = f.sektoren[Math.floor(h)];
      anteil = h - Math.floor(h);
    } else {
      // Sektoren reihum zufaellig, nicht zweimal hintereinander derselbe
      const wahl = f.sektoren.filter(([n]) => n !== letzterSektor && n !== meide);
      [name, liste] = (wahl.length ? wahl : f.sektoren)[Math.floor(Math.random() * (wahl.length || f.sektoren.length))];
    }
    letzterSektor = name;
    for (let versuch = 0; versuch < 12; versuch++) {
      const p0 = liste[anteil != null && versuch === 0 ? Math.floor(anteil * liste.length) : Math.floor(Math.random() * liste.length)];
      const q = { x: p0.x, z: p0.z, sektor: name };
      if (p0.nx || p0.nz) {
        // hoechstens 120 m hinaus: weit herausgezoomt sieht man den Rand, dafuer kommt das Boot in vertretbarer Zeit an
        for (let i = 0; i < 8 && game.boatAnim.imBild?.(q.x, q.z, L + 6); i++) { q.x += p0.nx * 15; q.z += p0.nz * 15; }
        return q;
      }
      if (!game.boatAnim.imBild?.(q.x, q.z, L + 6)) return q;
    }
    const p0 = liste[0];
    return { x: p0.x, z: p0.z, sektor: name };
  }

  // Startpunkt, an dem gerade kein anderes Boot ist (mehrere kommen oft kurz nacheinander)
  function freierStart(info, herkunft) {
    const L = info.length ?? 8;
    const k = karteJetzt();
    const f = flaeche(info);
    const frei = (p) => game.boatAnim.boats.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > (L + o.info.length) / 2 + 8);
    for (let n = 0; n < 6; n++) {
      const p = randPunkt(info, { herkunft: n === 0 ? herkunft : undefined });
      if (!p) break;
      // entlang des Rands ausweichen, nur auf befahrbares Wasser
      for (const d of [0, 1, -1, 2, -2, 3, -3]) {
        const q = { x: p.x + (Math.abs(p.z - k.z0) < 1e3 && p.z < k.z0 ? d * 20 : 0), z: p.z + (p.z >= k.z0 ? d * 20 : 0) };
        if (!befahrbar(k, q.x, q.z, f.r, f.t)) continue;
        if (frei(q)) return q;
      }
    }
    return randPunkt(info) ?? { x: 0, z: 0 };
  }

  // Weg fuer boat-anim: wird erst beim Losfahren berechnet (PathTask mit route)
  game.boatAnim.setFrei?.((x, z, r, t = 0) => befahrbar(karteJetzt(), x, z, r, t));
  game.boatAnim.setSicht?.((a, b, r, t = 0) => sichtlinie(karteJetzt(), a, b, r, t));
  game.boatAnim.setRouter?.((boot, ziel, opts) => {
    const k = karteJetzt();
    const { r, t } = bootMass(boot.info);
    const rechts = typeof opts === 'object' && opts.rechts != null ? opts.rechts : Math.min(3, r);
    const { rMin } = bootMass(boot.info);
    // Wer selbst an Boje oder Anker will, faehrt um die Boote herum, die dort schon liegen (und wer
    // dort wartet), statt durch das Ankerfeld hindurch. Nur fuer diese Fahrten: Ein- und Auslaufende
    // im Fahrwasser drueckte das an die Kanten und in den Gegenverkehr (Zeitraffer: doppelt so viele Staus).
    const boote = [];
    if (boot.state === 'docking' && boot.berth?.kind === 'buoy') for (const o of game.boatAnim.boats) {
      if (o === boot || o.model.visible === false) continue;
      const liegt = (o.moored && o.berth?.kind === 'buoy') || o.state === 'waiting';
      if (liegt) boote.push({ x: o.x, z: o.z, r: o.info.length / 2 + 1 });
    }
    return route(k, { x: boot.x, z: boot.z }, ziel, { r, rMin, t, rechts, rechtsWeit: BAHN_ABSTAND_M / 2, boote });
  });

  // Fuer andere Module (Besuchsschiffe der Services, Tests): Wege und freie Punkte in Weltmetern
  game.fahrwasser = {
    get karte() { return karteJetzt(); },
    weg: (von, nach, { breiteM = 6, tiefgangM = 2, rechtsM } = {}) => {
      const r = breiteM / 2 + 1.5;
      return route(karteJetzt(), von, nach, { r, rMin: breiteM / 2 + 0.4, t: tiefgangM + 0.3, rechts: rechtsM ?? Math.min(3, r) });
    },
    befahrbar: (x, z, radiusM = 2, tiefgangM = 0) => befahrbar(karteJetzt(), x, z, radiusM, tiefgangM),
    randPunkt: (info) => randPunkt(info),
    seeWeg: (von, o) => seeWeg(von, o),
    // Freies Wasser rund um (x, z) in Metern bei mindestens tiefgangM Tiefe: Stege, Molen und Ufer aus der
    // Karte, weiter draussen das Gelaende (grobes Raster). Fuer Wendeplaetze grosser Schiffe.
    freiRadius: (x, z, tiefgangM = 2) => freiRadius(x, z, tiefgangM),
    // Zum Pruefen: Stellen, an denen ein Rumpf L x B auf diesem Weg (Bug und Heck auf dem Weg) Land beruehrt
    rumpfAnLand: (weg, L, B, tiefgangM = 3) => { const g = grobRaster(); return rumpfAnLand(weg, L, B, g, grobAbstand(g, tiefgangM)); },
    vorbeiWeg: (info) => vorbeiWeg(info),
    // Hafeneinfahrt zwischen den Molenkoepfen (ab Stufe 3): { nr, x, z, a, b } oder null. nr ist die
    // Engstelle in game.boatAnim.engstellen (Einbahn mit Konvois), x/z ihre Mitte (Hafensignal, P91).
    get einfahrt() { karteJetzt(); return einfahrtLage ? { nr: einfahrtNr, ...einfahrtLage } : null; },
    // Faehrt dieses Boot von seiner jetzigen Lage zum Ziel durch die Hafeneinfahrt? null, wenn es keinen
    // Weg gibt (dann weiss es niemand). Rechnet einen ganzen Weg: nur einmal je Auftrag fragen.
    durchEinfahrt: (boot, ziel) => {
      const k = karteJetzt();
      if (einfahrtNr < 0 || !boot?.info || !ziel) return false;
      const { r, t, rMin } = bootMass(boot.info);
      const w = route(k, { x: boot.x, z: boot.z }, ziel, { r, rMin, t });
      if (!w?.ok || !w.punkte?.length) return null;
      return (w.engstellen ?? []).some((e) => e.nr === einfahrtNr);
    },
  };

  // Signatur der aktuellen Karte (Zwischenspeicher der Seewege) und ihre harten Hindernisse
  v.karteSig = () => karteSig;
  v.hindernisse = () => karteHindernisse;
  Object.assign(v, { tiefePlan, karteJetzt, flaeche, randPunkt, freierStart });
}
