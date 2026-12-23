// Besuchsschiffe der Services: Inselfaehre am Faehranleger (P71, nach Fahrplan), Ausflugsschiff am Fahrgastanleger (taeglich), Kreuzfahrtschiff an der
// Kreuzfahrtpier, Marineschiffe am Marineanleger und Windjammer vor der Grossschiffpier (regelmaessige
// Besuche aus js/services/rules.js), dazu die Barkasse mit zwei Hafenrundfahrten am Tag.
// Die Schiffe laufen morgens ein, liegen an ihrem Platz und laufen am letzten Besuchstag abends wieder aus.
// Alle melden sich bei game.boatAnim.hindernis an (falls vorhanden), damit Gastboote ausweichen.
// Wird von js/render/services.js gestartet, kein eigener Eintrag in MODULES.
//
// Falls der Schiffs-Thread spaeter eigene XXL-Modelle anbietet (game.boatTypes.xxl), werden
// diese genommen; bis dahin zeichnet dieses Modul schlichte Flat-Modelle.
import * as THREE from 'three';
import { FARBE, box, zyl, flagge, rumpf, barkasseBoot, inselfaehre, WERFT_LIFT, WERFT_REIHEN } from './services-models.js';
import { AUFTRITTE, RUNDFAHRTEN, liegePunkt, BESUCH_MODELL, faehrplan, werftModell } from '../data/besuchswege.js';
import { regelnBereit } from '../features/regeln-bereit.js';

const U = 0.62;
const W = (x, y) => new THREE.Vector3(x * U, 0, -y * U);

// ------------------------------------------------------------------ Modelle (Bug nach +x)
function fenster(g, len, y, z, c = FARBE.glass) {
  box(g, len, 0.5, 0.06, c, 0, y, z);
  box(g, len, 0.5, 0.06, c, 0, y, -z);
}

function ausflugsschiff() {
  // 18 m Fahrgastschiff: passt an K01 zwischen Fischerbox FK01 und Kai K02 (besuchswege.js, liegeVersatz)
  const g = new THREE.Group();
  rumpf(g, 18, 5.6, 2.4, FARBE.white, 0, 0, 0, 0, FARBE.white);
  box(g, 16.5, 0.5, 5.7, FARBE.blue, -0.4, 0.2, 0);                   // blauer Streifen
  box(g, 11, 2.4, 4.8, FARBE.white, -1.5, 1.7, 0);                    // Hauptdeck
  fenster(g, 8, 2.6, 2.42);
  box(g, 7.5, 2.2, 4.4, FARBE.white, -2.2, 4.1, 0);                   // Oberdeck
  box(g, 2.6, 1.6, 3.2, FARBE.white, 2.7, 4.1, 0);                    // Steuerhaus
  box(g, 0.1, 0.8, 3, FARBE.glass, 4.02, 4.5, 0);
  box(g, 8, 0.15, 5, FARBE.blue, -2.2, 6.3, 0);                       // Sonnendach
  zyl(g, 0.08, 4, FARBE.white, 2.7, 5.7, 0, 4);
  // Fahrgaeste an Deck: bunte Punkte
  const farben = [FARBE.red, FARBE.yellow, FARBE.navy, FARBE.green, FARBE.coral];
  for (let i = 0; i < 6; i++) zyl(g, 0.25, 0.9, farben[i % 5], -5.4 + i * 1.2, 4.1 + 2.2, (i % 2 ? 1 : -1) * 1.4, 6);
  return { group: g, laenge: 18 };
}

function kreuzfahrtschiff() {
  const g = new THREE.Group();
  const L = 72, B = 13;
  rumpf(g, L, B, 9, FARBE.navy, 0, -2, 0, 0, FARBE.white);
  box(g, L * 0.92, 2.2, B + 0.1, FARBE.white, -1.5, 2.4, 0);          // weisse Bordwand oben
  const stufen = [[L * 0.78, 3.2], [L * 0.68, 3], [L * 0.56, 3], [L * 0.36, 2.6]];
  let y = 4.6;
  stufen.forEach(([l, h], i) => {
    box(g, l, h, B - 1 - i * 1.4, FARBE.white, -4 - i * 1.5, y, 0);
    fenster(g, l - 1, y + h * 0.4, (B - 1 - i * 1.4) / 2 + 0.03, i === 0 ? FARBE.blue : FARBE.glass);
    y += h;
  });
  box(g, 1.2, 1.6, B - 2, FARBE.glass, L * 0.22, 7.2, 0);             // Bruecke
  // Rettungsboote
  for (let i = 0; i < 8; i++) for (const s of [-1, 1]) box(g, 3, 1, 1.2, FARBE.orange, -24 + i * 5, 5.2, s * (B / 2 - 0.2));
  // Schornstein und Pool
  box(g, 6, 5, 4.4, FARBE.coral, -18, y, 0);
  box(g, 6.2, 1, 4.6, FARBE.navy, -18, y + 5, 0);
  box(g, 7, 0.1, 4, '#7cc8dc', -6, y + 0.02, 0);
  zyl(g, 0.15, 6, FARBE.white, 12, y, 0, 4);
  return { group: g, laenge: L };
}

function korvette(l = 64, b = 9.5) {
  const g = new THREE.Group();
  const grau = FARBE.navyGrey;
  rumpf(g, l, b, 5, grau, 0, -1.2, 0, 0, '#9aa4ae');
  box(g, l * 0.3, 3.4, b * 0.7, grau, -l * 0.02, 2.4, 0);             // Aufbau
  box(g, l * 0.12, 2.4, b * 0.55, grau, -l * 0.18, 5.8, 0);
  box(g, 0.1, 0.7, b * 0.6, FARBE.glass, l * 0.13 + 0.05, 4.8, 0);
  zyl(g, 0.4, 7, grau, l * 0.02, 5.8, 0, 6, 0.6);                     // Mast
  const radar = box(g, 3, 0.25, 0.5, FARBE.white, l * 0.02, 12.9, 0);
  zyl(g, 1.2, 1, grau, l * 0.27, 2.4, 0, 10);                         // Geschuetzturm
  const rohr = box(g, 3, 0.25, 0.25, grau, l * 0.27 + 1.8, 2.9, 0);
  rohr.rotation.z = 0.15;
  box(g, l * 0.15, 0.1, b * 0.7, '#6e7a86', -l * 0.38, 1.81, 0);      // Hubschrauberdeck
  const fl = flagge(g, -l * 0.48, 0, 3, FARBE.navy, 1.8);
  return { group: g, laenge: l, radar, fl };
}

const MODELL = { ausflugsschiff, kreuzfahrtschiff, korvette, minenjagdboot: () => korvette(42, 9), inselfaehre };

// ------------------------------------------------------------------ Fahrten
// Wege, Liegeplaetze und Masse stehen in js/data/besuchswege.js (geprueft von tests/besuchswege.test.mjs).

const DAUER = 0.12;
// Werft (P72): so viele Meter hebt der Schiffslift ein Schiff aus dem Wasser (Plattform von -3,4 m auf Kaihöhe 1,2 m)
const WERFT_HUB = 4.6;     // Anteil des Tages fuer eine Fahrt vom Liegeplatz nach See (ohne eigene 'fahrt')

// Weit draussen (ausserhalb des Spielbereichs, wo man das Schiff hoechstens ganz herausgezoomt am Rand
// sieht) faehrt ein Besuchsschiff viermal so schnell: Der Weg nach See reicht bis hinter den Aussenring
// (boat-view.js grosserSeeweg), das Stueck im Bild soll aber so lange dauern wie vorher.
let spielR = null;
const WEIT = 60;
function faktoren(pts) {
  if (pts._f) return pts._f;
  const f = [];
  for (let i = 1; i < pts.length; i++) {
    const x = (pts[i].x + pts[i - 1].x) / 2, z = (pts[i].z + pts[i - 1].z) / 2;
    const weit = spielR && (x < spielR.minX - WEIT || x > spielR.maxX + WEIT || z < spielR.minZ - WEIT || z > spielR.maxZ + WEIT);
    f.push(weit ? 0.25 : 1);
  }
  pts._f = f;
  return f;
}

// Punkt und Fahrtrichtung bei Anteil t (0 = Liegeplatz, 1 = See); m = Meter entlang des Wegs
function aufWeg(pts, t) {
  const f = faktoren(pts);
  let ges = 0;
  // Wenden auf der Stelle dauert so lange wie eine Fahrt ueber 60 m
  // Verholen (Schlepper ziehen das Schiff quer vom Platz) geht halb so schnell wie Fahren
  const dreh = (j) => pts._wende === j || !!pts._wenden?.includes(j);
  const dz = (i) => (dreh(i - 1) ? 60 : pts[i].distanceTo(pts[i - 1]) * f[i - 1] * (pts._verholen && i <= (pts._wenden?.[0] ?? 1) ? 2 : 1));
  for (let i = 1; i < pts.length; i++) ges += dz(i);
  const ziel = t * ges;
  let s = 0, m = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = pts[i].distanceTo(pts[i - 1]), z = dz(i);
    if (s + z >= ziel || i === pts.length - 1) {
      const k = z > 0 ? Math.max(0, Math.min(1, (ziel - s) / z)) : 0;
      const p = pts[i - 1].clone().lerp(pts[i], k);
      const r = pts[i].clone().sub(pts[i - 1]);
      return { p, kurs: Math.atan2(-r.z, r.x), segment: i - 1, m: m + k * d, wende: dreh(i - 1) ? k : null };
    }
    s += z; m += d;
  }
  return { p: pts[0].clone(), kurs: 0, segment: 0, m: 0, wende: null };
}

// Punkt m Meter entlang des Wegs (an den Enden festgehalten)
function punktBei(pts, m) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = pts[i].distanceTo(pts[i - 1]);
    if (s + d >= m) return pts[i - 1].clone().lerp(pts[i], d > 0 ? Math.max(0, (m - s) / d) : 0);
    s += d;
  }
  return pts[pts.length - 1].clone();
}

// Kurs eines Schiffs der Laenge l bei m Metern: Bug und Heck liegen auf dem Weg (die Sehne), so
// schwenkt der Rumpf in einer Kurve nicht ueber den Weg hinaus wie bei einem nachlaufenden Kurs
function sehne(pts, m, l) {
  const a = punktBei(pts, m - l / 2), b = punktBei(pts, m + l / 2);
  return Math.atan2(-(b.z - a.z), b.x - a.x);
}

// Sehne nur auf dem Teil des Wegs zwischen lo und hi Metern (zwischen zwei Drehpunkten)
function sehneZw(pts, m, l, lo, hi = Infinity) {
  const a = punktBei(pts, Math.max(lo, Math.min(hi - 0.5, m - l / 2))), b = punktBei(pts, Math.min(hi, Math.max(lo + 0.5, m + l / 2)));
  return Math.atan2(-(b.z - a.z), b.x - a.x);
}

const glatt = (x) => x * x * (3 - 2 * x);
function winkelZu(a, b, k) {
  let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  return a + d * k;
}

