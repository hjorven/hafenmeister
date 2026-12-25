// Landschaft gesamt: Gelände, Wasser, Licht und Wartebereich in einem Objekt.
// Ohne Bezug zum Spielobjekt, damit es auch in Tests und Demos allein läuft.
import * as THREE from 'three';
import { region as regionNach, REGION_STANDARD } from './regionen.js';
import { gelaendeAbfrage, warteplaetze, wegeNetz } from './gelaende.js';
import { festePunkteWelt, karteRaster, bauflaechen } from './karte.js';
import { gelaendeSchritte, QUALITAET } from './terrain.js';
import { erzeugeWasser, tiefentexturSchritte, FERN } from './wasser.js';
import { lauf, arbeite } from './schritte.js';
import { erzeugeTageslicht } from './tageslicht.js';
import { setzeBild, aktuellesBild, setzeFreiQuellen } from './vielfalt.js';
import { bojenfeldRegion, bojenfeldWelt } from './bojenfeld-lage.js';
import { ECONOMY } from '../../data/economy.js';
import { bildStufe } from '../../data/stufen-grenzen.js';

// Qualitätsstufe nach Gerät: liegt seit P103 bei den Grafik-Stufen (ohne Three.js, auch in Node-Tests nutzbar)
export { autoQualitaet } from '../grafik-stufen.js';

function baueWartebereich(stufe, region) {
  const gruppe = new THREE.Group();
  gruppe.name = 'wartebereich';
  const { bojen, ankerbereiche, ankerplaetze } = warteplaetze(stufe, region);
  // Markierungen des Ankerfelds kennen kein Licht (MeshBasicMaterial): sie bekommen die Lichtfarbe und werden
  // nachts zur schwachen Linie, statt als helle Scheibe auf dem dunklen Meer zu leuchten (W2-32, welt B2)
  const markierungen = [];
  const markierung = (mat) => { markierungen.push({ mat, deckkraft: mat.opacity }); return mat; };
  const mBoje = new THREE.MeshLambertMaterial({ color: '#f6c445', flatShading: true });
  const mTopp = new THREE.MeshLambertMaterial({ color: '#f4f1ea', flatShading: true });
  // Gut sichtbare Warteboje: gelbe Kugel mit weißem Toppzeichen, etwas größer als echt
  const kugel = new THREE.SphereGeometry(0.95, 10, 7);
  const topp = new THREE.CylinderGeometry(0.12, 0.5, 0.9, 6).translate(0, 1.2, 0);
  for (const b of bojen) {
    const boje = new THREE.Group();
    boje.name = `warteboje-${b.id}`;
    const k = new THREE.Mesh(kugel, mBoje);
    const t = new THREE.Mesh(topp, mTopp);
    // Größere, unsichtbare Trefferfläche, damit man sie auch am Handy gut trifft
    const treffer = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 1.5, 8), new THREE.MeshBasicMaterial({ visible: false }));
    boje.add(k, t, treffer);
    boje.position.set(b.x, 0, b.z);
    boje.userData.pick = { type: 'waitbuoy', id: b.id, groesse: b.groesse };
    boje.userData.phase = Math.random() * 6.28;
    gruppe.add(boje);
  }
  for (const a of ankerbereiche) {
    // Gestrichelter Kreis auf dem Wasser und eine ganz leichte Fläche
    const n = Math.round(a.radiusM * 0.9);
    const strich = new THREE.BoxGeometry(1.0, 0.05, 0.22);
    const ring = new THREE.InstancedMesh(strich, markierung(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 })), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const w = (i / n) * Math.PI * 2;
      p.set(a.x + Math.cos(w) * a.radiusM, 0.04, a.z + Math.sin(w) * a.radiusM);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -w + Math.PI / 2);
      ring.setMatrixAt(i, m.compose(p, q, s));
    }
    ring.name = `ankerbereich-${a.id}`;
    const flaeche = new THREE.Mesh(
      new THREE.CircleGeometry(a.radiusM, 32).rotateX(-Math.PI / 2),
      markierung(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.06, depthWrite: false })),
    );
    flaeche.position.set(a.x, 0.03, a.z);
    flaeche.name = `ankerflaeche-${a.id}`;
    flaeche.userData.pick = { type: 'anchorage', id: a.id, groesse: a.groesse };
    gruppe.add(flaeche, ring);
  }
  // Jeder feste Ankerplatz als kleiner heller Punkt, damit man sieht, wie viele Boote das Feld fasst
  if (ankerplaetze.length) {
    const punkt = new THREE.CircleGeometry(0.9, 10).rotateX(-Math.PI / 2);
    const marken = new THREE.InstancedMesh(punkt, markierung(new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false })), ankerplaetze.length);
    const m = new THREE.Matrix4();
    ankerplaetze.forEach((a, i) => marken.setMatrixAt(i, m.makeTranslation(a.x, 0.05, a.z)));
    marken.name = 'ankerplaetze';
    gruppe.add(marken);
  }
  /** Lichtfarbe und Dunkelheit (tageslicht.js zustand) auf die Markierungen legen. */
  function licht(tint, nacht) {
    for (const { mat, deckkraft } of markierungen) {
      mat.color.copy(tint);
      mat.opacity = deckkraft * (1 - 0.45 * Math.min(1, Math.max(0, nacht)));
    }
  }
  return { gruppe, daten: { bojen, ankerbereiche, ankerplaetze }, licht };
}

