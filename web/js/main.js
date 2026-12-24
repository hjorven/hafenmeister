// Start des Spiels. Diese Datei gehoert dem Grundgeruest-Thread.
// Andere Module bekommen das Spielobjekt `game` (siehe js/core/game.js) und haengen sich daran.
import { createGame } from './core/game.js';
import { initInput } from './core/input.js';
import { addPlaceholderWorld } from './render/placeholder.js';
import { plaetzeInStufe, platzInWelt } from './data/harbor.js';
import { warteplaetze } from './render/landschaft/gelaende.js';

// Seit W2-01 lädt das Spiel über 300 Dateien (Teildateien der Zahlen, ui/bauen/, CSS-Bereiche). Der
// Browser merkt sich sonst nur 250 geladene Dateien; save/pwa.js braucht die ganze Liste als Rückfall
// für den Start ohne Netz, wenn offline-liste.json fehlt.
try { performance.setResourceTimingBufferSize?.(2000); } catch { /* ältere Browser */ }

// Module der anderen Threads. Jedes exportiert eine Funktion init(game) (oder default),
// die das Spielobjekt bekommt. Fehlt eine Datei noch, wird sie still uebersprungen.
// Neue Module hier eintragen, dann muss niemand sonst main.js oder index.html anfassen.
const MODULES = [
  './data/stegbild.js',
  './render/landschaft/formen.js',      // Geländeform des Spiels (Thread Geländeform), vor der Landschaft
  './world/region.js',
  './render/landscape.js',
  './render/stege.js',
  './render/services.js',
  './render/buildings.js',
  './render/boats/s.js',
  './render/boats/m.js',
  './render/boats/l.js',
  './render/boats/xl.js',
  './render/boats/xxl.js',
  './render/boats/verkehr.js',
  './render/boat-anim.js',
  './render/boat-view.js',
  './render/boot-lod.js',              // P68: Detailstufen und Sammelzeichnen für Boote (docs/leistung-boote.md)
  './render/sammler.js',               // P68 Teil 2: feste Teile an Land gesammelt zeichnen (docs/leistung-gebaeude.md)
  './render/grafik.js',                // P103: Grafik-Stufen, Akku sparen, Drosselung (docs/grafik-stufen.md)
  './render/paeckchen.js',             // P27: Päckchen, Boote längsseits an anderen Booten
  './render/stammgast-zeichen.js',     // P25: Treuewimpel am Heck, Lieblingsplatz eines Stammgasts
  './render/people.js',
  './render/kasse.js',                // P97: Kasse zum Anfassen, Münzen fliegen in die Kasse (docs/kasse.md)
  './ui/input-pc.js',
  './ui/input-touch.js',
  './ui/gesten.js',
  './ui/kamera.js',
  './ui/hud.js',
  './ui/bauen/index.js',
  './ui/fotomodus.js',
  './ui/vorschau.js',
  './ui/meldungen.js',                 // Meldungs-Ordnung: höchstens eine schwebende Meldung zugleich
  './ui/hafenzeichen.js',              // P55: Auslastung an Gebäuden, Zeiger am Rand zu wartenden Booten
  './ui/stegschilder.js',              // P69: Stegschilder mit freien Plätzen, Tippen fährt zum Steg
  './ui/hafengesten.js',               // P26: Hafenhorn, Fernglas, Möwen, Wellenring, Glocke
  './audio/audio.js',
  './state.js',
  './events/events.js',
  './features/dauerlieger.js',
  './features/winter.js',
  './features/nachruesten.js',         // P30: Fingerstege und Laternen an bestehenden Stegen
  './features/umbauen.js',            // P59: zwei Boxen zur Doppelbox umbauen und zurück
  './features/baggern.js',            // P29: Stege ausbaggern für Boote mit mehr Tiefgang
  './features/bojenfeld.js',          // P36: Bojenfeld im See für kleine Boote (docs/bojenfeld.md)
  './features/belegungsplan.js',      // P70: Belegungsplan je Steg in der Leitstelle (docs/hafenstadt.md)
  './features/hafensignal.js',        // P91: Hafensignal an der Westmole, Boote warten auf der Reede (docs/hafensignal.md)
  './features/naturecke.js',          // P52: Schilfgürtel am Ufer schützen oder bebauen (docs/naturecke.md)
  './features/verschoenern.js',       // P60: Hafen verschönern, Reiter Deko im Baumenü (docs/verschoenern.md)
  './features/versorgung.js',
  './features/auszeichnung.js',
  './features/platzschilder.js',
  './features/stammgaeste.js',
  './geschichten/geschichten.js',      // Bootsgeschichten: Anlass je Boot (docs/bootsgeschichten.md)
  './features/tagesziele.js',
  './features/wetterflagge.js',
  './features/wind.js',                // P34: Wind im Hafen, Windlage der Plätze, Anlegen gegen den Wind
  './features/hafenfest.js',           // P38: eigenes Hafenfest einmal je Saison (docs/hafenfest.md)
  './features/preisstufe.js',          // P35: Preisstufe am Hafenbüro, einmal je Saison (docs/preisstufe.md)
  './features/jugendtraining.js',      // P39: Jugendtraining am Segelclub (docs/jugendtraining.md)
  './features/hafen-schauen.js',
  './features/anfang.js',              // P98: Stufe 0 "Ein Poller am Strand", Planken, Verleih, Kanus (docs/stufe0.md)
  './features/einstieg.js',
  './features/aufstieg.js',
  './features/hilfe.js',
  './save/index.js',
  './ui/tagesabschluss.js',
  './ui/gaestebuch.js',
  './ui/gaestepost.js',                // P25: Gästepost an der Pinnwand im Hafenbüro, Stammgäste-Liste
  './ui/logbuch.js',                   // Logbuch und Hafenchronik (P21)
  './features/erfolge.js',             // Erfolge, Reiter im Logbuch, Dinge im Hafen (P22)
  './ui/funk-anmeldung.js',            // Anmeldung per Funk, Box freihalten (P28)
  './features/besucher.js',            // Seltene Besucher, Ehrenplatz, Fotomotive (P40)
  './features/grosse-ankunft.js',      // P47: Horn und kurze Kamerafahrt, wenn ein großes Schiff einläuft
  './features/fotoauftraege.js',       // P43: Fotoaufträge und Postkarten (docs/fotoauftraege.md)
  './features/havarie.js',             // P37: Havarist einschleppen (Bild und Meldung lädt das Modul selbst)
  './features/stimmung.js',            // P46: ruhiger Abend mit Lichterketten, Serien-Akkord (docs/stimmung.md)
  './features/leinen.js',              // P48: Leinen annehmen beim Anlegen (docs/leinen.md)
  './render/anlegen-gefuehl.js',       // P96: Gischt, Schwappen, Passt!, Nah beim Anlegen (docs/anlegen.md)
  './render/kielwasser.js',            // P96: lange Kielwasser-Spur hinter fahrenden Booten (docs/anlegen.md)
  './features/momente.js',             // P104: Momente feiern, Vorher-Nachher beim Aufstieg (docs/momente.md)
  './ui/clip.js',                      // P104: Clip und Tages-Zeitraffer im Fotomodus (docs/momente.md)
  './render/signalflaggen.js',         // P49: Signalflaggen als Wunschanzeige, Positionslichter (docs/signalflaggen.md)
  './features/hafenwissen.js',         // P49: Hafenwissen sammeln, Lexikon im Logbuch (docs/signalflaggen.md)
  './features/spaetankoemmling.js',    // P53: Spätankömmling läuft nachts mit Lichtern ein (docs/spaetankoemmling.md)
  './ui/statistik.js',                 // Statistik der letzten 30 Tage, Saisons (P41)
  './features/hafenflagge.js',         // P44: Hafenname und eigene Flagge, Mast, Schilder, Fenster
  './ui/oberflaeche.js',
  './features/gezeiten.js',            // P57: Nordsee mit Ebbe und Flut (Zufahrt, Pegel, docs/nordsee.md)
  './features/nordsee-leben.js',       // P89: Kutter mit Fang, Möwen und Leuten; Kutterkorso (docs/nordsee.md)
  './render/schleuse.js',             // P57 Teil 4: Schleuse im Durchstich an der Nordsee (docs/nordsee.md)
  './features/kreativ.js',            // P45: Kreativmodus, frei bauen und gestalten (docs/kreativ.md)
  './features/wochenhafen.js',        // P42: Wochenhafen, 30 Tage, Ergebniskarte (docs/wochenhafen.md)
  // Welle 2: neue Module nur in diesem Block, je Modul eine Zeile, Zeilen alphabetisch nach Pfad
  // (W2-01). So stoßen parallele Pakete nicht in derselben Zeile zusammen. Die Module laden nach allen
  // älteren; wer früher laden muss, schreibt es mit Grund in seinen PR.
  './features/hafenprojekte.js',       // W2-25: Hafenprojekte nach dem Regionsabschluss (docs/hafenprojekte.md)
  './features/hin-und-her.js',         // P148: Gretes Geschichte „Hin und Her“, Briefe von drüben (docs/hin-und-her.md)
  './features/schiffspass.js',         // P149: Schiffe aus Helling mit Schiffspass ?schiff=HL-… (docs/schiffspass.md)
  './render/boote-freigeben.js',      // W2-06: Netze weggefahrener Boote freigeben (Speicherleck Nordsee)
  './render/gelaende-wechsel.js',     // W2-36: Seenebel beim Aufstieg, Wischer bei anderer Grafik, Shader vorab
  './render/landschaft/vorbilder-laden.js', // W2-36: Karte der echten Küste 11-15 vor allen init laden
  './ui/pruefleiste.js',              // W2-06: Prüfleiste mit Messwerten, nur mit ?pruefen=an
];