export function initBesuche(game, services) {
  const gruppe = new THREE.Group();
  gruppe.name = 'services-besuche';
  game.scene.add(gruppe);
  const aktiv = new Map();      // id -> [{ obj, weg, kurs, liege, ... }]
  let heute = { tag: -1, besuch: new Set() };

  // Welche Besuche finden heute statt? (nach dem Plan in rules.js, Sturm verschiebt)
  // Mehrtaegige Besuche (Windjammer, Flottenbesuch) merken sich ihren letzten Tag im Spielstand:
  // z.laufend[id] = { von, bis }. rules.js rechnet den Besuch am Abend des ersten Tages ab.
  function besucheHeute() {
    const tag = game.state?.tag ?? 1;
    const z = services.zustand();
    const s = new Set();
    const nr = new Map();
    for (const id of Object.keys(AUFTRITTE)) {
      const a = AUFTRITTE[id];
      if (!(services.stufeVon(id) >= (a.abStufe ?? 1))) continue;
      const l = z.laufend?.[id];
      if (a.jedenTag) { if (!(id === 'fahrgastanleger' && !k01FuerAusflug())) s.add(id); }
      else if (l && tag > l.von && tag <= l.bis) { s.add(id); nr.set(id, { tagNr: tag - l.von, tage: l.bis - l.von + 1 }); }
      else if (z.besuche[id] != null && z.besuche[id] <= tag) { s.add(id); nr.set(id, { tagNr: 0, tage: dauerVon(id) }); }
    }
    // Werft (P72): Am ersten Saisontag läuft das Schiff, das über den Winter im Lift lag, frisch gestrichen aus
    // (wie der letzte Tag einer Überholung), sofern heute keine neue Überholung beginnt
    const sz = game.sim?.season?.();
    if (sz && !sz.winter && sz.day === 1 && sz.year > 1 && services.stufeVon('werft') >= 1 && !s.has('werft')) {
      s.add('werft'); nr.set('werft', { tagNr: 1, tage: 2, fruehjahr: true });
    }
    return { tag, besuch: s, nr };
  }
  const dauerVon = (id) => services.besuchVon?.(id)?.dauer ?? 1;

  // Kai K01 gehört dem Ausflugsschiff, sobald der Fahrgastanleger steht (Passregel 'fit' der Spielregeln:
  // 'reserved'). Bisher hängte render/services.js die Regel ein, solange game.sim noch fehlte; bridge.js
  // lädt aber asynchron, also kam sie nie an: Die Königsyacht bekam K01 als Ehrenplatz angeboten, lag in
  // den Regeln dort und kreiste im Bild den ganzen Tag vor dem Ausflugsschiff (Welle 1 gross A2, W2-11).
  // Jetzt erst, wenn die Spielregeln bereit sind (features/regeln-bereit.js), und nur einmal je Kontext.
  const anlegerSteht = () => { try { return (services.stufeVon?.('fahrgastanleger') ?? 0) > 0; } catch { return false; } };
  let k01Haken = null;
  regelnBereit(game).then((sim) => {
    if (k01Haken || !sim?.addHook) return;
    k01Haken = sim.addHook('fit', ({ berth }) => (berth?.id === 'K01' && anlegerSteht() ? 'reserved' : null));
  }).catch(() => { /* ohne Spielregeln (Testseiten) keine Sperre */ });
  // Darf das Ausflugsschiff heute an K01? Nicht, solange dort ein Gast liegt, ablegt oder K01 per Funk
  // für ein Boot frei gehalten ist (zum Beispiel vor dem Bau des Anlegers angemeldet).
  function k01FuerAusflug() {
    const st = game.sim?.state;
    if (!st) return true;
    if (st.berths?.K01 != null || st.leaving?.K01) return false;
    for (const b of Object.values(st.boats ?? {})) if (b?.funk?.platz === 'K01') return false;
    return true;
  }

  game.on('services:besuch', (b) => {
    if (!(b.dauer > 1)) return;
    const z = services.zustand();
    z.laufend ??= {};
    z.laufend[b.id] = { von: b.tag, bis: b.tag + b.dauer - 1 };
  });

  // XXL-Modelle des Schiffs-Threads (render/boats/xxl.js: game.boatTypes.xxl), sonst eigene Modelle
  const XXL_ID = BESUCH_MODELL;
  function xxlModell(name) {
    try {
      const alt = game.boats?.xxl?.modell?.(name);
      if (alt) return alt;
      const xxl = game.boatTypes?.xxl;
      const m = XXL_ID[name] && xxl?.MODELS?.find?.((q) => q.id === XXL_ID[name]);
      return m ? xxl.buildBoat(m, { palette: 0 }) : null;
    } catch (err) {
      console.warn('XXL-Modell nicht baubar, nehme eigenes', name, err);
      return null;
    }
  }

  // XL-Modelle (Traditionssegler) aus render/boats/xl.js, mit Segeln
  function xlModell(id) {
    try {
      const xl = game.boatTypes?.xl;
      const m = xl?.MODELS?.find?.((q) => q.id === id);
      return m ? xl.buildBoat(m, { palette: 0, sails: false }) : null;
    } catch (err) {
      console.warn('XL-Modell nicht baubar', id, err);
      return null;
    }
  }

  // Bei der Bootsanimation als Hindernis anmelden (Schnittstelle des Thread Schiffsanimationen)
  function alsHindernis(group, laenge, breite) {
    try { return game.boatAnim?.hindernis?.(group, { laenge, breite }) ?? null; } catch { return null; }
  }

  // Wege eines Besuchsschiffs. Der Teil im Hafen kommt aus data/besuchswege.js, der Teil draussen
  // aus der Fahrwasserkarte (game.fahrwasser.seeWeg): vom letzten Punkt im Hafen bis hinter den
  // Kartenrand, Ausgang nahe dem alten Seepunkt. So passt der Weg zu jeder Gelaendeform.
  // nachSee: so viele Wegstuecke gehoeren zum festen Teil (dort faehrt 'rueckwaerts' achteraus).
  function wege(d, laenge, breite) {
    try { spielR = game.gelaende?.spielRect?.() ?? null; } catch { spielR = null; }
    const platz = liegePunkt(d);
    const fest = [platz, ...d.weg.slice(1)].map(([x, y]) => W(x, y));
    let weg = fest, nachSee = fest.length - 1;
    const fw = game.fahrwasser;
    if (fw?.seeWeg && fest.length >= 2) {
      const see = fest[fest.length - 1];
      const kern = fest.slice(0, -1);
      const tief = Math.min(3, 1 + breite * 0.2);
      const r = breite / 2 + 1;
      // Vom letzten Hafenpunkt Richtung See, bis das Schiff frei liegt (eigenes Rechteck, Pier)
      const schritt = see.clone().sub(kern[kern.length - 1]);
      const n = Math.max(1, Math.ceil(schritt.length() / 5));
      // Nur innerhalb der Fahrwasserkarte: ausserhalb gilt alles als frei, auch Land (Haertetest 15.11.:
      // das Kreuzfahrtschiff sprang im Bodden quer ueber das Ufer bis hinter den Kartenrand)
      const k = fw.karte;
      const drin = (p) => !k || (p.x > k.x0 && p.x < k.x1 && p.z > k.z0 && p.z < k.z1);
      // ... und nur so weit, dass der Bug (halbe Laenge voraus) noch im tiefen Wasser liegt
      const u = schritt.clone().normalize();
      const bugTief = (p) => ((game.landscape?.tiefeNiedrig ?? game.landscape?.tiefeBei)?.(p.x + u.x * laenge / 2, p.z + u.z * laenge / 2) ?? 99) >= tief;
      // Wer achteraus ablegt, faehrt erst ein Stueck gerade aus seinem Platz, bevor der Weg nach See
      // abbiegen darf: sonst glitt das Kreuzfahrtschiff seitlich ueber die Pier (Kueste 9). Wie weit,
      // entscheidet der Rumpf: die erste Strecke (halbe Laenge plus Breite, ein Drittel, ein Sechstel),
      // bei der er auf dem ganzen Weg kein Land beruehrt (Kueste 12: eine Insel kurz vor der Pier).
      const start = kern[kern.length - 1];
      // Achteraus Ablegende (Kreuzfahrtschiff, Korvette, Minenjagdboot) verholen zuerst mit Schleppern an
      // eine Stelle, an der sie frei drehen koennen (Haertetest 15.11.: sonst schwenkte der Rumpf beim
      // Abbiegen ueber die eigene Pier und den Ankerplatz der Traditionssegler)
      if (d.raus === 'rueckwaerts' && kern.length === 1) {
        const v = verholWeg(start, THREE.MathUtils.degToRad(d.liegeKurs ?? 0), laenge, breite, tief, see);
        if (v) return { weg: v, ankunft: [...v].reverse(), nachSee: 1, wegAlt: false };
      }
      // Die Fähre (P71, doppelend) fährt gerade weiter nach See, so weit das Wasser für den Bug tief genug ist,
      // und biegt erst dann ab: Bog sie gleich hinter der Pierspitze ab, schwang ihr Rumpf über Pier P, die
      // Liegewanne des Kreuzfahrtschiffs und an Küste 4 die Seebrücke (Kartenprüfung 29.11.)
      const strecken = d.doppelend ? [1, 0.75, 0.5, 0.25, 0].map((f) => schritt.length() * f)
        : d.raus === 'rueckwaerts' && kern.length === 1 ? [laenge / 2 + breite, laenge / 3, laenge / 6] : [0];
      let best = null;
      // Die Fähre sucht den Weg draussen notfalls mit mehr Abstand (Küste 4: dicht an der Kreuzfahrt-Wanne)
      const varianten = d.doppelend ? [0, 8, 16].flatMap((plus) => strecken.map((minWeg) => [minWeg, plus])) : strecken.map((minWeg) => [minWeg, 0]);
      for (const [minWeg, plus] of varianten) {
        let von = start.clone();
        let frei = fw.befahrbar(von.x, von.z, r, tief);
        for (let i = 1; i <= n && (!frei || von.distanceTo(start) < minWeg); i++) {
          const v = start.clone().addScaledVector(schritt, i / n);
          if (!drin(v) || !bugTief(v)) break;
          von = v;
          frei = fw.befahrbar(von.x, von.z, r, tief);
        }
        // Nichts frei auf der Linie (das eigene Schiff liegt als Hindernis darauf): Weg ab dem letzten
        // Punkt der Linie suchen, die Fahrwasserkarte nimmt dann die naechste freie Stelle
        const draussen = fw.seeWeg({ x: von.x, z: von.z }, {
          breiteM: breite + plus, laengeM: laenge, tiefgangM: tief, groesse: laenge > 60 ? 'XXL' : laenge > 24 ? 'XL' : 'L',
          nahBei: { x: see.x, z: see.z } });
        if (!draussen?.length) continue;
        const vor = von.distanceTo(start) > 0.5 ? [...kern, von] : kern;
        const w = [...vor, ...draussen.map((p) => new THREE.Vector3(p.x, 0, p.z))];
        if (d.doppelend) {
          // Fähre: jede Fahrt so durchrechnen, wie pose() sie fährt (quer bis querBis, dann eindrehen), und
          // die nehmen, bei der der Rumpf nichts berührt
          for (const [quer, ueber] of QUER) {
            const an = faehreKontakt(w, quer, ueber, laenge, breite, fest[0], d.liegeKurs, best?.an ?? Infinity);
            if (!best || an < best.an) best = { w, nachSee: vor.length - 1, an, quer, ueber };
            if (!an) break;
          }
          if (!best.an) break;
          continue;
        }
        const an = strecken.length > 1 && fw.rumpfAnLand ? fw.rumpfAnLand(w, laenge, breite, tief).length : 0;
        if (!best || an < best.an) best = { w, nachSee: vor.length - 1, an };
        if (!an) break;
      }
      // Streift die Fähre noch etwas (Küste 4: hinter der Pierspitze wird es flach, sie muss dicht an der
      // Kreuzfahrt-Wanne abbiegen), fährt sie quer an eine Stelle, an der sie frei drehen kann
      if (d.doppelend && best?.an) {
        const dp = faehreDrehpunkt(kern, laenge, breite, tief, fest[0], d.liegeKurs, see);
        if (dp && dp.an < best.an) best = dp;
      }
      if (best) {
        weg = best.w;
        nachSee = best.nachSee;
        if (best.quer != null) return { weg, ankunft: [...weg].reverse(), nachSee, wegAlt: false, querBis: best.quer, querUeber: best.ueber };
        if (d.raus === 'rueckwaerts') wendeEinbauen(weg, nachSee, laenge, tief);
      }
    }
    const ankunft = d.ankunft
      ? [...d.ankunft.slice(0, -1).map(([x, y]) => W(x, y)), weg[0]]
      : [...weg].reverse();
    return { weg, ankunft, nachSee, wegAlt: false };
  }
  // Doppelendfähre (P71): wie weit sie vom Anleger quer (mit Liegekurs) fährt und auf wie vielen Metern
  // sie danach auf den Weg eindreht; wege() probiert der Reihe nach und nimmt die erste Fahrt ohne Berührung
  // (frühestens 160 m: so lang ist der feste Weg im Hafen, data/besuchswege.js, tests/besuchswege.test.mjs)
  const QUER = [[160, 40], [160, 80], [190, 40], [190, 80], [220, 60]];
  // Kurs der Fähre m Meter vom Anleger auf dem Weg pts (wie pose())
  function faehreKurs(pts, m, l, quer, ueber, kursL) {
    let soll = sehne(pts, m, l), lk = kursL;
    if (Math.abs(winkelZu(0, soll - lk, 1)) > Math.PI / 2) soll += Math.PI;
    return winkelZu(lk, soll, glatt(Math.max(0, Math.min(1, (m - quer) / ueber))));
  }
  // Drehpunkt der Fähre: die nächsten Stellen bis 80 m hinter dem letzten Hafenpunkt, an denen ein ganzer
  // Drehkreis frei ist (Land, Stege, Plätze, fremde Liegewannen mit 2 m Rand); dorthin quer, dort eindrehen
  function faehreDrehpunkt(kern, L, B, tief, platz, liegeKursGrad, see) {
    const fw = game.fahrwasser, k = fw?.karte, tiefe = game.landscape?.tiefeBei ? tiefeGerundet(k) : null;
    if (!k || !tiefe || !fw.seeWeg) return null;
    const gaeste = (game.boatView?.hindernisse?.()?.rechtecke ?? []).filter((r) => r.art === 'gast');
    const start = kern[kern.length - 1];
    const kursL = THREE.MathUtils.degToRad(liegeKursGrad ?? 0), fx = Math.cos(kursL), fz = -Math.sin(kursL);
    const R = L / 2 + 2;
    const frei = (x, z) => {
      if (tiefe(x, z) < 0.5 || gaeste.some((r) => drinR(r, x, z, 2))) return false;
      const i = Math.floor((x - k.x0) / k.zelle), j = Math.floor((z - k.z0) / k.zelle);
      return !(i >= 0 && j >= 0 && i < k.nx && j < k.nz && k.sperre[j * k.nx + i]);
    };
    const kreisFrei = (cx, cz) => {
      for (let x = cx - R; x <= cx + R; x += 3) for (let z = cz - R; z <= cz + R; z += 3) {
        if ((x - cx) ** 2 + (z - cz) ** 2 <= R * R && !frei(x, z)) return false;
      }
      return true;
    };
    const kand = [];
    for (let a = -80; a <= 80; a += 5) for (let b = -80; b <= 80; b += 5) {
      const dd = Math.hypot(a, b);
      if (dd <= 80 && tiefe(start.x + a, start.z + b) >= tief) kand.push({ x: start.x + a, z: start.z + b, dd });
    }
    kand.sort((p, q) => p.dd - q.dd);
    const lang = kern.reduce((a, p, i) => a + (i ? p.distanceTo(kern[i - 1]) : 0), 0);
    let best = null, n = 0;
    for (const c of kand) {
      if (n >= 40) break;
      if (!kreisFrei(c.x, c.z)) continue;
      n++;
      const draussen = fw.seeWeg({ x: c.x, z: c.z }, { breiteM: B, laengeM: L, tiefgangM: tief, groesse: 'XL', nahBei: { x: see.x, z: see.z } });
      if (!draussen?.length) continue;
      const P = new THREE.Vector3(c.x, 0, c.z);
      // gerade hin oder erst längs (mit Liegekurs) und dann quer: schräg hinüber streifte das Heck an Küste 4
      // (Nordsee) den Ankerplatz der Traditionssegler neben dem Anleger
      const dx = c.x - start.x, dz = c.z - start.z, a = dx * fx + dz * fz;
      const E = new THREE.Vector3(start.x + fx * a, 0, start.z + fz * a);
      for (const vor of Math.abs(a) > 3 && E.distanceTo(P) > 3 ? [[P], [E, P]] : [[P]]) {
        const w = [...kern, ...vor, ...draussen.map((p) => new THREE.Vector3(p.x, 0, p.z))];
        const quer = lang + (vor.length > 1 ? Math.abs(a) + E.distanceTo(P) : c.dd);
        for (const ueber of [40, 60, 15]) {
          const an = faehreKontakt(w, quer, ueber, L, B, platz, liegeKursGrad, best?.an ?? Infinity);
          if (!best || an < best.an) best = { w, nachSee: kern.length + vor.length - 1, an, quer, ueber };
          if (!an) return best;
        }
      }
    }
    return best;
  }
  // Tiefe bei Niedrigwasser (Nordsee; Ostsee wie tiefeBei) auf 1 m gerundet, zwischengespeichert je Fahrwasserkarte: die Suche fragt dieselben Stellen viele
  // Male (Küste 4: die Wegsuche der Fähre dauerte sonst mehrere Sekunden)
  let tiefeSpeicher = { k: null, m: new Map() };
  function tiefeGerundet(k) {
    if (tiefeSpeicher.k !== k) tiefeSpeicher = { k, m: new Map() };
    const m = tiefeSpeicher.m, roh = game.landscape.tiefeNiedrig ?? game.landscape.tiefeBei;
    return (x, z) => {
      const xi = Math.round(x), zi = Math.round(z), key = (xi + 4096) * 8192 + (zi + 4096);
      let v = m.get(key);
      if (v === undefined) { v = roh(xi, zi); m.set(key, v); }
      return v;
    };
  }
  // Berührungen der ganzen Fahrt: Land 1000, fremde Liegewanne 20, Steg, Pier oder Platz 1 je Rumpfpunkt
  // grenze: schon so viele Berührungen hat die beste Fahrt bisher, weiterrechnen lohnt nicht
  function faehreKontakt(pts, quer, ueber, L, B, platz, liegeKursGrad, grenze = Infinity) {
    const k = game.fahrwasser?.karte;
    const tiefe = game.landscape?.tiefeBei ? tiefeGerundet(k) : null;
    if (!k || !tiefe) return 0;
    const kursL = THREE.MathUtils.degToRad(liegeKursGrad ?? 0);
    const gaeste = (game.boatView?.hindernisse?.()?.rechtecke ?? []).filter((r) => r.art === 'gast');
    const fx = Math.cos(kursL), fz = -Math.sin(kursL);
    const eigen = (x, z) => {
      const dx = x - platz.x, dz = z - platz.z;
      return Math.abs(dx * fx + dz * fz) < L / 2 + 4 && Math.abs(-dx * fz + dz * fx) < B / 2 + 4;
    };
    const ges = pts.reduce((a, p, i) => a + (i ? p.distanceTo(pts[i - 1]) : 0), 0);
    // Der Weg muss ausserhalb des Spielbereichs enden (dort verschwindet die Fähre)
    const e = pts[pts.length - 1];
    let n = spielR && e.x > spielR.minX && e.x < spielR.maxX && e.z > spielR.minZ && e.z < spielR.maxZ ? 5000 : 0;
    // Weit weg von Land, Stegen und Liegewannen gibt es nichts zu prüfen (Küste 4: die ganze Suche dauerte
    // über 12 s, weil jede Fahrt bis weit hinaus Punkt für Punkt gegen das Gelände lief)
    const weit = Math.hypot(L / 2, B / 2) + 10;
    for (let m = 0; m <= ges && n < grenze; m += 3) {
      const c = mittig(pts, { p: punktBei(pts, m), m }, L);
      if (game.fahrwasser?.freiRadius && game.fahrwasser.freiRadius(c.x, c.z, 0.5) > weit) continue;
      const h = faehreKurs(pts, m, L, quer, ueber, kursL);
      const ux = Math.cos(h), uz = -Math.sin(h);
      for (let u = -L / 2; u <= L / 2 + 0.01; u += 4) for (let v = -B / 2; v <= B / 2 + 0.01; v += 3) {
        const x = c.x + ux * u - uz * v, z = c.z + uz * u + ux * v;
        if (tiefe(x, z) < 0.5) { n += 1000; continue; }
        // fremde Liegewannen mit 2 m Rand (wie tools/grossschiffe/pruefen.cjs)
        if (gaeste.some((r) => drinR(r, x, z, 2))) { n += 20; continue; }
        const i = Math.floor((x - k.x0) / k.zelle), j = Math.floor((z - k.z0) / k.zelle);
        if (i >= 0 && j >= 0 && i < k.nx && j < k.nz && k.sperre[j * k.nx + i] && !eigen(x, z)) n += 1;
      }
    }
    return n;
  }
  // Verholen (P84, Haertetest 15.11.): Schlepper ziehen das Schiff mit unveraendertem Kurs (quer und
  // laengs) vom Platz an eine freie Stelle p. Dort dreht es auf der Stelle und faehrt
  //  a) Bug voraus nach See, wenn bei p ein ganzer Drehkreis frei ist (halbe Laenge: Ufer, Stege, Plaetze,
  //     die Liegewannen der anderen Grossschiffe), sonst
  //  b) achteraus weiter (Bug zum Hafen) bis zum ersten freien Drehkreis draussen, dreht dort und faehrt
  //     Bug voraus. Fuer b) wird jede Fahrt durchgerechnet (genau wie verholPose sie faehrt) und die
  //     genommen, bei der der Rumpf nichts beruehrt (sonst die mit den wenigsten Beruehrungen).
  // Vorher schwenkte der Rumpf beim Abbiegen ueber die eigene Pier und den Ankerplatz der Traditionssegler.
  // Ergebnis: Weg [Platz, (Eck,) p, p, ...] mit _verholen, _wenden (Nummern der Drehstuecke) oder null.
  function drinR(r, x, z, rand) {
    const hx = Math.cos(r.h), hz = -Math.sin(r.h), dx = x - r.x, dz = z - r.z;
    return Math.abs(dx * hx + dz * hz) <= r.l / 2 + rand && Math.abs(-dx * hz + dz * hx) <= r.b / 2 + rand;
  }
  // je Karte zwischengespeichert (die Suche dauert im engen Bodden einige hundert Millisekunden)
  const verholCache = new Map();
  function verholWeg(start, kursL, L, B, tief, see) {
    const fw = game.fahrwasser, k = fw?.karte, roh = game.landscape?.tiefeNiedrig ?? game.landscape?.tiefeBei;
    if (!fw?.freiRadius || !fw.seeWeg || !k?.sperre || !roh) return null;
    const schluessel = [start.x, start.z, kursL, L, B, tief, see.x, see.z].map((v) => v.toFixed(2)).join('|');
    const alt = verholCache.get(schluessel);
    if (alt && alt.k === k) return alt.weg ? kopie(alt.weg) : null;
    const weg = verholWegNeu(start, kursL, L, B, tief, see, fw, k, roh);
    verholCache.set(schluessel, { k, weg });
    return weg ? kopie(weg) : null;
  }
  function kopie(w) {
    const n = w.map((p) => p.clone());
    n._verholen = w._verholen; n._wenden = w._wenden;
    return n;
  }
  function verholWegNeu(start, kursL, L, B, tief, see, fw, k, roh) {
    // Tiefe auf 1 m gerundet zwischenspeichern (der Rumpf fragt dieselben Stellen viele Male)
    const tc = new Map();
    const tiefeBei = (x, z) => {
      const xi = Math.round(x), zi = Math.round(z), key = (xi + 4096) * 8192 + (zi + 4096);
      let v = tc.get(key);
      if (v === undefined) { v = roh(xi, zi); tc.set(key, v); }
      return v;
    };
    const fx = Math.cos(kursL), fz = -Math.sin(kursL);
    // Eigener Platz: der Rumpf am Platz (laengs 6 m Rand) und die eigene Liegewanne (data/verkehr.js
    // GROSSE_GAESTE; Korvette und Minenjagdboot teilen sich eine, der Platz des anderen bleibt gesperrt)
    const gaeste = (game.boatView?.hindernisse?.()?.rechtecke ?? []).filter((r) => r.art === 'gast');
    const wanne = gaeste.filter((r) => drinR(r, start.x, start.z, 0));
    // fremde Liegewannen und Seebruecke: dort liegt vielleicht gerade ein anderes Grossschiff vor Anker
    const fremd = gaeste.filter((r) => !wanne.includes(r));
    const eigen = (x, z) => {
      const dx = x - start.x, dz = z - start.z;
      if (Math.abs(dx * fx + dz * fz) < L / 2 + 6 && Math.abs(-dx * fz + dz * fx) < B / 2 + 1.5) return true;
      return wanne.some((r) => drinR(r, x, z, 1));
    };
    const zelle = (x, z) => {
      const i = Math.floor((x - k.x0) / k.zelle), j = Math.floor((z - k.z0) / k.zelle);
      return i >= 0 && j >= 0 && i < k.nx && j < k.nz ? j * k.nx + i : -1;
    };
    const du = Math.min(4, L / 6), dv = Math.max(2, B / 4);
    // Wartebojen und Ankerplaetze (dort liegen wartende Boote)
    const wp = game.landscape?.warteplaetze ?? {};
    const bojen = [...(wp.bojen ?? []), ...(wp.ankerplaetze ?? [])].map((q) => ({ x: q.x, z: q.z, r: (q.schwoikreisM ?? 4) + 2 }));
    // Erster Durchgang: der Drehkreis bleibt ganz frei von Bojen und Ankerplaetzen, und auf der Fahrt wiegt
    // jede gestreifte Boje 0,3 (hoechstens drei gelten noch als gut genug). Dort liegen Boote; ab Stufe 9
    // drehte das Kreuzfahrtschiff sonst mitten in der Reede fuer grosse Gaeste und rammte die ankernden
    // Boote (Welle 1, Kuesten 6-10 B1, auf allen Kuesten an derselben Stelle). Erst wenn es so gar keinen
    // Weg gibt, wiegen sie wieder leicht (zweiter Durchgang, wie vorher).
    let mitBojen = true;
    // Beruehrungen eines Rumpfs mit Mitte (cx, cz) und Kurs h: Land, Steg/Platz (ausser dem eigenen), Bojen
    const rumpf = (cx, cz, h, bisEins = false) => {
      const ux = Math.cos(h), uz = -Math.sin(h);
      let n = 0;
      for (const q of bojen) {
        const dx = q.x - cx, dz = q.z - cz;
        // Bojen wiegen leicht und sperren die Verholstrecke nicht (29.11.: an Kueste 9 liegen die Wartebojen
        // genau dort, wo das Kreuzfahrtschiff hinter der Pierspitze drehen kann); jeder Stegkontakt wiegt mehr
        if (Math.abs(dx * ux + dz * uz) < L / 2 + q.r && Math.abs(-dx * uz + dz * ux) < B / 2 + q.r) n += mitBojen ? 0.3 : 0.02;
      }
      for (let u = -L / 2; u <= L / 2 + 0.01; u += du) for (let v = -B / 2; v <= B / 2 + 0.01; v += dv) {
        const x = cx + ux * u - uz * v, z = cz + uz * u + ux * v;
        const c = zelle(x, z);
        // Land wiegt viel schwerer als ein Steg: ein Weg mit Landberuehrung wird nie genommen
        if (tiefeBei(x, z) < 0.5) { n += 1000; if (bisEins) return n; } else if (c >= 0 && k.sperre[c] === 1 && !eigen(x, z)) {
          n += fremd.some((r) => drinR(r, x, z, 0.5)) ? 20 : 5;
          if (bisEins) return n;
        }
      }
      return n;
    };
    const R = L / 2 + 3;
    // Drehkreis: freiRadius kennt Stege und Plaetze nur innerhalb der Fahrwasserkarte (ein Drehpunkt knapp
    // ausserhalb wuerde ueber eine Pier am Kartenrand drehen), daher den Kreis selbst pruefen
    const kreisFrei = (cx, cz) => {
      if (fw.freiRadius(cx, cz, tief) < R) return false;
      if (mitBojen && bojen.some((q) => Math.hypot(q.x - cx, q.z - cz) < R + q.r)) return false;
      for (let x = cx - R; x <= cx + R; x += 3) for (let z = cz - R; z <= cz + R; z += 3) {
        if ((x - cx) ** 2 + (z - cz) ** 2 > R * R) continue;
        const c = zelle(x, z);
        // Land und Molen, dazu Stege, Plaetze und fremde Liegewannen (dort ankert vielleicht gerade ein
        // Traditionssegler): der Rumpf schwenkt beim Drehen ueber die ganze Kreisflaeche
        if (c >= 0 && (k.hart[c] || (k.sperre[c] && !eigen(x, z)))) return false;
      }
      return true;
    };
    const streckeFrei = (a, c) => {
      const n = Math.ceil(Math.hypot(c.x - a.x, c.z - a.z) / 4);
      for (let i = 1; i <= n; i++) if (rumpf(a.x + (c.x - a.x) * i / n, a.z + (c.z - a.z) * i / n, kursL, true) >= 1) return false;
      return true;
    };
    // Verholstrecke vom Platz nach c mit Liegekurs: gerade, sonst ueber Eck (erst laengs achteraus, dann
    // quer, oder erst quer, dann laengs). Ergebnis: Punkte nach dem Platz bis c, oder null.
    // Ueber Eck (29.11.): an Kueste 9 liegt die Nehrung so dicht vor der Pierspitze, dass das
    // Kreuzfahrtschiff nur weiter oestlich drehen kann; gerade dorthin ginge es ueber den Steg neben sich.
    const verholStrecke = (c) => {
      if (streckeFrei(start, c)) return [c];
      const dx = c.x - start.x, dz = c.z - start.z;
      const a = dx * fx + dz * fz, q = -dx * fz + dz * fx;
      for (const m of [{ x: start.x + fx * a, z: start.z + fz * a }, { x: start.x - fz * q, z: start.z + fx * q }]) {
        if (Math.hypot(m.x - start.x, m.z - start.z) < 5 || Math.hypot(m.x - c.x, m.z - c.z) < 5) continue;
        if (tiefeBei(m.x, m.z) >= tief && streckeFrei(start, m) && streckeFrei(m, c)) return [m, c];
      }
      return null;
    };
    const opt = { breiteM: B, laengeM: L, tiefgangM: tief, groesse: L > 60 ? 'XXL' : L > 24 ? 'XL' : 'L', nahBei: { x: see.x, z: see.z } };
    const V = (q) => new THREE.Vector3(q.x, 0, q.z);
    // Kandidaten fuer p im 10-m-Raster bis 400 m vom Platz, naechste zuerst
    const kand = [{ x: start.x, z: start.z, dd: 0 }];
    for (let a = -400; a <= 400; a += 10) for (let b = -400; b <= 400; b += 10) {
      const dd = Math.hypot(a, b);
      if (dd > 0 && dd <= 400 && tiefeBei(start.x + a, start.z + b) >= tief) kand.push({ x: start.x + a, z: start.z + b, dd });
    }
    kand.sort((p, q) => p.dd - q.dd);
    // Eine Fahrt so durchrechnen, wie verholPose sie faehrt (raus; rein liegt auf denselben Posen, nur an
    // der Wende draussen dreht es weniger), in Schritten von rund 2 m: Beruehrungen zusammengezaehlt.
    // bisM: nur bis so viele Meter entlang des Wegs (danach faehrt es Bug voraus auf dem geprueften Seeweg).
    // Vorher 120 Schritte ueber die ganze Fahrt: zwischen zwei Schritten lagen 10 m und mehr, das Schwenken
    // ueber Pier P fiel durch (Pruefung nach PR 512: 14 Funde auf 7 Kuesten).
    const frei = Math.hypot(L / 2, B / 2) + 10;
    const fahrtKontakte = (weg, bisM, grenze = 1000) => {
      const s = { weg, l: L, b: B, liegeKurs: kursL, kurs: kursL, modus: 'raus', t: 0 };
      let lang = 0;
      for (let i = 1; i < weg.length; i++) lang += weg[i].distanceTo(weg[i - 1]);
      const N = Math.min(3000, Math.max(200, Math.ceil(lang / 2)));
      let an = 0;
      for (let i = 1; i <= N; i++) {
        s.t = i / N;
        const p = verholPose(s);
        if (aufWeg(weg, s.t).m > bisM) break;
        // weit weg von allem (Land, Stege, Plaetze, Liegewannen): nichts zu pruefen (spart die meiste Zeit)
        if (fw.freiRadius(p.x, p.z, 0.5) > frei) continue;
        an += rumpf(p.x, p.z, s.kurs);
        // schon schlechter als die beste bisher: nicht weiter rechnen
        if (an >= grenze) break;
      }
      return an;
    };
    let best = null;
    // a) Drehkreis bei p (erst ohne Bojen und Ankerplaetze, dann mit leichten Bojen)
    for (const durchgang of [true, false]) {
      mitBojen = durchgang;
      best = null;
      let n = 0;
      for (const c of kand) {
        if (n >= 400) break;
        if (c.dd > 300) break;
        if (!kreisFrei(c.x, c.z)) continue;
        n++;
        const vor = verholStrecke(c);
        if (!vor) continue;
        const draussen = fw.seeWeg({ x: c.x, z: c.z }, opt);
        if (!draussen?.length) continue;
        const weg = [start.clone(), ...vor.map(V), V(c), ...draussen.map(V)];
        weg._verholen = true;
        weg._wenden = [vor.length];
        // nach dem Drehen noch eine Schiffslaenge auf dem Weg nach See mitpruefen
        let mC = 0;
        for (let i = 1; i <= vor.length; i++) mC += weg[i].distanceTo(weg[i - 1]);
        const an = fahrtKontakte(weg, mC + 1.5 * L, Math.min(1000, best?.an ?? 1000));
        // nichts beruehrt (im zweiten Durchgang: nur Bojen gestreift, zusammen unter 1): gut genug
        if (an < 1) return weg;
        if (!best || an < best.an) best = { weg, an };
        if (n >= 40) break;
      }
    }
    // b) achteraus weiter bis zum Drehkreis draussen; jede Fahrt durchrechnen
    // Kandidaten: quer (ab vom Platz und zur Pier hin) und laengs (achteraus) versetzt, mit gleichem Kurs.
    // Laengs bis 320 m: liegt das Schiff an einer langen Pier (Kreuzfahrtschiff, 180 m an Pier P), muss es
    // erst ganz an der Pierspitze vorbei sein, bevor es auf den Weg nach See schwenkt (sonst strich der Bug
    // beim Eindrehen ueber Pier P, Kueste 2, 4, 5, 9, 11, 12, 14).
    // Bei p dreht es auf den Weg nach See ein: um die Mitte oder um einen Punkt auf der Laengsachse (DREHPUNKTE,
    // Anteil der halben Laenge, + zum Bug). Im Bodden (Kueste 4) ist zwischen Pier P, den Stegen und dem Ufer
    // kein Platz, um die Mitte zu drehen; dreht das Schiff um den Bug, schwenkt das Heck vom Steg weg ins
    // Becken. Danach faehrt es eine halbe Laenge gerade achteraus (so passt der Kurs am Ende des Drehens genau
    // zum Weg, und verholPose findet denselben Drehpunkt) und haengt sich an den Weg nach See.
    // Der Weg nach See wird nur einmal gesucht (im Bodden dauert eine Suche fast eine halbe Sekunde).
    const draussenB = fw.seeWeg({ x: start.x, z: start.z }, opt) ?? null;
    if (!draussenB?.length) return best && best.an < 1000 ? best.weg : null;
    const DREHPUNKTE = [0, 1, 0.8, 0.5, -0.5, -0.8];
    // Anschluss an den Weg nach See: ab dem naechsten Punkt, der mindestens eine halbe Laenge voraus liegt
    const anschluss = (p) => {
      let iN = 0, dN = Infinity;
      for (let i = 0; i < draussenB.length; i++) {
        const d = Math.hypot(draussenB[i].x - p.x, draussenB[i].z - p.z);
        if (d < dN) { dN = d; iN = i; }
      }
      let i = iN + 1;
      while (i < draussenB.length - 1 && Math.hypot(draussenB[i].x - p.x, draussenB[i].z - p.z) < L / 2) i++;
      return draussenB.slice(Math.min(i, draussenB.length - 1)).map(V);
    };
    const kandB = [];
    for (const a of [0, -10, -20, -30, -40, -50, -60, -90, -120, -150, -180, -210, -240, -280, -320]) for (const b of [0, 10, -10, 20, -20, 25, -25, 30, -30, 45, -45, 60, -60, 90, -90, 120, -120, 150, -150]) {
      // a: laengs (negativ = achteraus, Richtung See), b: quer
      const x = start.x + fx * a - fz * b, z = start.z + fz * a + fx * b;
      kandB.push({ x, z, dd: Math.hypot(a, b) });
    }
    kandB.sort((p, q) => p.dd - q.dd);
    let gerechnet = 0;
    for (const c of kandB) {
      if (gerechnet >= 400 || best?.an < 1) break;
      if (tiefeBei(c.x, c.z) < tief) continue;
      const vor = verholStrecke(c);
      if (!vor) continue;
      const nachC = anschluss(c);
      for (const sp of DREHPUNKTE) {
        if (gerechnet >= 400 || best?.an < 1) break;
        let c2 = c, gerade = [], draussen = nachC;
        if (sp) {
          const ziel = sehne([V(c), ...nachC], L / 2, L) + Math.PI;
          const d = winkelZu(0, ziel - kursL, 1);
          if (Math.abs(d) < 0.05) continue;
          const qx = c.x + fx * sp * L / 2, qz = c.z + fz * sp * L / 2;
          const cs = Math.cos(d), sn = Math.sin(d), vx = c.x - qx, vz = c.z - qz;
          c2 = { x: qx + vx * cs + vz * sn, z: qz - vx * sn + vz * cs };
          const c3 = { x: c2.x - Math.cos(kursL + d) * (L / 2 + 5), z: c2.z + Math.sin(kursL + d) * (L / 2 + 5) };
          if (tiefeBei(c2.x, c2.z) < tief || tiefeBei(c3.x, c3.z) < tief) continue;
          gerade = [V(c3)];
          draussen = anschluss(c3);
        }
        gerechnet++;
        const weg = [start.clone(), ...vor.map(V), V(c2), ...gerade, ...draussen];
        // zweiter Drehpunkt: erster freier Drehkreis auf dem Weg (bis 900 m), sonst der freieste
        let dreh = null, drehR = -1, m = 0;
        for (let i = vor.length + 1; i < weg.length - 1 && m < 900 && !dreh?.ok; i++) {
          const a = weg[i], b = weg[i + 1], d = a.distanceTo(b);
          for (let s = 0; s < d && m < 900; s += 5, m += 5) {
            const q = a.clone().lerp(b, s / d);
            if (m < L / 2) continue;
            if (kreisFrei(q.x, q.z)) { dreh = { i, q, ok: true }; break; }
            const r = fw.freiRadius(q.x, q.z, tief);
            if (r > drehR) { drehR = r; dreh = { i, q }; }
          }
        }
        if (!dreh) continue;
        weg.splice(dreh.i + 1, 0, dreh.q.clone(), dreh.q.clone());
        weg._verholen = true;
        weg._wenden = [vor.length, dreh.i + 1];
        // durchrechnen: bis eine Schiffslaenge hinter dem zweiten Drehpunkt (ist der Drehkreis dort frei,
        // faehrt es danach Bug voraus auf dem Seeweg), sonst die ganze Fahrt
        let mDreh = 0;
        for (let i = 1; i <= dreh.i + 1; i++) mDreh += weg[i].distanceTo(weg[i - 1]);
        const an = fahrtKontakte(weg, dreh.ok ? mDreh + L : Infinity, Math.min(1000, best?.an ?? 1000));
        if (!best || an < best.an) best = { weg, an };
      }
    }
    // Mit Landberuehrung lieber der alte Weg (gerade zurueck, Wende draussen), der ist auf Land geprueft
    return best && best.an < 1000 ? best.weg : null;
  }
  // Wendeplatz fuer ein Schiff, das achteraus abgelegt hat: die erste Stelle auf dem Weg nach See, an der
  // es sich um sich selbst drehen kann (freies Wasser im Umkreis der halben Laenge), sonst die Stelle mit
  // dem meisten Platz. Bis dahin faehrt es weiter achteraus, dort dreht es auf der Stelle und faehrt dann
  // Bug voraus hinaus. Der Punkt steht zweimal im Weg; weg._wende ist die Nummer des Wegstuecks dazwischen.
  function wendeEinbauen(weg, ab, laenge, tief) {
    const fw = game.fahrwasser;
    if (!fw?.freiRadius) return;
    const ziel = laenge / 2 + 3;
    let best = null, bestR = -1, m = 0;
    for (let i = ab; i < weg.length - 1 && m < 900; i++) {
      const a = weg[i], b = weg[i + 1], d = a.distanceTo(b);
      for (let s = 0; s < d; s += 5, m += 5) {
        const p = a.clone().lerp(b, s / d);
        const r = fw.freiRadius(p.x, p.z, tief);
        if (r > bestR) { bestR = r; best = { i, p }; }
        if (r >= ziel) { s = d; i = weg.length; }
      }
    }
    if (!best) return;
    weg.splice(best.i + 1, 0, best.p.clone(), best.p.clone());
    weg._wende = best.i + 1;
  }
  // Zum Pruefen (Konsole, Tests): alle Wege nach See, je Auftritt und Schiff, in Weltmetern
  game.besuchsWege = () => Object.fromEntries(Object.entries(AUFTRITTE).map(([id, a]) => [id,
    a.schiffe.map((d) => wege(d, ...(d.masse ?? [30, 8])).weg.map((p) => ({ x: p.x, z: p.z })))]));
  // Zum Pruefen (tools/grossschiffe/pruefen.cjs): ganze Fahrten aller Besuchsschiffe mit den echten
  // Modellmassen, ohne sie zu zeigen. Je Schiff Weg nach See, Ankunft und wie es dabei liegt.
  // Nur Auftritte, die es in der Hafenstufe gibt (Fähre ab 8, Werft ab 9: davor ist dort Land oder kein Anleger)
  const auftritteJetzt = () => Object.entries(AUFTRITTE)
    .filter(([, a]) => a.schiffe.every((d) => (d.stufe ?? 0) <= (game.sim?.state?.stage ?? game.state?.stage ?? 99)));
  game.besuchsFahrten = () => auftritteJetzt().flatMap(([id, a]) => schiffeFuer(id).map((s) => {
    const w = wege(s.d, s.l, s.b);
    return { id, modell: s.d.modell, l: s.l, b: s.b, raus: s.raus, rein: s.rein, nachSee: w.nachSee,
      liegeKurs: s.liegeKurs, fahrt: (a.fahrt ?? DAUER),
      weg: w.weg.map((p) => ({ x: p.x, z: p.z })), ankunft: w.ankunft.map((p) => ({ x: p.x, z: p.z })) };
  }));
  // Neue Karte (Stufe, Gelaende, Stegbild): Wege neu, sobald das Schiff am Platz oder draussen ist
  game.on('fahrwasser:karte', () => { for (const l of aktiv.values()) for (const s of l) s.wegAlt = true; });

  // Werft (P72): Modell der Überholung von heute (wechselt je Überholung, Tag ihres Beginns)
  function werftModellHeute() {
    const z = services.zustand();
    const tag = game.state?.tag ?? 1;
    const l = z.laufend?.werft;
    const von = l && tag >= l.von && tag <= l.bis ? l.von : z.besuche?.werft != null && z.besuche.werft <= tag ? z.besuche.werft : tag - 1;
    return `xl:${werftModell(von, services.stufeVon('werft'), { trad: services.stufeVon('traditionswerft') > 0 })}`;
  }
  function schiffeFuer(id) {
    if (id === 'werft' && aktiv.has(id)) {
      // Neues Modell erst, wenn das alte draußen ist (nie mitten in der Fahrt tauschen)
      const alt = aktiv.get(id)[0];
      const soll = werftModellHeute();
      if (alt && alt.d.modell !== soll && alt.t >= 0.999) {
        gruppe.remove(alt.group);
        try { alt.abmelden?.(); } catch { /* schon abgemeldet */ }
        aktiv.delete(id);
      }
    }
    if (aktiv.has(id)) return aktiv.get(id);
    const liste = AUFTRITTE[id].schiffe.map((d0) => {
      const d = id === 'werft' ? { ...d0, modell: werftModellHeute() } : d0;
      const xlId = d.modell.startsWith('xl:') ? d.modell.slice(3) : null;
      const extern = xlId ? xlModell(xlId) : xxlModell(d.modell);
      if (xlId && !extern) return null;
      const m = extern ? { group: extern, laenge: 0, xl: !!xlId } : MODELL[d.modell]();   // Fähre: m.autos, m.klappen
      m.group.name = `besuch-${d.modell}`;
      m.group.visible = false;
      gruppe.add(m.group);
      // Liegeplatz aus harbor.js; der erste Wegpunkt im Katalog ist der Rückfall
      const [l, b] = extern?.userData?.length ? [extern.userData.length, extern.userData.beam ?? d.masse?.[1] ?? 8] : d.masse ?? [30, 8];
      const abmelden = alsHindernis(m.group, l, b);
      return { ...m, d, l, b, abmelden, ...wege(d, l, b),
        raus: d.raus ?? 'vorwaerts', rein: d.rein ?? 'vorwaerts', modus: 'raus',
        liegeKurs: THREE.MathUtils.degToRad(d.liegeKurs), kurs: THREE.MathUtils.degToRad(d.liegeKurs), t: 1,
        versatz: d.versatz ?? 0 };
    }).filter(Boolean);
    aktiv.set(id, liste);
    return liste;
  }

  // Anteil der Fahrt nach See (0 = am Platz, 1 = draussen) fuer einen Tagesanteil.
  // tagNr/tage: der wievielte Tag eines mehrtaegigen Besuchs (0 = Ankunft, tage - 1 = Abfahrt).
  function seeAnteil(a, tag, versatz = 0, tagNr = 0, tage = 1) {
    const p = a.plan;
    const D = a.fahrt ?? DAUER;
    if (a.fahrplan) {
      // Fähre (P71): je Fahrt ablegen (0 -> 1), draußen, zurück (1 -> 0); dazwischen am Anleger
      for (const [ab, an] of faehrplan(fahrtenHeute())) {
        if (tag < ab || tag >= an) continue;
        if (tag < ab + D) return (tag - ab) / D;
        if (tag < an - D) return 1;
        return (an - tag) / D;
      }
      return 0;
    }
    if (a.jedenTag) {
      if (tag < p.ab) return 0;
      if (tag < p.ab + D) return (tag - p.ab) / D;
      if (tag < p.zurueck) return 1;
      if (tag < p.zurueck + D) return 1 - (tag - p.zurueck) / D;
      return 0;
    }
    const an = p.an + versatz, ab = p.ab + versatz;
    if (tagNr === 0) {
      if (tag < an) return 1;
      if (tag < an + D) return 1 - (tag - an) / D;
      if (tage > 1 || tag < ab) return 0;
    }
    if (tagNr < tage - 1 || tag < ab) return 0;
    if (tag < ab + D) return (tag - ab) / D;
    return 1;
  }

  const sturm = () => /sturm|storm/i.test(String(game.events?.current?.id ?? ''));
  // Abfahrten der Inselfähre heute (P71): aus der gebauten Stufe des Fährhafens (services.faehre)
  // dazu die vierte Tour der Ausflugsfahrten (P93), wenn sie statt des Autodecks gebaut sind
  const fahrtenHeute = () => (services.besuchVon?.('faehre')?.fahrten ?? 2) + (services.besuchVon?.('ausflugsfahrten')?.fahrten ?? 0);

  game.on('day:start', () => { heute = besucheHeute(); });
  game.on('services:gebaut', () => { heute = besucheHeute(); });

  // Ankuendigung am Vorabend im Schild der Ereignisse (js/events/banner.js)
  game.on('services:besuch-angekuendigt', (b) => {
    if (b.art === 'ausflugsfahrt' || b.art === 'ueberholung') return;   // Überholungen (P72) kommen ohne Ankündigung
    const titel = { kreuzfahrt: 'Kreuzfahrttag', flottenbesuch: 'Flottenbesuch', windjammer: 'Windjammertreffen' }[b.art] ?? 'Besuch';
    const text = { kreuzfahrt: 'Viele Tagesgäste kommen in den Ort.',
      windjammer: 'Drei Großsegler laufen unter Segeln ein und ankern zwei Tage vor der Pier.' }[b.art] ?? 'Zuschauer kommen an die Pier.';
    game.emit('event:announce', {
      event: { id: b.art === 'kreuzfahrt' ? 'kreuzfahrttag' : 'hafenfest', title: titel,
        teaser: `Morgen: ${b.text}`, text },
      startDay: b.tag, day: b.tag - 1,
    });
  });

  // Lage eines Besuchsschiffs aus s.t und s.modus; dreht s.kurs um dt Sekunden weiter
  function pose(s, dt) {
    let w, soll;
    if (s.weg._verholen) return verholPose(s);
    if (s.modus === 'rein') {
      // Einlaufen auf dem eigenen Weg von See (u = 0) zum Platz (u = 1)
      w = aufWeg(s.ankunft, 1 - s.t);
      // Schiffe, die achteraus ablegen, kommen Bug voraus auf ihrer Ablegelinie herein: der Sehne folgen
      // bis an den Platz (die Linie zeigt dort schon auf den Liegekurs)
      const linie = s.raus === 'rueckwaerts' && !s.d.ankunft;
      soll = s.rein === 'rueckwaerts' || (!linie && w.segment === s.ankunft.length - 2) ? s.liegeKurs : sehne(s.ankunft, w.m, s.l);
    } else {
      // Ablegen: im ersten Wegstueck mit dem Liegekurs, danach Bug voraus (oder ganz achteraus);
      // achteraus nur im festen Teil im Hafen, draussen Bug voraus
      w = aufWeg(s.weg, s.t);
      const wende = s.weg._wende;
      if (w.wende != null) {
        // auf der Stelle von achteraus auf Bug voraus drehen
        const a = sehne(s.weg, w.m, s.l) + Math.PI, b = sehne(s.weg, w.m + 0.01, s.l);
        s.kurs = winkelZu(a, b, glatt(w.wende));
        return w.p;
      }
      if (s.raus === 'rueckwaerts' && (wende != null ? w.segment < wende : w.segment < s.nachSee)) soll = sehne(s.weg, w.m, s.l) + Math.PI;
      else if (w.segment === 0) soll = s.liegeKurs;
      else soll = sehne(s.weg, w.m, s.l);
    }
    if (s.t < 0.002) soll = s.liegeKurs;
    // Doppelendfähre (P71): dreht nie, das Ende in Fahrtrichtung ist vorn (Kurs oder Kurs + 180 Grad, was näher liegt)
    if (s.d.doppelend && Math.abs(winkelZu(0, soll - s.kurs, 1)) > Math.PI / 2) soll += Math.PI;
    // ... und hält am Anleger ihren Liegekurs, bis sie ganz an der Pierspitze vorbei ist (quer, wie es der
    // Voith-Schneider-Antrieb kann): erst ab s.querBis Metern vom Platz dreht sie auf den Weg ein, über
    // s.querUeber Meter verteilt (beides aus wege()). Sonst schwenkte das Ende an der Pierspitze über
    // Pier P (Kartenprüfung 29.11.)
    if (s.d.doppelend && s.querBis != null) {
      const pts = s.modus === 'rein' ? s.ankunft : s.weg;
      const ges = pts._m ?? (pts._m = pts.reduce((a, p, i) => a + (i ? p.distanceTo(pts[i - 1]) : 0), 0));
      const vomPlatz = s.modus === 'rein' ? ges - w.m : w.m;
      const k = glatt(Math.max(0, Math.min(1, (vomPlatz - s.querBis) / s.querUeber)));
      let lk = s.liegeKurs;
      if (Math.abs(winkelZu(0, soll - lk, 1)) > Math.PI / 2) lk += Math.PI;
      soll = winkelZu(lk, soll, k);
    }
    // Kleine Kursaenderungen folgen dem Weg sofort (der Weg ist auf die Rumpflaenge geprueft), grosse
    // (Wenden nach dem Ablegen achteraus) dauern ein paar Sekunden
    // Wer der Sehne folgt (achteraus Ablegende und ihr Einlaufen), dreht genau mit dem Weg: die Sehne
    // aendert sich stetig, und nur so passt der Rumpf in ein enges Seegatt
    const d = Math.abs(winkelZu(0, soll - s.kurs, 1));
    // Die Doppelendfähre (Voith-Schneider-Antrieb an beiden Enden) dreht ebenso genau mit dem Weg: sonst
    // schwang sie an der Pierspitze mit dem Heck über Pier P und die Liegewanne des Kreuzfahrtschiffs
    const folgt = (s.raus === 'rueckwaerts' && !s.d.ankunft) || !!s.d.doppelend;
    s.kurs = winkelZu(s.kurs, soll, Math.min(1, dt * (folgt ? 12 : d < 0.4 ? 4 : 0.8)));
    return mittig(s.modus === 'rein' ? s.ankunft : s.weg, w, s.l);
  }
  // Verholte Schiffe (verholWeg): auf der Verholstrecke mit dem Liegekurs, an den Drehpunkten auf der
  // Stelle drehen, dazwischen der Sehne folgen (achteraus: Bug zum Hafen). Ein- und Auslaufen nutzen
  // denselben Weg (s.t: 0 = am Platz, 1 = draussen); beim Einlaufen zeigt der Bug immer zum Hafen.
  // Drehen um einen festen Punkt: das Schiff kommt mit Kurs + d von a nach b. Der Drehpunkt Q erfuellt
  // b - Q = R(d) (a - Q); Ergebnis: die Mitte bei Anteil k (k = 0: a, k = 1: b).
  function drehUm(a, b, d, k) {
    if (Math.abs(d) < 1e-4) return a.clone().lerp(b, k);
    const c = Math.cos(d), sn = Math.sin(d);
    // R(d) dreht einen Vektor (x, z) mit dem Kurs mit: (x c + z s, -x s + z c)
    const rx = b.x - (a.x * c + a.z * sn), rz = b.z - (-a.x * sn + a.z * c);
    const det = 2 * (1 - c);
    const qx = ((1 - c) * rx + sn * rz) / det, qz = (-sn * rx + (1 - c) * rz) / det;
    const ck = Math.cos(d * k), sk = Math.sin(d * k), vx = a.x - qx, vz = a.z - qz;
    return new THREE.Vector3(qx + vx * ck + vz * sk, 0, qz - vx * sk + vz * ck);
  }
  function verholPose(s) {
    const W = s.weg;
    const w = aufWeg(W, s.t);
    const rein = s.modus === 'rein';
    if (!W._mw) {
      // Meter jedes Drehpunkts entlang des Wegs, Gesamtlaenge
      const lang = [0];
      for (let i = 1; i < W.length; i++) lang.push(lang[i - 1] + W[i].distanceTo(W[i - 1]));
      W._mw = W._wenden.map((j) => lang[j]);
      // Ende jedes Drehstuecks: beim Drehen um einen Punkt neben der Mitte (Schlepper drehen das Schiff um
      // den Bug) liegen Anfang und Ende des Drehstuecks auseinander
      W._mwe = W._wenden.map((j) => lang[j + 1]);
      W._m = lang[lang.length - 1];
    }
    if (w.segment < W._wenden[0] || s.t < 0.002) { s.kurs = s.liegeKurs; return w.p; }
    const [, m2] = W._mw;
    const [m1e] = W._mwe;
    const achteraus = W._wenden.length > 1;
    const PI = Math.PI;
    // Kurs nach einem Drehpunkt, mit dem Abschnitt bis zum naechsten
    const aus1 = sehneZw(W, m1e, s.l, m1e, achteraus ? m2 : Infinity);
    if (w.wende != null) {
      const k = glatt(w.wende);
      if (w.segment === W._wenden[0]) {
        const ziel = rein || achteraus ? aus1 + PI : aus1;
        const d = winkelZu(0, ziel - s.liegeKurs, 1);
        s.kurs = s.liegeKurs + d * k;
        const a = W[w.segment], b = W[w.segment + 1];
        return a.distanceTo(b) > 0.01 ? drehUm(a, b, d, k) : w.p;
      } else {
        // innen achteraus (Bug zum Hafen), draussen Bug voraus; beim Einlaufen draussen auch Bug zum Hafen
        const innen = sehneZw(W, m2, s.l, m1e, m2) + PI, aus2 = sehneZw(W, m2, s.l, m2);
        s.kurs = winkelZu(innen, rein ? aus2 + PI : aus2, k);
      }
      return w.p;
    }
    const zweiter = achteraus && w.m > m2;
    const lo = zweiter ? m2 : m1e, hi = achteraus && !zweiter ? m2 : W._m;
    const h = sehneZw(W, w.m, s.l, lo, hi);
    s.kurs = h + (rein || (achteraus && !zweiter) ? PI : 0);
    // halb zur Sehnenmitte ruecken wie mittig(), nur innerhalb des Abschnitts
    const f = Math.max(0, Math.min(1, (Math.min(w.m - lo, hi - w.m) - s.l / 2) / (s.l / 2)));
    if (!f) return w.p;
    const a = punktBei(W, Math.max(lo, w.m - s.l / 2)), b = punktBei(W, Math.min(hi, w.m + s.l / 2));
    return w.p.clone().lerp(a.add(b).multiplyScalar(0.5), 0.5 * f);
  }
  // In einer Kurve liegen Bug und Heck auf dem Weg, die Mitte des Rumpfs ein Stueck innen (Sehne). Das
  // Schiff halb dorthin ruecken: dann weicht es an Bug, Heck und Mitte nur halb so weit vom Weg ab.
  // An den Enden des Wegs (Liegeplatz, draussen) laeuft das aus.
  function mittig(pts, w, l) {
    const ges = pts._m ?? (pts._m = pts.reduce((a, p, i) => a + (i ? p.distanceTo(pts[i - 1]) : 0), 0));
    const f = Math.max(0, Math.min(1, (Math.min(w.m, ges - w.m) - l / 2) / (l / 2)));
    if (!f) return w.p;
    const a = punktBei(pts, w.m - l / 2), b = punktBei(pts, w.m + l / 2);
    return w.p.clone().lerp(a.add(b).multiplyScalar(0.5), 0.5 * f);
  }
  // Zum Pruefen (tools/grossschiffe/pruefen.cjs): ganze Fahrt eines Schiffs (Ein- und Auslaufen) in
  // Schritten von dt Spielsekunden, genau wie im Spiel; Ergebnis je Schritt { x, z, kurs, l, b, art }
  game.besuchsPosen = (dt = 0.1, TAG = 300) => auftritteJetzt().flatMap(([id, a]) => schiffeFuer(id).map((s0) => {
    const s = { ...s0, ...wege(s0.d, s0.l, s0.b), kurs: s0.liegeKurs };
    const n = Math.ceil(((a.fahrt ?? DAUER) * TAG) / dt), posen = [];
    for (const [modus, von, bis] of [['rein', 1, 0], ['raus', 0, 1]]) {
      s.modus = modus;
      if (modus === 'raus') s.kurs = s.liegeKurs;
      for (let i = 0; i <= n; i++) {
        s.t = glatt(von + (bis - von) * i / n);
        const p = pose(s, dt);
        if (s.t < 0.999) posen.push({ x: p.x, z: p.z, kurs: s.kurs, art: modus });
      }
    }
    return { id, modell: s.d.modell, l: s.l, b: s.b, posen, verholt: s.weg._verholen ? (s.weg._wenden?.length > 1 ? 'achteraus' : 'drehkreis') : null,
      weg: s.weg.map((p) => ({ x: p.x, z: p.z })), ankunft: s.ankunft.map((p) => ({ x: p.x, z: p.z })) };
  }));

  // Flaeche, die die Besuchsschiffe der Stufe mit dem Rumpf ueberstreichen (Ein- und Auslaufen, Drehen):
  // game.besuchsKorridor(x, z, r) ist true, wenn ein Kreis mit Radius r dort hineinragt. Ankerplaetze darin
  // vergibt die Bootsansicht nicht (render/bootsansicht/liegeplaetze.js): Wo der Weg nicht ganz um die Reede
  // herumfuehrt, liegt dann kein Boot im Weg (Welle 1, Kuesten 6-10 B1, Kuesten 1-5 B2).
  // Je Stufe und Fahrwasserkarte neu, ein Schiff je Schritt im Spieltakt (ein Weg kostet bis rund eine
  // Sekunde, liegt danach im Zwischenspeicher und wird beim Besuch nicht noch einmal gerechnet).
  const KORRIDOR_ZELLE = 6;
  const korridor = { k: null, st: -1, offen: [], zellen: new Set(), zuletzt: -1e9 };
  function korridorAktuell() {
    const k = game.fahrwasser?.karte, st = game.sim?.state?.stage ?? game.state?.stage ?? 0;
    if (!k || (korridor.k === k && korridor.st === st)) return;
    korridor.k = k; korridor.st = st; korridor.zellen = new Set();
    korridor.offen = auftritteJetzt().flatMap(([id, a]) => a.schiffe.map((d) => ({ id, a, d })));
  }
  function korridorSchritt() {
    const e = korridor.offen.shift();
    if (!e) return;
    try {
      const [l, b] = e.d.masse ?? [30, 8];
      const lk = THREE.MathUtils.degToRad(e.d.liegeKurs ?? 0);
      const s = { d: e.d, l, b, ...wege(e.d, l, b), raus: e.d.raus ?? 'vorwaerts', rein: e.d.rein ?? 'vorwaerts', liegeKurs: lk, kurs: lk, t: 1 };
      const n = Math.ceil(((e.a.fahrt ?? DAUER) * 300) / 2);
      for (const [modus, von, bis] of [['rein', 1, 0], ['raus', 0, 1]]) {
        s.modus = modus;
        if (modus === 'raus') s.kurs = s.liegeKurs;
        for (let i = 0; i <= n; i++) {
          s.t = glatt(von + (bis - von) * i / n);
          const q = pose(s, 2);
          if (s.t >= 0.999) continue;
          const fx = Math.cos(s.kurs), fz = -Math.sin(s.kurs);
          for (let u = -l / 2; u <= l / 2 + 0.01; u += 4) for (let v = -b / 2; v <= b / 2 + 0.01; v += 3) {
            korridor.zellen.add(`${Math.floor((q.x + fx * u + fz * v) / KORRIDOR_ZELLE)},${Math.floor((q.z + fz * u - fx * v) / KORRIDOR_ZELLE)}`);
          }
        }
      }
    } catch { /* ohne Weg kein Korridor fuer dieses Schiff */ }
  }
  game.besuchsKorridor = (x, z, r = 0) => {
    korridorAktuell();
    const n = Math.ceil(r / KORRIDOR_ZELLE);
    const i0 = Math.floor(x / KORRIDOR_ZELLE), j0 = Math.floor(z / KORRIDOR_ZELLE);
    for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) {
      const cx = (i + 0.5) * KORRIDOR_ZELLE, cz = (j + 0.5) * KORRIDOR_ZELLE;
      if (Math.hypot(cx - x, cz - z) > r + KORRIDOR_ZELLE * 0.71) continue;
      if (korridor.zellen.has(`${i},${j}`)) return true;
    }
    return false;
  };
  // Zum Pruefen: alles auf einmal rechnen (Tests, Werkzeuge)
  game.besuchsKorridorFertig = () => { korridorAktuell(); while (korridor.offen.length) korridorSchritt(); return korridor.zellen.size; };
  game.onTick(() => {
    // hoechstens ein Schiff je halbe Sekunde (Echtzeit)
    if (performance.now() - korridor.zuletzt < 500) return;
    korridor.zuletzt = performance.now();
    korridorAktuell();
    korridorSchritt();
  });

  game.onTick((dt) => {
    if (heute.tag !== (game.state?.tag ?? 1)) heute = besucheHeute();
    const tagAnteil = game.sim?.tagesAnteil?.() ?? ((game.time / 120) % 1);
    const winter = !!game.sim?.season?.()?.winter;
    for (const id of Object.keys(AUFTRITTE)) {
      const a = AUFTRITTE[id];
      // Fähre nach Fahrplan (P71): gehört zum Hafen, liegt im Winter und bei Sturm am Anleger statt draußen
      const fahrplan = !!a.fahrplan && heute.besuch.has(id);
      let nr = heute.nr?.get(id) ?? { tagNr: 0, tage: 1 };
      // Mehrtägiger Besuch (Windjammer, Flotte), der schon liegt: Bei Sturm bleibt er fest an seinem Platz und
      // läuft einen Tag später aus (W2-11, Welle 1 ereignisse B8). Vorher verschwand er mitten im Bild.
      const liegtSchon = !a.jedenTag && !a.fahrplan && nr.tagNr > 0 && heute.besuch.has(id);
      if (liegtSchon && sturm()) {
        const l = services.zustand().laufend?.[id];
        if (l && heute.tag >= l.bis) {
          l.bis = heute.tag + 1;
          nr = { tagNr: heute.tag - l.von, tage: l.bis - l.von + 1 };
          heute.nr?.set(id, nr);
        }
      }
      // Werft (P72): ein Schiff, das schon im Lift steht, bleibt bei Sturm an Land
      const anLand = (a.art === 'ueberholung' && nr.tagNr > 0) || liegtSchon;
      const da = fahrplan || (heute.besuch.has(id) && !winter && !(sturm() && !a.jedenTag && !anLand));
      if (!da && !aktiv.has(id)) continue;
      const schiffe = schiffeFuer(id);
      for (const s of schiffe) {
        const t = da ? ((sturm() && !anLand) || (fahrplan && winter) ? 0 : seeAnteil(a, tagAnteil, s.versatz, nr.tagNr, nr.tage)) : 1;
        const ziel = glatt(Math.max(0, Math.min(1, t)));
        if (ziel > s.t + 1e-6) s.modus = 'raus';
        else if (ziel < s.t - 1e-6) s.modus = 'rein';
        // Große Ankünfte (P47, features/grosse-ankunft.js): das Schiff beginnt draußen mit dem Einlaufen.
        // Nicht, wenn es (nach dem Laden) schon fast am Platz ist.
        if (s.t >= 0.999 && ziel < 0.999 && ziel > 0.3 && !a.jedenTag) {
          game.emit('besuch:einlaufen', { id, art: a.art, modell: s.d.modell, laenge: s.l, gruppe: s.group, amPlatz: () => s.t < 0.002 });
        }
        // Fähre: beim Ablegen ein langer Ton (audio.js 'boat:horn'), Klappen hoch, Autos an Bord nach Ausbau
        if (fahrplan) faehreTick(s, ziel, dt);
        s.t = ziel;
        if (s.wegAlt && (s.t < 0.001 || s.t > 0.999)) Object.assign(s, wege(s.d, s.l, s.b));
        s.group.visible = s.t < 0.999;
        if (!s.group.visible) continue;
        const p = pose(s, dt);
        // Werft (P72): im Dock hebt der Schiffslift das Schiff aus dem Wasser
        const hub = s.d.werft ? werftHub(s, a, tagAnteil, nr) : 0;
        if (s.d.werft) s.hub = hub;
        s.group.position.set(p.x, (1 - hub) * (Math.sin(game.time * 0.9 + p.x) * 0.08 + (game.landscape?.pegel ?? 0)) + hub * WERFT_HUB, p.z);
        s.group.rotation.y = s.kurs;
        if (s.radar) s.radar.rotation.y = game.time * 1.5;
        if (s.fl) s.fl.rotation.y = Math.sin(game.time * 2.2) * 0.35;
        if (s.xl) {
          // Unter Segeln fahren, vor Anker Segel bergen
          const segel = s.t > 0.03;
          if (s.group.userData.sailsUp !== segel) game.boatTypes.xl.setSails(s.group, segel);
          game.boatTypes.xl.animateBoat?.(s.group, game.time, { speed: segel ? 3 : 0 });
        }
      }
    }
    barkasseTick(dt, tagAnteil, winter);
    werftTick(dt, winter);
  });

  // ------------------------------------------------------------------ Werft (P72, Stufe 9)
  // Schiffslift: Die Plattform liegt im Dock unter Wasser; ist das Schiff eingelaufen, hebt sie es in rund einem
  // Zwanzigstel Tag auf Kaihöhe, am letzten Tag senkt sie es vor dem Ablegen wieder ab. Im Winter liegen im
  // Winterlager der Werft große Schiffe auf Böcken (zwei, mit dem großen Winterlager drei), ab der Lackierhalle
  // steht um das gehobene Schiff ein Gerüst.
  function werftHub(s, a, tag, nr) {
    if (!(s.t < 0.002)) return 0;
    const D = a.fahrt ?? DAUER;
    const H = 0.05;
    const auf = nr.tagNr === 0 ? glatt(Math.max(0, Math.min(1, (tag - (a.plan.an + D + 0.01)) / H))) : 1;
    const ab = nr.tagNr >= nr.tage - 1 ? glatt(Math.max(0, Math.min(1, (a.plan.ab - 0.01 - tag) / H))) : 1;
    return Math.min(auf, ab);
  }
  let werftBild = null;
  function werftBauen(stufe) {
    const g = new THREE.Group();
    g.name = 'werft-lift';
    const Lf = WERFT_LIFT;
    const lang = (Lf.x1 - Lf.x0 - 8) * U, breit = (Lf.y1 - Lf.y0 - 4) * U;
    const c = W(Lf.schiff[0], Lf.schiff[1]);
    // Plattform mit Kielblöcken (bewegt sich mit dem Lift)
    const platte = new THREE.Group();
    platte.position.set(c.x, 0, c.z);
    box(platte, lang, 0.8, breit, FARBE.steel, 0, -0.8, 0);
    for (let i = -4; i <= 4; i++) box(platte, 0.9, 0.7, 2.4, FARBE.wood2, i * 4, 0, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(platte, 0.4, 2.4, 0.4, FARBE.yellow, sx * (lang / 2 - 1), 0, sz * (breit / 2 - 0.6));
    g.add(platte);
    // Gerüst um das gehobene Schiff (ab Lackier- und Takelhalle)
    const geruest = new THREE.Group();
    if (stufe >= 3) {
      for (const sz of [-1, 1]) {
        for (let i = -3; i <= 3; i++) box(geruest, 0.15, 6, 0.15, FARBE.steel, i * 5.5, 0, sz * 5.2);
        for (const y of [1.5, 3.5, 5.5]) box(geruest, 34, 0.12, 0.9, FARBE.wood, 0, y, sz * 5.2);
      }
      geruest.visible = false;
      platte.add(geruest);
    }
    gruppe.add(g);
    return { g, platte, geruest, stufe, winter: null, winterN: 0 };
  }
  function werftWinter(n) {
    const g = new THREE.Group();
    g.name = 'werft-winterlager';
    const ids = ['XL1-2', 'XL2-2', 'XL1-1'];
    for (let r = 0; r < n; r++) {
      const m = xlModell(ids[r]);
      if (!m) continue;
      const draft = m.userData?.draft ?? 3;
      const p = W(400, WERFT_REIHEN[r]);
      // auf den Böcken (render/services-models.js werft): Land 1,2 m, Böcke rund 2,1 m hoch
      m.position.set(p.x, 1.2 + 2.1 + draft, p.z);
      try { game.boatTypes.xl.setSails(m, false); } catch { /* ohne Segel */ }
      g.add(m);
    }
    gruppe.add(g);
    return g;
  }
  function werftTick(dt, winter) {
    const st = services.stufeVon?.('werft') ?? 0;
    if (!st) {
      if (werftBild) { gruppe.remove(werftBild.g); if (werftBild.winter) gruppe.remove(werftBild.winter); werftBild = null; }
      return;
    }
    if (!werftBild || werftBild.stufe !== st) {
      if (werftBild) { gruppe.remove(werftBild.g); if (werftBild.winter) gruppe.remove(werftBild.winter); }
      werftBild = werftBauen(st);
    }
    const s = aktiv.get('werft')?.[0];
    const hub = s?.group.visible ? (s.hub ?? 0) : 0;
    werftBild.platte.position.y = -3.4 + hub * WERFT_HUB + (game.landscape?.pegel ?? 0) * (1 - hub);
    werftBild.geruest.visible = hub > 0.97;
    // Winterlager: große Schiffe an Land, solange Winter ist
    const n = winter ? (st >= 2 ? 3 : 2) : 0;
    if (n !== werftBild.winterN) {
      if (werftBild.winter) gruppe.remove(werftBild.winter);
      werftBild.winter = n ? werftWinter(n) : null;
      werftBild.winterN = n;
    }
  }

  // ------------------------------------------------------------------ Barkasse
  let bark = null;
  // Rundfahrt ueber die Fahrwasserkarte: die Punkte aus data/besuchswege.js sind nur Wunschpunkte.
  // Liegt einer an Land oder zu flach (Gelaende aus Seed), nimmt die Barkasse den naechsten freien
  // Punkt in bis zu 40 m; zwischen den Punkten faehrt sie den Weg aus der Karte, nie ueber Land.
  const barkWege = new Map();
  game.on('fahrwasser:karte', () => barkWege.clear());
  function barkassenWeg(r, L) {
    const key = r.name + ':' + L.x.toFixed(1) + ':' + L.z.toFixed(1);
    if (barkWege.has(key)) return barkWege.get(key);
    const fw = game.fahrwasser;
    const roh = [L, ...r.weg.map(([x, y]) => W(x, y)), L];
    if (!fw?.weg || !fw?.befahrbar) return roh;
    const B = 4.2, T = 1.8, rad = B / 2 + 1;
    const freiBei = (p) => {
      if (fw.befahrbar(p.x, p.z, rad, T)) return p;
      for (let d = 4; d <= 40; d += 4) {
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          const q = new THREE.Vector3(p.x + Math.cos(a) * d, 0, p.z + Math.sin(a) * d);
          if (fw.befahrbar(q.x, q.z, rad, T)) return q;
        }
      }
      return null;
    };
    const out = [L.clone()];
    const ziele = roh.slice(1);
    for (let i = 0; i < ziele.length; i++) {
      const letzt = i === ziele.length - 1;
      const ziel = letzt ? L : freiBei(ziele[i]);
      if (!ziel) continue;
      const von = out[out.length - 1];
      if (von.distanceTo(ziel) < 2) continue;
      const w = fw.weg({ x: von.x, z: von.z }, { x: ziel.x, z: ziel.z }, { breiteM: B, tiefgangM: T });
      if (w?.ok && w.punkte?.length) {
        for (const q of w.punkte.slice(1)) out.push(new THREE.Vector3(q.x, 0, q.z));
        if (out[out.length - 1].distanceTo(ziel) > 0.5) out.push(ziel.clone());
      } else if (letzt) out.push(L.clone());          // zurueck zum Ponton immer
    }
    barkWege.set(key, out);
    return out;
  }
  function barkasseTick(dt, tagAnteil, winter) {
    const gebaut = services.stufeVon('barkasse') > 0;
    if (!gebaut) { if (bark) bark.group.visible = false; return; }
    const anlage = services.gruppe?.getObjectByName?.('service-barkasse');
    const liege = anlage?.getObjectByName?.('liegeplatz');
    if (!liege) return;
    if (!bark) {
      bark = barkasseBoot();
      bark.group.name = 'besuch-barkasse';
      gruppe.add(bark.group);
      alsHindernis(bark.group, bark.laenge, bark.breite);
      bark.kurs = 0;
    }
    bark.group.visible = true;
    liege.updateMatrixWorld(true);
    const L = liege.getWorldPosition(new THREE.Vector3());
    // Welche Rundfahrt laeuft gerade? Im Winter und bei Sturm bleibt sie am Ponton.
    const r = winter || sturm() ? null : RUNDFAHRTEN.find((q) => tagAnteil >= q.ab && tagAnteil < q.ab + q.dauer);
    let p = L, soll = 0;
    if (r) {
      const pts = barkassenWeg(r, L);
      const u = (tagAnteil - r.ab) / r.dauer;
      // langsam ablegen und anlegen, dazwischen gleichmaessig
      const a = 0.06, vmax = 1 / (1 - a);
      const f = u < a ? vmax * u * u / (2 * a) : u > 1 - a ? 1 - vmax * (1 - u) * (1 - u) / (2 * a) : vmax * (u - a / 2);
      const w = aufWeg(pts, Math.max(0, Math.min(1, f)));
      p = w.p;
      soll = u < 0.01 || u > 0.99 ? 0 : w.kurs;
    }
    bark.kurs = winkelZu(bark.kurs, soll, Math.min(1, dt * 2.2));
    bark.group.position.set(p.x, Math.sin(game.time * 1.3 + p.x) * 0.05 + (game.landscape?.pegel ?? 0), p.z);
    bark.group.rotation.y = bark.kurs;
    bark.group.rotation.z = r ? Math.sin(game.time * 1.7) * 0.015 : 0;
    if (bark.fl) bark.fl.rotation.y = Math.sin(game.time * 2.6) * 0.4;
  }

  // ------------------------------------------------------------------ Inselfähre (P71)
  // Klappen: am Anleger heruntergelassen (das Ende an der Rampe), unterwegs hoch. Autos an Bord ab dem Ausbau
  // "Autodeck mit Vorstau" (Stufe 4 des Fährhafens). Beim Ablegen ein Ton aus dem Horn.
  function faehreTick(s, ziel, dt) {
    const autos = (services.stufeVon?.('faehre') ?? 0) >= 4;
    if (s.autos && s.autos.visible !== autos) s.autos.visible = autos;
    const fest = ziel < 0.002;
    for (const [i, k] of (s.klappen ?? []).entries()) {
      // Klappe 0 zeigt nach -x (beim Liegekurs 90 nach Süden, zur Rampe)
      const soll = fest && i === 0 ? -0.35 : (i === 0 ? -1 : 1) * 0.12;
      k.rotation.z += (soll - k.rotation.z) * Math.min(1, dt * 1.5);
    }
    if (s.t < 0.002 && ziel >= 0.002) {
      const p = s.group.position;
      game.emit('boat:horn', { reason: 'leave', size: 'XXL', x: p.x, z: p.z, id: 'faehre' });
      game.emit('faehre:ablegen', { id: 'faehre' });
    } else if (s.t >= 0.002 && ziel < 0.002) game.emit('faehre:angelegt', { id: 'faehre' });
  }
  // Fahrgäste der Fähre gehen nach dem Anlegen von Bord (bis zur nächsten Abfahrt, höchstens 0,15 Tag), nicht nachts,
  // im Winter oder bei Sturm, wenn sie nur am Anleger liegt (render/services-wirkung.js, Tagesgäste)
  function faehreUmschlag() {
    if (!heute.besuch.has('faehre') || sturm() || game.sim?.season?.()?.winter) return false;
    const u = game.sim?.tagesAnteil?.() ?? 0;
    const plan = faehrplan(fahrtenHeute());
    return plan.some(([, an], i) => u >= an && u < Math.min(an + 0.15, plan[i + 1]?.[0] ?? 1));
  }

  // Liegt der Besuch gerade am Platz? (P23 F7: Tagesgaeste gehen nur von Bord, solange das Schiff fest ist)
  const amPlatz = (id) => heute.besuch.has(id) && (aktiv.get(id) ?? []).some((s) => s.group.visible && s.t < 0.002)
    && (id !== 'faehre' || faehreUmschlag());
  // Fähre (P71): Lage und Zustand für Tests und Vorschaubilder; null ohne Fährhafen
  const faehre = () => {
    const s = aktiv.get('faehre')?.[0];
    if (!s) return null;
    return { x: s.group.position.x / U, y: -s.group.position.z / U, t: s.t, sichtbar: s.group.visible, autos: !!s.autos?.visible,
      fahrten: fahrtenHeute(), plan: faehrplan(fahrtenHeute()) };
  };
  return { gruppe, besucheHeute: () => [...heute.besuch], barkasse: () => bark?.group ?? null, amPlatz, faehre };
}