function entsorgeGruppe(g) {
  g.traverse((o) => {
    o.geometry?.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose());
  });
}

/**
 * Erzeugt die ganze Landschaft und hängt sie an die Szene.
 * @param {THREE.Scene} szene
 * @param {{region?: string, stufe?: number, qualitaet?: 'hoch'|'mittel'|'niedrig'}} optionen
 */
export function erzeugeLandschaft(szene, { region = REGION_STANDARD, stufe = 1, qualitaet = 'mittel', bild = 0, jahreszeit = null } = {}) {
  setzeBild(bild);
  // Bauflächen der Grundform bleiben eben und frei (Services und Anlagen liest vielfalt.js selbst)
  setzeFreiQuellen({ polygone: (st) => bauflaechen(st).map((f) => f.poly) });
  let aktJahreszeit = jahreszeit;
  let q = QUALITAET[qualitaet] ? qualitaet : 'mittel';
  const gruppe = new THREE.Group();
  gruppe.name = 'landschaft';
  szene.add(gruppe);

  const licht = erzeugeTageslicht(szene, { schatten: QUALITAET[q].schatten });
  let reg = regionNach(region);
  let regionName = region;
  bojenfeldRegion(reg);   // Lage des Bojenfelds (P36) für die Region des Spiels
  const wasser = erzeugeWasser(reg);
  gruppe.add(wasser.mesh);

  let gelaende = null, warte = null, abfrage = null, wege = [], aktStufe = stufe, pegel = 0;
  let punkte = null, raster = null;
  const beiNeubau = [];
  const beiTausch = [];
  const beimStart = [];
  // Verteilter Neubau (W2-36, Welle 1 leistung B5): Daten (Höhen, Wege, Wartebojen) gelten sofort, das Bild
  // (Geländenetze, Bewuchs, Tiefenkarte des Wassers) entsteht in Schritten über mehrere Bilder. Bis es fertig
  // ist, bleibt das alte Gelände sichtbar; dann wird in einem Bild getauscht.
  let job = null;            // { gen, halter, grund, t0, arbeitMs }
  let warten = [];           // Zusagen aus fertig()

  function datenNeu() {
    if (warte) { gruppe.remove(warte.gruppe); entsorgeGruppe(warte.gruppe); }
    warte = baueWartebereich(aktStufe, reg);
    warte.licht(licht.zustand.tint, licht.zustand.nacht);
    warte.gruppe.position.y = pegel;
    gruppe.add(warte.gruppe);
    abfrage = gelaendeAbfrage(aktStufe, reg);
    wege = wegeNetz(aktStufe, reg);
    punkte = festePunkteWelt(aktStufe);
    raster = null;
  }

  // Bildteil als Generator: Geländenetze, dann beide Tiefenkarten. Gibt die fertigen Teile zurück.
  function* bildSchritte(halter) {
    const g = yield* gelaendeSchritte(reg, aktStufe, q, { tiefsterPegel: -(reg.gelaende.gezeiten || 0) }, halter);
    const tiefe = yield* tiefentexturSchritte(reg, aktStufe, QUALITAET[q].tiefeRaster);
    halter.tiefe = tiefe;
    yield;
    const fern = yield* tiefentexturSchritte(reg, aktStufe, 16, FERN);
    halter.fern = fern;
    return { g, tiefe, fern };
  }

  function abbrechen() {
    if (!job) return;
    const h = job.halter;
    if (h.gruppe) entsorgeGruppe(h.gruppe);
    h.tiefe?.dispose();
    h.fern?.dispose();
    job = null;
  }

  function tauschen(teile, grund) {
    for (const f of beiTausch) { try { f({ grund, stufe: aktStufe, region: regionName }); } catch (err) { console.warn(err); } }
    if (gelaende) { gruppe.remove(gelaende.gruppe); gelaende.entsorge(); }
    gelaende = teile.g;
    gruppe.add(gelaende.gruppe);
    wasser.setzeRegion(reg);
    wasser.setzeTiefe(teile.tiefe);
    wasser.setzeTiefeFern(teile.fern);
    const z = licht.zustand;
    gelaende.aktualisiereSchatten(z.schattenRichtung, z.schattenLaenge, z.nacht);
    if (aktJahreszeit) gelaende.setzeJahreszeit(aktJahreszeit);
  }

  /**
   * Neubau. grund: 'start' | 'stufe' | 'region' | 'qualitaet' | 'bild'. sofort: alles in diesem Aufruf
   * (Start und anderes Geländebild laufen unter dem Ladebild, dort zählt nur die Gesamtzeit).
   */
  function baue(grund = 'start', { sofort = !api.verteilt || grund === 'start' || grund === 'bild' } = {}) {
    const t0 = performance.now();
    abbrechen();
    if (grund !== 'qualitaet') datenNeu();
    const halter = {};
    const gen = bildSchritte(halter);
    if (sofort) {
      tauschen(lauf(gen), grund);
      api.bauzeitMs = Math.round(performance.now() - t0);
      api.blockiertMs = api.bauzeitMs;
      meldeNeubau();
      erfuellen();
      return;
    }
    job = { gen, halter, grund, t0, arbeitMs: 0, stuecke: 0, groessterMs: 0 };
    planen();
    for (const f of beimStart) { try { f({ grund, stufe: aktStufe, region: regionName }); } catch (err) { console.warn(err); } }
    // Daten gelten schon: Fahrwege, Menschen und Anlagen rechnen gleich neu (wie bisher nach dem Neubau)
    if (grund !== 'qualitaet') meldeNeubau();
  }

  // Eigener kurzer Takt nur während eines Neubaus: kleine Arbeitsstücke zwischen den Bildern, unabhängig
  // davon, wie oft das Spiel gerade zeichnet (in der Pause und bei offenen Fenstern zeichnet es seltener).
  let geplant = false;
  function planen() {
    if (geplant || !job) return;
    geplant = true;
    setTimeout(() => {
      geplant = false;
      if (job?.teile && !job.bereit) return;   // wartet auf vorbereiten(), das baut danach selbst fertig
      weiterBauen(budgetJetzt());
      planen();
    }, 0);
  }

  // Rechenzeit je Stück: budgetMs, nach einer Sekunde wachsend (je weitere Sekunde +8 ms), damit der Neubau
  // auch auf langsamen Geräten in wenigen Sekunden steht statt sich endlos hinzuziehen
  function budgetJetzt() {
    const lang = job ? Math.max(0, performance.now() - job.t0 - 1000) : 0;
    return api.budgetMs + lang * 0.008;
  }

  function meldeNeubau() {
    for (const f of beiNeubau) { try { f({ stufe: aktStufe, region: regionName }); } catch (err) { console.warn(err); } }
  }

  function erfuellen() {
    const w = warten;
    warten = [];
    for (const f of w) f();
  }

  /** Ein Stück am laufenden Neubau weiterarbeiten (jedes Bild aus aktualisiere). zwingen: ohne Warten fertig. */
  function weiterBauen(budget, zwingen = false) {
    if (!job) return;
    if (!job.teile) {
      const t = performance.now();
      const r = arbeite(job.gen, budget);
      const ms = performance.now() - t;
      job.arbeitMs += ms;
      job.stuecke++;
      job.groessterMs = Math.max(job.groessterMs, ms);
      if (!r.fertig) return;
      job.teile = r.wert;
      // Shader des neuen Geländes vorab übersetzen lassen (gelaende-wechsel.js), dann tauschen
      if (api.vorbereiten && !zwingen) {
        const j = job;
        j.bereit = false;
        Promise.resolve().then(() => api.vorbereiten(j.teile.g.gruppe)).catch(() => {}).then(() => { j.bereit = true; if (job === j) weiterBauen(0); });
      } else job.bereit = true;
    }
    if (!job.bereit && !zwingen) return;
    const j = job;
    job = null;
    tauschen(j.teile, j.grund);
    // Andere Grafik ändert nur das Bild: Zuhörer erst jetzt (Nahbild, Deko auf dem neuen Netz)
    if (j.grund === 'qualitaet') meldeNeubau();
    api.bauzeitMs = Math.round(j.arbeitMs);
    api.blockiertMs = Math.round(j.groessterMs);
    api.letzterNeubau = { grund: j.grund, arbeitMs: Math.round(j.arbeitMs), stuecke: j.stuecke, groessterMs: Math.round(j.groessterMs), dauerMs: Math.round(performance.now() - j.t0) };
    erfuellen();
  }

  licht.beiAenderung((z) => {
    wasser.setzeLicht(z.tint, z.nacht);
    wasser.setzeWind(z.wetter.wind);
    warte?.licht(z.tint, z.nacht);
    gelaende?.aktualisiereSchatten(z.schattenRichtung, z.schattenLaenge, z.nacht);
  });

  const api = {
    gruppe,
    licht,
    wasser,
    /** Dauer des letzten Neubaus (reine Rechenzeit in ms) und längstes Stück am Stück (W2-36). */
    bauzeitMs: 0,
    blockiertMs: 0,
    /** Letzter verteilter Neubau: { grund, arbeitMs, stuecke, groessterMs, dauerMs }. */
    letzterNeubau: null,
    /** Neubau über mehrere Bilder verteilen (im Browser an; ohne Bildschleife, z. B. in Node, sofort). */
    verteilt: typeof document !== 'undefined',
    /** Rechenzeit je Bild für den Neubau in ms (gelaende-wechsel.js hebt sie unter dem Nebel an). */
    budgetMs: 8,
    /** Läuft gerade ein verteilter Neubau? Dann { grund, anteil } (anteil grob 0..1), sonst null. */
    get neubau() { return job ? { grund: job.grund } : null; },
    /** Zusage, die erfüllt ist, sobald kein Neubau mehr läuft (das neue Gelände ist zu sehen). */
    fertig() { return job ? new Promise((r) => warten.push(r)) : Promise.resolve(); },
    /** Laufenden Neubau sofort zu Ende bauen (Tests, Fotos). */
    fertigBauen() { if (job) weiterBauen(Infinity, true); },
    /** Optional (gelaende-wechsel.js): fn(gruppe) => Promise, läuft vor dem Tausch (Shader übersetzen). */
    vorbereiten: null,
    /** f({ grund, stufe, region }) direkt bevor das neue Gelände das alte ersetzt (altes Bild noch auf dem Schirm). */
    beiTausch(f) { beiTausch.push(f); },
    /** f({ grund, stufe, region }) wenn ein verteilter Neubau beginnt. */
    beimNeubauStart(f) { beimStart.push(f); },
    get stufe() { return aktStufe; },
    get region() { return regionName; },
    get qualitaet() { return q; },
    get pegel() { return pegel; },
    /** Geländebild dieses Spiels: { nr, kueste, dorf, ... } (vielfalt.js). */
    get bild() { return aktuellesBild(); },
    get jahreszeit() { return aktJahreszeit; },
    /** Geländenetz des Kerns (Nahbild setzt Gras, Blumen und Steine darauf, P102). */
    get kernNetz() { return gelaende?.kernNetz ?? null; },
    /** Anderes Geländebild (z. B. neues Spiel): baut das Land neu. */
    setzeBild(nr) {
      const alt = aktuellesBild().nr;
      if (setzeBild(nr).nr !== alt) baue('bild');
    },
    /** Felder, Wiesen und Laub umfärben: 'fruehling' | 'sommer' | 'herbst' | 'winter'. Kein Neubau. */
    setzeJahreszeit(j) {
      if (!j || j === aktJahreszeit) return;
      aktJahreszeit = j;
      gelaende?.setzeJahreszeit(j);
    },
    /** Begehbare Wege an Land (Straße, Zugänge, Promenade, Kai, Molenwege) in Weltmetern. */
    get wege() { return wege; },
    /** Wartebojen und Ankerbereiche der aktuellen Stufe in Weltmetern. */
    get warteplaetze() { return warte.daten; },
    /** Bojenfeld (P36): Lage aller möglichen Muringbojen in Weltmetern [{ id, px, py, x, z }], vor abStufe []. */
    get bojenfeld() { return aktStufe >= (ECONOMY.bojenfeld?.abStufe ?? 2) ? bojenfeldWelt(reg) : []; },
    /** Bodenhöhe in Metern (unter Wasser negativ, bezogen auf mittleren Wasserstand). */
    /** Feste Punkte der aktuellen Stufe in Weltmetern: engpass, einfahrt, fahrwasser, molenkoepfe, bauflaechen (karte.js). */
    get punkte() { return punkte; },
    /** Raster der Karte (tiefe, art, ufer) der aktuellen Stufe, beim ersten Aufruf gerechnet (etwa 0,25 s). */
    karte() { return (raster ??= karteRaster(aktStufe, reg)); },
    /** Abstand zur Uferlinie in Metern: positiv an Land, negativ im Wasser (Raster 1,24 m). */
    uferAbstand: (x, z) => api.karte().beiWelt(x, z).uferM,
    /** Ruft f({ stufe, region }) nach jedem Neubau (Stufe oder Region) auf. */
    beiNeubau(f) { beiNeubau.push(f); },
    hoeheBei: (x, z) => abfrage.hoeheBei(x, z),
    /** Wassertiefe in Metern beim aktuellen Pegel (0 an Land oder trockengefallen). */
    tiefeBei: (x, z) => Math.max(0, abfrage.tiefeBei(x, z) + pegel),
    /** Wassertiefe bei Niedrigwasser (Nordsee: tiefster Pegel, Ostsee wie tiefeBei ohne Pegel). Für Wege,
     *  die länger gelten als ein Augenblick (Fahrwasserkarte, Seewege): sonst fuhren Boote, deren Weg bei
     *  Flut geplant war, bei Ebbe über trockenes Watt (Prüfwelle 29.11.2026). */
    tiefeNiedrig: (x, z) => Math.max(0, abfrage.tiefeBei(x, z) - (reg.gelaende?.gezeiten || 0)),
    istWasser: (x, z) => abfrage.hoeheBei(x, z) < pegel,
    /** Andere Qualitätsstufe ('hoch' | 'mittel' | 'niedrig', P103 Grafik-Stufen): baut das Land neu, Schatten mit. */
    setzeQualitaet(neu) {
      if (!QUALITAET[neu] || neu === q) return false;
      q = neu;
      licht.setzeSchatten(QUALITAET[q].schatten);
      baue('qualitaet');
      return true;
    },
    setzeStufe(n) {
      n = bildStufe(n);   // Stufe 6: wie 5, dazu die Liegewanne an der Grossschiffspier
      if (n === aktStufe) return;
      aktStufe = n;
      baue('stufe');
    },
    setzeRegion(name) {
      if (name === regionName) return;
      regionName = name;
      reg = regionNach(name);
      bojenfeldRegion(reg);
      baue('region');
    },
    setzePegel(m) {
      pegel = m;
      wasser.setzePegel(m);
      if (warte) warte.gruppe.position.y = m;
    },
    setzeUhrzeit: (h) => licht.setzeUhrzeit(h),
    setzeWetter: (w) => licht.setzeWetter(w),
    /** Jedes Bild aufrufen. dt in Sekunden (echte Zeit, damit das Wasser auch in der Pause lebt). */
    aktualisiere(dt, zeit) {
      if (job && !job.teile) weiterBauen(budgetJetzt());   // dazu ein Stück je Bild (Takt oben füllt die Pausen)
      wasser.aktualisiere(dt);
      gelaende?.aktualisiereFeuer(zeit, licht.zustand.nacht ?? 0);
      gelaende?.aktualisiere(dt);
      if (warte) {
        for (const b of warte.gruppe.children) {
          if (b.userData.pick?.type !== 'waitbuoy') continue;
          b.position.y = Math.sin(zeit * 1.6 + b.userData.phase) * 0.06;
          b.rotation.z = Math.sin(zeit * 1.1 + b.userData.phase) * 0.08;
        }
      }
    },
    entsorge() {
      abbrechen();
      gelaende?.entsorge();
      wasser.entsorge();
      licht.entsorge();
      szene.remove(gruppe);
    },
  };
  baue('start');
  return api;
}