async function loadModules(game) {
  const results = await Promise.allSettled(MODULES.map((path) => import(path)));
  results.forEach((r, i) => {
    if (r.status !== 'fulfilled') {
      console.info('Modul noch nicht vorhanden oder fehlerhaft:', MODULES[i], r.reason?.message ?? '');
      return;
    }
    const mod = r.value;
    const init = mod.init ?? mod.default ??
      Object.entries(mod).find(([k, v]) => k.startsWith('init') && typeof v === 'function')?.[1];
    if (typeof init !== 'function') return;
    try { init(game); } catch (err) { console.error('Fehler in', MODULES[i], err); }
  });
  weltAnForm(game);
  removePlaceholders(game);
  game.emit('ready');
}

// Platzhalter verschwinden, sobald die echten Module da sind
function removePlaceholders(game) {
  const ph = game.placeholder;
  if (!ph) return;
  if (game.stege) { ph.group.remove(ph.deck, ph.piles); }
  if (game.landscape) {
    ph.group.remove(ph.bands);
    for (const l of ph.lights) l.removeFromParent();
  }
}

const U = 0.62;   // Meter je Planeinheit aus hafen_von_oben.py

// Kartengrenzen in Metern, x nach Osten, z nach Sueden (Norden ist -z)
const WORLD = {
  minX: -420 * U, maxX: 306 * U, // West bis -420: Grossschiffpier und Marineanleger (Stufe 6)
  minZ: -352 * U, maxZ: 30 * U,
};
WORLD.width = WORLD.maxX - WORLD.minX;
WORLD.centerX = (WORLD.minX + WORLD.maxX) / 2;

// Spielbereich und weiteste Zoomstufe aus der Gelaendekarte (game.gelaende, render/landschaft/formen.js):
// - Blickpunkt bleibt in spielRect() (Hafen, Einfahrt, Leuchttuerme, nahe Inseln).
// - Ganz herausgezoomt sieht man den Kuestentyp: maxWidth so breit wie spielRect, 800 bis 1000 m.
// - rig.rand = aussenRect(): Die Kamera haelt den Blickpunkt so weit vom Rand der Landschaft weg,
//   dass deren Kante nie ins Bild kommt (core/camera.js _clamp).
// WORLD wird an Ort und Stelle geaendert, weil die Kamera es als rig.bounds haelt.
const SICHER = { minX: -340, maxX: 300, minZ: -270, maxZ: 60 };   // Fallback ohne Geländekarte
function weltAnForm(game) {
  const g = game.gelaende;
  const cam = game.camera;
  let r = null;
  try { r = g?.spielRect?.(); } catch (err) { console.warn('Spielbereich nicht lesbar', err); }
  if (!r || !Number.isFinite(r.minX + r.maxX + r.minZ + r.maxZ)) {
    r = { minX: -420 * U, maxX: 306 * U, minZ: -380 * U - 20, maxZ: 30 * U };
    r = { minX: Math.max(SICHER.minX, r.minX), maxX: Math.min(SICHER.maxX, r.maxX), minZ: Math.max(SICHER.minZ, r.minZ), maxZ: Math.min(SICHER.maxZ, r.maxZ) };
  } else {
    try { const rand = g.aussenRect?.(); if (rand && Number.isFinite(rand.minX + rand.maxX)) cam.rand = rand; } catch { /* ohne Rand */ }
    cam.maxWidth = Math.max(800, Math.min(1000, Math.round(r.maxX - r.minX)));
  }
  Object.assign(WORLD, r);
  WORLD.width = WORLD.maxX - WORLD.minX;
  WORLD.centerX = (WORLD.minX + WORLD.maxX) / 2;
}

// Startansicht in zwei Teilen:
// 1. Kern: alle Liegeplaetze der Stufe mit 12 m Rand (Stufe ohne eigene Plaetze nimmt die davor).
// 2. Extras: Wartebojen (8 m Rand, die Boote liegen bis 6 m oestlich im Wind) und sichtbare
//    Bauplaetze (6 m Rand). Sie kommen nacheinander dazu, die naechsten zuerst, solange der
//    Ausschnitt dadurch nicht zu weit herausgezoomt werden muss (siehe startRect).
// Ankerfelder zaehlen nicht: gross, nur Ausweichplatz.
function homeRect(stufe) {
  try {
    let s = stufe;
    let pts = [];
    for (; s >= 1 && !pts.length; s--) pts = plaetzeInStufe(s).map((p) => platzInWelt(p, s));
    if (!pts.length) throw new Error('keine Plaetze');
    // Ab 20 Plaetzen bleiben die aeussersten 10 % je Richtung draussen (z. B. die Grossschiffpier
    // weit im Westen), sonst waere der Hafen am Handy hochkant nur ein schmaler Streifen.
    const schnitt = (werte) => {
      const v = [...werte].sort((a, b) => a - b);
      const k = v.length >= 20 ? Math.floor(v.length * 0.1) : 0;
      return [v[k], v[v.length - 1 - k]];
    };
    const [x0, x1] = schnitt(pts.map((p) => p.x));
    const [z0, z1] = schnitt(pts.map((p) => p.z));
    return { minX: x0 - 12, maxX: x1 + 12, minZ: z0 - 12, maxZ: z1 + 10 };
  } catch (err) {
    console.warn('Startansicht aus harbor.js nicht ableitbar, nehme festen Wert', err);
    return { minX: -76, maxX: -44, minZ: -45, maxZ: 6 };
  }
}

const bauplatzMass = new Map();

function extras(game, stufe) {
  const liste = [];
  try {
    // Lage je Gelände und Seed: aus der gebauten Landschaft, sonst neu gerechnet
    for (const b of game.landscape?.warteplaetze?.bojen ?? warteplaetze(stufe, game.landscape?.region).bojen) {
      liste.push({ minX: b.x - 8, maxX: b.x + 8, minZ: b.z - 8, maxZ: b.z + 8, boje: true });
    }
  } catch (err) { console.warn('Wartebojen nicht lesbar', err); }
  // Bauplaetze pulsieren: jede Flaeche wird einmal gemessen und auf ganze Meter gerundet gemerkt,
  // damit reset() immer genau denselben Ausschnitt liefert.
  const teil = new game.THREE.Box3();
  game.scene.traverseVisible((o) => {
    const pick = o.userData?.pick;
    if (pick?.type !== 'buildsite') return;
    const key = `${pick.id}|${o.uuid}`;
    let e = bauplatzMass.get(key);
    if (!e) {
      teil.setFromObject(o);
      if (teil.isEmpty()) return;
      e = { minX: Math.floor(teil.min.x) - 6, maxX: Math.ceil(teil.max.x) + 6,
            minZ: Math.floor(teil.min.z) - 6, maxZ: Math.ceil(teil.max.z) + 6 };
      bauplatzMass.set(key, e);
    }
    liste.push(e);
  });
  // Landmarken der Gelaendeform (Leuchttuerme, Inseln im See): nur, wenn sie nah genug liegen,
  // dass der Hafen trotzdem gross bleibt (gleiche Grenze wie Bojen und Bauplaetze).
  try {
    const form = game.gelaende?.aktuell?.();
    for (const [x, y] of form?.leuchttuerme || []) {
      liste.push({ minX: x * U - 10, maxX: x * U + 10, minZ: -y * U - 10, maxZ: -y * U + 10 });
    }
    for (const i of form?.seeInseln || []) {
      liste.push({ minX: (i.x - i.rx) * U, maxX: (i.x + i.rx) * U, minZ: -(i.y + i.ry) * U, maxZ: -(i.y - i.ry) * U });
    }
  } catch (err) { console.warn('Geländeform nicht lesbar', err); }
  return liste;
}

// Schilderspalte links (Wetter, Tagesziele, Ausbau, Zeit): Im Querformat deckt sie einen Streifen
// ueber die ganze Hoehe ab und zaehlt wie eine Leiste. Im Hochformat liegen die Schilder ueber dem
// Land oben, dort zaehlen sie nicht (sonst wird der Hafen zu schmal). Am PC und auf dem Tablet quer
// stehen links nur kleine Schilder oben und die Zeit unten: Sie zaehlen erst, wenn sie zusammen
// mindestens 40 % der freien Hoehe decken (frueher nahm das Zielbrett am PC 324 px Breite weg).
function linkeSpalte(cam) {
  if (cam.screenW <= cam.screenH) return 0;
  const ins = cam.insets || { top: 0, bottom: 0 };
  const canvas = document.getElementById('stage');
  const c = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
  const band0 = ins.top, band1 = cam.screenH - ins.bottom;
  let rechts = 0;
  const spannen = [];
  for (const id of ['hm-seite', 'hm-zeit']) {
    const el = document.getElementById(id);
    if (!el || el.hidden) continue;
    for (const k of (el.children.length ? [el, ...el.children] : [el])) {
      const r = k.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) continue;
      if (r.left - c.left > cam.screenW * 0.4) continue;
      // nur, was im freien Band zwischen den Leisten liegt
      if (r.bottom - c.top <= band0 || r.top - c.top >= band1) continue;
      rechts = Math.max(rechts, r.right - c.left);
      spannen.push([Math.max(band0, r.top - c.top), Math.min(band1, r.bottom - c.top)]);
    }
  }
  spannen.sort((p, q) => p[0] - q[0]);
  let gedeckt = 0, bis = -Infinity;
  for (const [o, u] of spannen) {
    if (u <= bis) continue;
    gedeckt += u - Math.max(o, bis);
    bis = u;
  }
  if (gedeckt < 0.4 * Math.max(1, band1 - band0)) return 0;
  return Math.min(rechts + 8, cam.screenW * 0.3);
}

// Hochformat: Unter der Statuszeile steht die Zielzeile (#hm-seite, "Ausbau 2/3", "Wählen") über die
// halbe Breite. Sie zaehlt zur oberen Leiste, sonst liegt die Einfahrt darunter.
function seiteOben(cam) {
  if (cam.screenW > cam.screenH) return 0;
  const canvas = document.getElementById('stage');
  const c = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0 };
  let unten = 0;
  const el = document.getElementById('hm-seite');
  if (!el || el.hidden) return 0;
  for (const k of el.querySelectorAll(':scope > *, :scope > * > *')) {
    const r = k.getBoundingClientRect();
    if (r.width < cam.screenW * 0.3 || r.height <= 0) continue;
    if (r.top - c.top > cam.screenH * 0.3) continue;
    unten = Math.max(unten, r.bottom - c.top + 4);
  }
  return Math.min(unten, cam.screenH * 0.3);
}

const vereinige = (a, b) => ({
  minX: Math.min(a.minX, b.minX), maxX: Math.max(a.maxX, b.maxX),
  minZ: Math.min(a.minZ, b.minZ), maxZ: Math.max(a.maxZ, b.maxZ),
});

// Noetige Bildbreite in Metern, damit das Rechteck in den freien Bereich passt
// (Schraegsicht 50 Grad: Tiefe erscheint um sin 50 verkuerzt).
function breiteFuer(r, cam) {
  const ins = cam.insets || { top: 0, bottom: 0 };
  const w = Math.max(1, cam.screenW - (cam.insetRight || 0) - (cam.insetLeft || 0));
  const h = Math.max(1, cam.screenH - ins.top - ins.bottom);
  return Math.max(r.maxX - r.minX, (r.maxZ - r.minZ) * Math.sin(50 * Math.PI / 180) * (w / h));
}

function raender(cam) {
  try { if (cam.insetsFn) { const [top, bottom] = cam.insetsFn(); cam.insets = { top, bottom }; } } catch (err) { /* alte Werte */ }
  try { cam.insetLeft = linkeSpalte(cam); } catch (err) { cam.insetLeft = 0; }
}

// Kern der Startansicht: die Liegeplaetze, die wirklich stehen (game.stege.gebaut(), mit dem Stegbild
// des Spiels). Solange die Stege der Stufe noch nicht gebaut sind (gleich nach dem Laden oder einem
// Aufstieg), die Plaetze der Stufe aus harbor.js.
// Ausreisser am Rand bleiben draussen: Gruppen hinter einer Luecke von mehr als 40 m, die zusammen
// hoechstens 15 % der Plaetze haben (die Grossschiffpier weit im Westen). Im Hochformat zusaetzlich
// die aeussersten 10 % je Richtung, am Handy quer nur von Nord nach Sued (eng: die Hoehe ist knapp),
// sonst waere der Hafen ab Stufe 5 nur ein schmaler Streifen.
function kern(game, stufe, hoch, eng) {
  let pts = null;
  try {
    const g = game.stege?.gebaut?.();
    if (g && Number(g.stufe) === Number(stufe) && g.plaetze?.size) {
      pts = [...g.plaetze].map((id) => game.stege.platz(id)).filter((p) => p && Number.isFinite(p.x + p.z));
    }
  } catch (err) { pts = null; }
  if (!pts?.length) return homeRect(stufe);
  const schnitt = (werte, quantil) => {
    const v = [...werte].sort((a, b) => a - b);
    const n = v.length;
    let lo = 0, hi = n - 1;
    const maxWeg = Math.floor(n * 0.15);
    for (let i = 1; i <= maxWeg; i++) if (v[i] - v[i - 1] > 40) lo = i;
    for (let i = n - 2; i >= n - 1 - maxWeg; i--) if (v[i + 1] - v[i] > 40) hi = i;
    if (quantil && n >= 20) {
      const k = Math.floor(n * 0.1);
      lo = Math.max(lo, k); hi = Math.min(hi, n - 1 - k);
    }
    return [v[lo], v[hi]];
  };
  let [x0, x1] = schnitt(pts.map((p) => p.x), hoch);
  // Hochformat ab rund 200 m Hafenbreite (Stufe 6 und mehr): das schmalste Stueck, in dem drei
  // Viertel der Plaetze liegen, sonst waeren die Boote nur Punkte. Der Rest ist eine Wischbewegung weit.
  // Kam mit der Stufe ein neuer Steg (Stufe 7: Steg E im Becken Ost), zeigt sie ihn und seine Nachbarn.
  if (hoch && x1 - x0 > 200) {
    const v = pts.map((p) => p.x).filter((x) => x >= x0 && x <= x1).sort((a, b) => a - b);
    let neu = null;
    try {
      const vorher = new Set(plaetzeInStufe(stufe - 1).map((p) => p.id));
      const nx = [...game.stege.gebaut().plaetze].filter((id) => !vorher.has(id))
        .map((id) => game.stege.platz(id)?.x).filter((x) => Number.isFinite(x) && x >= x0 && x <= x1);
      if (nx.length) neu = [Math.min(...nx), Math.max(...nx)];
    } catch (err) { neu = null; }
    // mit neuem Steg: der und seine Nachbarn, zusammen mindestens die Haelfte der Plaetze
    const k = Math.ceil(v.length * (neu ? 0.5 : 0.75)) - 1;
    let best = null;
    for (let i = 0; i + k < v.length; i++) {
      const a = neu ? Math.min(v[i], neu[0]) : v[i], b = neu ? Math.max(v[i + k], neu[1]) : v[i + k];
      if (!best || b - a < best[1] - best[0]) best = [a, b];
    }
    if (best) [x0, x1] = best;
  }
  const imFenster = pts.filter((p) => p.x >= x0 - 1 && p.x <= x1 + 1);
  const [z0, z1] = schnitt(imFenster.map((p) => p.z), eng);
  return { minX: x0 - 12, maxX: x1 + 12, minZ: z0 - 12, maxZ: z1 + 10 };
}

// Stufe 0 (features/anfang.js): Poller, Bollerwagen, Ruderboote und das Stegende eng im Bild, sonst
// waeren sie am Handy winzig.
function strandRect(game) {
  try {
    if (!game.anfang?.aktiv?.()) return null;
    const l = game.anfang.lage?.();
    if (!l) return null;
    const pts = [l.poller, l.wagen, ...(l.ruderboote || []), l.stegEnde].filter((p) => p && Number.isFinite(p.x + p.z));
    if (pts.length < 2) return null;
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
    // Hochformat enger (rund 18 m Breite statt 29 m, Welle-1-Fund cozy C2: Poller und Gast waren 20 px gross)
    const m = game.camera.screenH > game.camera.screenW ? 2 : 5;
    return { minX: Math.min(...xs) - m, maxX: Math.max(...xs) + m, minZ: Math.min(...zs) - 6, maxZ: Math.max(...zs) + 4 };
  } catch (err) { return null; }
}

function startRect(game, stufe) {
  const cam = game.camera;
  raender(cam);
  const strand = strandRect(game);
  if (strand) return polstern(cam, strand);
  const hoch = cam.screenH > cam.screenW;
  let r = kern(game, stufe, hoch, hoch || !!cam.handyQuer);
  const hafenBreite = r.maxX - r.minX;
  // Welche Extras dazukommen, haengt nur von Bildformat und Leisten ab, nicht von der Schilderspalte
  // links: die ist beim Laden (Ueberblick, Einstieg) zeitweise breiter, sonst sprang die Startansicht
  const fest = { ...cam, insetLeft: 0, insetRight: 0 };
  // Der Hafen soll gross im Bild sein: Extras kommen nur dazu, solange die Breite hoechstens
  // 1,5-mal so gross wird wie fuer die Liegeplaetze allein (mindestens 60 m).
  const grenze = Math.max(breiteFuer(r, fest) * 1.5, 60);
  // Wartebojen sind der Ort, von dem aus man Boote zuweist: Am PC und auf dem Tablet quer ist genug
  // Platz, dort duerfen sie die Ansicht bis aufs 2,5-Fache verbreitern (Stufe 3 Nehrung: Bojen am Seegatt).
  // Am Handy und im Hochformat zeigen Randzeiger auf Boote ausserhalb, dort bleibt es beim 1,5-Fachen.
  const grenzeBoje = !hoch && !cam.handyQuer ? Math.max(breiteFuer(r, fest) * 2.5, 60) : grenze;
  const mx = (r.minX + r.maxX) / 2;
  const mz = (r.minZ + r.maxZ) / 2;
  // Handy quer: Hoehe ist knapp. Bauplaetze an Land duerfen den Ausschnitt nur ein Stueck nach
  // Sueden ziehen, sonst zeigt die Startansicht vor allem Felder und der Hafen rutscht nach oben.
  const quer = !!cam.handyQuer;
  const suedGrenze = r.maxZ + Math.max(15, 0.2 * (r.maxZ - r.minZ));
  const abstand = (e) => Math.hypot((e.minX + e.maxX) / 2 - mx, (e.minZ + e.maxZ) / 2 - mz);
  for (const e0 of extras(game, stufe).sort((a, b) => abstand(a) - abstand(b))) {
    if (quer && e0.minZ >= suedGrenze) continue;
    const e = quer ? { ...e0, maxZ: Math.min(e0.maxZ, suedGrenze) } : e0;
    const neu = vereinige(r, e);
    if (breiteFuer(neu, fest) <= (e0.boje ? grenzeBoje : grenze)) r = neu;
  }
  // Ufer links und rechts der Stege (game.gelaende.startRect, Gelaende-Thread): zeigt, an welcher
  // Kueste der Hafen liegt. In Stufe 1 und 2 ist der Hafen klein, dort zeigt die Startansicht mehr
  // von der Kueste (Landzungen, Fluss, Kliff, beim Inselhafen das Wasser hinter dem Ort), hoechstens
  // so viel, dass sie 3,2-mal (Stufe 1 am PC und Tablet quer, am Handy 2,2-mal) bzw. 1,6-mal (Stufe 2)
// so breit wird wie fuer die Liegeplaetze.
  // Ab Stufe 3 fuellt der Hafen das Bild selbst: nur noch ein Fuenftel der Hafenbreite je Seite.
  try {
    const u = game.gelaende?.startRect?.(stufe);
    if (u && Number.isFinite(u.minX + u.maxX + u.minZ + u.maxZ)) {
      const cx = (r.minX + r.maxX) / 2;
      const f = stufe <= 1 ? (quer ? 0.7 : hoch ? 1.1 : 2) : stufe === 2 ? (quer ? 0.4 : 0.6) : 0.2;
      const breit = vereinige(r, {
        minX: Math.max(u.minX, cx - (0.5 + f) * hafenBreite), maxX: Math.min(u.maxX, cx + (0.5 + f) * hafenBreite),
        // nur zur Seite: nach Sueden kaemen Baeume dicht vor die Kamera, nach Norden nur Wasser
        minZ: r.minZ, maxZ: r.maxZ,
      });
      const uferGrenze = Math.max(grenze, breiteFuer(r, fest) * (stufe <= 1 ? (hoch || quer ? 2.2 : 3.2) : stufe === 2 ? 1.6 : 1));
      r = breiteFuer(breit, fest) <= uferGrenze ? breit : mitteBis(r, breit, uferGrenze, fest);
      // Inselhafen und Sund (nur Gelaende mit Wasser hinter dem Ort): in Stufe 1 und 2 bis dahin
      if (stufe <= 2 && u.maxZ > r.maxZ + 20 && game.gelaende?.aktuell?.()?.nr === 10) {
        const tief = { ...r, maxZ: u.maxZ };
        if (breiteFuer(tief, fest) <= uferGrenze) r = tief;
      }
    }
  } catch (err) { console.warn('Ufer für die Startansicht nicht lesbar', err); }
  return polstern(cam, r);
}

// Von r aus in Richtung des groesseren Rechtecks ziel wachsen, nur so weit, wie die Breite grenze erlaubt
function mitteBis(r, ziel, grenze, cam) {
  let lo = 0, hi = 1;
  const bei = (t) => ({
    minX: r.minX + (ziel.minX - r.minX) * t, maxX: r.maxX + (ziel.maxX - r.maxX) * t,
    minZ: r.minZ + (ziel.minZ - r.minZ) * t, maxZ: r.maxZ + (ziel.maxZ - r.maxZ) * t,
  });
  for (let i = 0; i < 20; i++) {
    const t = (lo + hi) / 2;
    if (breiteFuer(bei(t), cam) <= grenze) lo = t; else hi = t;
  }
  return bei(lo);
}

// Bleibt Tiefe uebrig (Hochformat), kommt der Ueberschuss je zur Haelfte nach Norden (Wasser,
// Einfahrt, ankommende Boote) und nach Sueden (Ort): Der Hafen liegt mittig im freien Bereich,
// nicht mehr am unteren Rand unter Meldung und Zeitsteuerung (W2-13). Am Handy quer zu 88 % nach
// Norden: das Ufer liegt nah vor der Kamera und waechst in der Schraegsicht stark an.
function polstern(cam, r) {
  const ins = cam.insets || { top: 0, bottom: 0 };
  const w = Math.max(1, cam.screenW - (cam.insetRight || 0) - (cam.insetLeft || 0));
  const h = Math.max(1, cam.screenH - ins.top - ins.bottom);
  const sichtbar = breiteFuer(r, cam) / Math.sin(50 * Math.PI / 180) * (h / w);
  const rest = sichtbar - (r.maxZ - r.minZ);
  const sued = cam.handyQuer ? 0.12 : 0.5;
  return rest > 0 ? { ...r, minZ: r.minZ - rest * (1 - sued), maxZ: r.maxZ + rest * sued } : r;
}

// Ueberblick beim Laden: Die Kamera zeigt zuerst die ganze Gelaendeform
// (game.gelaende.blickRect(): Hafen, Einfahrt, Landmarken) und faehrt dann weich auf die
// Startansicht. Tippen, Ziehen, Mausrad oder eine Taste beenden den Flug sofort: Nach kurzem
// Tippen springt die Kamera auf die Startansicht, sonst bleibt sie, wo der Spieler sie hinzieht.
// Waehrend des Flugs traegt body die Klasse hm-ueberblick, am Ende meldet game 'ueberblick:ende' { abgebrochen }.
// Nicht in Tests (navigator.webdriver) und nicht in der Pixel-Fassung, ausser mit ?ueberblick=1;
// ?ueberblick=0 schaltet ihn ab. Der Knopf "Uebersicht" fliegt nie.
// Fuer Tests: ?ueberblickhalten=30 haelt den Ueberblick 30 s, bevor der Flug beginnt.
const UEBERBLICK = { halten: 2.5, flug: 1.5 };   // Sekunden

// Hat der Spieler die Kamera seit der letzten Startansicht selbst bewegt? Solange nicht, folgt die
// Startansicht der Stufe, die erst nach dem Laden feststeht (Spielstand, Testmodus ?stufe=n).
let kameraFrei = true;
const imFenster = (ev) => !!ev?.target?.closest?.('.hm-save-backdrop, [aria-modal="true"]');

function ueberblick(game) {
  const cam = game.camera;
  const wahl = new URLSearchParams(location.search).get('ueberblick');
  if (wahl === '0') return;
  if (wahl !== '1' && (navigator.webdriver || /\/pixel\//.test(location.pathname))) return;
  const halten = Number(new URLSearchParams(location.search).get('ueberblickhalten'));
  if (Number.isFinite(halten) && halten > 0 && halten <= 120) UEBERBLICK.halten = halten;
  let blick = null;
  // Hochkant zeigt ein 420 m breiter Rahmen nur einen duennen Streifen: dann nur Einfahrt, Molen
  // und die naechsten Landmarken, hoechstens 200 m breit (Absprache Gelaende-Thread)
  const hoch = cam.screenH > cam.screenW;
  try { blick = game.gelaende?.blickRect?.(hoch ? { maxBreiteM: 200 } : undefined); } catch (err) { console.warn('Blick auf die Gelaendeform nicht lesbar', err); }
  if (!blick || !Number.isFinite(blick.minX + blick.maxX + blick.minZ + blick.maxZ)) return;

  // Beide Enden mit derselben Einpassung wie die Startansicht (Leisten, Schilderspalte, Schraegsicht)
  const lage = () => ({ x: cam.target.x, z: cam.target.z, w: cam.viewWidth });
  cam.reset();
  let ende = lage();   // vorlaeufig; die Stufe eines geladenen Spiels steht evtl. erst spaeter fest
  const home = cam.home;
  cam.setHomeRect(() => { raender(cam); return polstern(cam, { ...blick }); });
  cam.reset();
  const start = lage();
  cam.home = home;
  if (Math.abs(start.w - ende.w) < 1 && Math.hypot(start.x - ende.x, start.z - ende.z) < 1) { cam.reset(); return; }
  // Ein Startfenster ("Willkommen zurueck", Speicherplaetze) verdeckt das Bild: so lange halten,
  // der Flug beginnt erst, wenn es zu ist. Klicks und Tasten darin brechen nichts ab.
  const fenster = () => [...document.querySelectorAll('.hm-save-backdrop, [aria-modal="true"]')]
    .some((el) => !el.hidden && el.getClientRects().length > 0);   // versteckte Dialoge (Aufstieg) zaehlen nicht

  // _apply sofort, damit kein Bild mit altem Ausschnitt entsteht (mit PR 137 macht update() das ohnehin)
  const setze = (x, z, w) => { cam.target.x = x; cam.target.z = z; cam.viewWidth = w; cam._apply?.(); };
  setze(start.x, start.z, start.w);
  document.body.classList.add('hm-ueberblick');
  let t0 = performance.now();
  let laeuft = true;
  let fliegt = false;
  const ereignisse = ['pointerdown', 'wheel', 'keydown'];
  let tipp = null;
  const ab = (ev) => {
    if (fenster()) return;
    if (ev?.type === 'pointerdown') {
      tipp = { x: ev.clientX, y: ev.clientY, t: performance.now() };
      ev.hmUeberblickEnde = true;   // core/input.js: kein Tipp auf das, was danach darunter liegt
    }
    fertig(true);
  };
  // Kurzes Tippen ohne Ziehen heisst "weiter": dann gleich auf die Startansicht. Wer zieht,
  // zoomt oder dreht, behaelt seinen Ausschnitt.
  const los = (ev) => {
    window.removeEventListener('pointerup', los, true);
    if (tipp && performance.now() - tipp.t < 300 && Math.hypot(ev.clientX - tipp.x, ev.clientY - tipp.y) < 10) { cam.reset(); kameraFrei = true; }
  };
  window.addEventListener('pointerup', los, true);
  const groesse = () => { if (laeuft) { fertig(true); cam.reset(); } };
  ereignisse.forEach((e) => window.addEventListener(e, ab, { capture: true, passive: true }));
  window.addEventListener('resize', groesse);
  const aus = game.on('kamera:ausrichten', ab);   // Neigen oder Drehen per Knopf (Kamera-Thread)

  function fertig(abgebrochen) {
    if (!laeuft) return;
    laeuft = false;
    ereignisse.forEach((e) => window.removeEventListener(e, ab, { capture: true }));
    window.removeEventListener('resize', groesse);
    aus();
    if (!abgebrochen) window.removeEventListener('pointerup', los, true);
    document.body.classList.remove('hm-ueberblick');
    game.emit('ueberblick:ende', { abgebrochen });
  }

  function schritt(jetzt) {
    if (!laeuft) return;
    if (fenster()) { t0 = jetzt; requestAnimationFrame(schritt); return; }
    if (!fliegt && (jetzt - t0) / 1000 >= UEBERBLICK.halten) {
      // Ziel erst jetzt festlegen: Stufe und Plaetze des geladenen Spiels stehen fest
      fliegt = true;
      cam.reset();
      ende = lage();
    }
    const s = Math.min(1, Math.max(0, ((jetzt - t0) / 1000 - UEBERBLICK.halten) / UEBERBLICK.flug));
    const e = s * s * (3 - 2 * s);   // weich an- und auslaufen
    // Breite geometrisch, damit das Hineinzoomen gleichmaessig wirkt
    setze(start.x + (ende.x - start.x) * e, start.z + (ende.z - start.z) * e, start.w * Math.pow(ende.w / start.w, e));
    if (s >= 1) { cam.reset(); fertig(false); return; }
    requestAnimationFrame(schritt);
  }
  requestAnimationFrame(schritt);
}

function boot() {
  const canvas = document.getElementById('stage');
  const game = createGame({
    canvas,
    bounds: WORLD,
    // Startansicht: Stufe 1, Steg A am Suedufer des Sees
    // Liegeplaetze der Stufe 1 aus harbor.js plus Rand, dazu die Wartebojen davor
    home: { rect: homeRect(1) },
  });
  window.hafenmeister = game;   // zum Ausprobieren in der Browser-Konsole

  game.placeholder = addPlaceholderWorld(game, WORLD);
  initInput(game);

  // Knopf "Übersicht" zeigt den ganzen Hafen der aktuellen Stufe samt Bojen und Bauplaetzen
  let stufe = 1;
  game.on('stufe', (n) => { const v = Number(typeof n === 'object' ? n?.stufe : n); if (v >= 1) stufe = v; });
  // Die Stufe der Spielregeln gilt vor dem Ereignis (geladener Spielstand, Testmodus)
  const aktuelleStufe = () => { const v = Number(game.sim?.state?.stage); return v >= 1 ? v : stufe; };
  game.camera.setHomeRect(() => startRect(game, aktuelleStufe()));
  // Hochformat: die Zielzeile unter der Statuszeile zaehlt zur oberen Leiste (seiteOben)
  const basisInsets = game.camera.insetsFn;
  if (typeof basisInsets === 'function') {
    game.camera.insetsFn = () => { const [t, b] = basisInsets(); return [Math.max(t, seiteOben(game.camera)), b]; };
  }
  for (const e of ['pointerdown', 'wheel', 'keydown']) {
    window.addEventListener(e, (ev) => { if (!imFenster(ev)) kameraFrei = false; }, { capture: true, passive: true });
  }
  let zuletzt = null;
  game.on('stufe', () => {
    const v = aktuelleStufe();
    if (v === zuletzt) return;
    zuletzt = v;
    if (kameraFrei && !document.body.classList.contains('hm-ueberblick')) game.camera.reset();
  });
  // Die Startansicht rechnet mit den Stegen, die wirklich stehen. Die einer neuen Stufe baut
  // render/stege.js erst nach dem Ereignis 'stufe', und ein neues Spiel tauscht die Stege gleich nach
  // dem Laden noch einmal: Steht die Kamera dann noch unbewegt in der Startansicht, passt sie neu ein.
  let stegSig = null;
  game.on('stege', () => {
    const sig = game.stege?.gebaut?.()?.sig;
    if (sig === stegSig) return;
    stegSig = sig;
    if (document.body.classList.contains('hm-ueberblick')) return;
    if (game.camera.istStart?.()) game.camera.reset();
  });

  document.getElementById('btn-overview').addEventListener('click', () => { game.camera.reset(); kameraFrei = true; });
  const pauseBtn = document.getElementById('btn-pause');
  pauseBtn.addEventListener('click', () => game.setPaused(!game.paused));
  // Beschriftung nur für Bildschirmleser und Maus-Hinweis: das Symbol zeichnet ui/oberflaeche.js
  game.on('pause', (p) => { pauseBtn.setAttribute('aria-label', p ? 'Weiter' : 'Pause'); pauseBtn.title = p ? 'Weiter (Leertaste)' : 'Pause (Leertaste)'; });

  game.on('tap', ({ world }) => {
    if (world) console.debug('Tipp bei', world.x.toFixed(1), world.z.toFixed(1));
  });

  return game;
}

try {
  const game = boot();
  // Pixelschrift vor den Modulen laden: sie zeichnen Zahlen auch in Canvas (Münzen, Beträge), die
  // sonst einmal in der Systemschrift entstehen und so bleiben. Höchstens 2,5 s warten (offline, alter Browser).
  await Promise.race([
    Promise.all(['400', '600', '700'].map((w) => document.fonts?.load?.(`${w} 16px "Pixelify Sans"`, 'Tag 0123456789 €'))),
    new Promise((r) => setTimeout(r, 2500)),
  ]).catch(() => {});
  await loadModules(game);
  // Erst jetzt stehen Stege, Bauplaetze und die geladene Stufe fest
  game.camera.reset();
  document.getElementById('boot').classList.add('done');
  try { ueberblick(game); } catch (err) { console.warn('Ueberblick beim Start fehlgeschlagen', err); game.camera.reset(); }
} catch (err) {
  const el = document.getElementById('boot');
  el.classList.add('error');
  el.textContent = 'Das Spiel konnte nicht starten. Dein Browser unterstützt vermutlich kein WebGL.';
  console.error(err);
}
