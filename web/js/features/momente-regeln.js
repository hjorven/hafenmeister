// Regeln für Paket P104 "Momente feiern und teilen" (docs/momente.md, V63, V64, V67), ohne Browser und ohne
// Three.js, damit die Tests sie direkt prüfen (tests/momente.test.mjs).
//
// Ein Moment ist etwas, das ein echter Hafenmeister am Abend erzählen würde. Das Spiel erkennt ihn und feiert
// ihn kurz im Bild (Band über dem Boot, Funken, eigener Klang) und schreibt ihn in die Chronik des Logbuchs.
// Keine neue Meldung im Meldeplatz (Meldungsbudget P94), kein Geld, kein Ruf: Momente sind Stimmung.
//
//   voll        Der Hafen ist voll bis zur letzten Box. Gefeiert beim ersten Mal in jeder Stufe und danach
//               höchstens alle VOLL_PAUSE Tage, sonst wäre es ab Stufe 5 jeden Tag dasselbe.
//   stirnplatz  Ein großes Schiff (L, XL, XXL oder ein seltener Besucher) bekommt von Hand einen Stirnplatz
//               oder Kaiplatz, während der übrige Hafen schon zu STIRN_BELEGT belegt ist: Der Platz wurde
//               frei gehalten, und jetzt kommt die Yacht.
//   paeckchen   Regattatag (Ereignis 'regatta'): Mindestens PAECKCHEN_MIN Boote liegen im Päckchen.
//   serie       Mehrere Serien-Akkorde (P46) hintereinander ohne Fehlgriff: 6, 9, 12 ... passgenau in Folge.
// Jede Art höchstens einmal am Tag. Was der Spieler nicht selbst getan hat, feiert das Spiel nicht
// (stirnplatz und serie nur von Hand; voll und paeckchen zählen alle, der Hafen ist ja trotzdem voll).

import { MOMENT } from '../data/hin-und-her.js';

export const VOLL_MIN = 3;            // so viele Gastplätze muss der Hafen mindestens haben
export const VOLL_PAUSE = 3;          // Tage zwischen zwei gefeierten "Voll" in derselben Stufe
export const STIRN_BELEGT = 0.8;      // Anteil der übrigen Gastplätze, die belegt sein müssen
export const STIRN_GROESSEN = ['L', 'XL', 'XXL'];
export const PAECKCHEN_MIN = 2;       // Boote außen im Päckchen am Regattatag
export const SERIE_KETTE = 2;         // ab so vielen Akkorden in Folge (2 = 6 passgenau)
export const CHRONIK_MAX = 60;        // gemerkte Momente im Spielstand (für Statistik und Tests)

/** Texte je Art: titel (Band im Bild), chronik (Satz im Logbuch). */
export const MOMENT_TEXTE = {
  voll: {
    titel: () => 'Voll bis zur letzten Box',
    chronik: (d) => `Der Hafen war voll bis zur letzten Box (${d.plaetze} Plätze)`,
  },
  stirnplatz: {
    titel: () => 'Stirnplatz frei gehalten',
    chronik: (d) => `Stirnplatz frei gehalten, dann kam „${d.name || 'die Yacht'}“`,
  },
  paeckchen: {
    titel: () => 'Regatta im Päckchen',
    chronik: (d) => `Zur Regatta lagen ${d.anzahl} Boote im Päckchen`,
  },
  serie: {
    titel: (d) => `${d.anzahl} passgenau in Folge`,
    chronik: (d) => `${d.anzahl} Boote passgenau hintereinander eingewiesen`,
  },
  // Gretes Geschichte (P148): Hin hat neben Her festgemacht (features/hin-und-her.js, einmal je Spiel)
  hinUndHer: {
    titel: () => MOMENT.titel,
    chronik: () => MOMENT.chronik,
  },
};
export const ARTEN = Object.keys(MOMENT_TEXTE);

/** Modulstand: state.modules.momente = { tag, heute: [art], vollTag, vollStufen: [stufe], kette, liste, anzahl, bild }. */
export function momenteState(state) {
  state.modules ??= {};
  const m = (state.modules.momente ??= {});
  if (!Array.isArray(m.heute)) m.heute = [];
  if (!Array.isArray(m.vollStufen)) m.vollStufen = [];
  if (!Array.isArray(m.liste)) m.liste = [];
  if (!m.anzahl || typeof m.anzahl !== 'object') m.anzahl = {};
  if (!Number.isInteger(m.kette) || m.kette < 0) m.kette = 0;
  if (m.tag !== state.day) { m.tag = state.day; m.heute = []; }
  return m;
}

const GAST_ID = /^(boje|anker|BF)/;

/**
 * Belegung der Gastplätze aus game.sim.platzZustaende() (sim.berthStates): { frei, belegt, plaetze }.
 * Bojen, Ankerfeld und fest vergebene Plätze (reserviert) zählen nicht. Ein Boot auf Tagesausflug hält
 * seinen Platz (belegt). ohne: diesen Platz nicht mitzählen (der Stirnplatz selbst).
 */
export function belegung(zustaende, ohne = null) {
  let frei = 0, belegt = 0;
  for (const [id, z] of Object.entries(zustaende || {})) {
    if (GAST_ID.test(id) || id === ohne) continue;
    if (z === 'frei') frei++;
    else if (z === 'belegt' || z === 'ausflug') belegt++;
  }
  return { frei, belegt, plaetze: frei + belegt };
}

/** Ist der Hafen voll bis zur letzten Box? */
export function istVoll(zustaende) {
  const b = belegung(zustaende);
  return b.plaetze >= VOLL_MIN && b.frei === 0;
}

/**
 * Soll "Voll" heute gefeiert werden? Einmal am Tag; beim ersten Mal in einer Stufe immer, sonst erst
 * VOLL_PAUSE Tage nach dem letzten gefeierten.
 */
export function vollFeiern(m, tag, stufe) {
  if (m.heute.includes('voll')) return false;
  if (!m.vollStufen.includes(stufe)) return true;
  return !(Number.isInteger(m.vollTag) && tag - m.vollTag < VOLL_PAUSE);
}

/** Ist das ein Stirnplatz-Moment? boot: { size, besucher, stationed }, berth: { kind }. */
export function stirnplatzMoment({ hand, boot, berth, zustaende, berthId }) {
  if (!hand || !boot || boot.stationed || !berth) return false;
  if (berth.kind !== 'stirn' && berth.kind !== 'kai') return false;
  if (!STIRN_GROESSEN.includes(boot.size) && !boot.besucher) return false;
  const b = belegung(zustaende, berthId);
  return b.plaetze > 0 && b.belegt / b.plaetze >= STIRN_BELEGT;
}

/** Boote außen im Päckchen (P27: boat.paeckchen = innerer Platz). */
export function paeckchenAnzahl(state) {
  return Object.values(state?.boats ?? {}).filter((b) => b && b.status === 'moored' && b.paeckchen).length;
}

/**
 * Serie über mehrere Akkorde (V64): e = { art: 'akkord' } oder { art: 'serie', schritt }.
 * Gibt die Zahl passgenauer Boote in Folge zurück, wenn sie gefeiert wird, sonst null.
 */
export function serieKette(m, e) {
  if (e?.art === 'serie' && e.schritt === 0) { m.kette = 0; return null; }
  if (e?.art !== 'akkord') return null;
  m.kette = (m.kette || 0) + 1;
  return m.kette >= SERIE_KETTE ? m.kette * 3 : null;
}

/**
 * Merkt einen Moment im Spielstand. Gibt den Eintrag zurück oder null, wenn die Art heute schon dran war.
 * (Die Serie darf öfter: jede längere Kette ist ein neuer Moment.)
 */
export function merkeMoment(m, art, daten, tag, stufe) {
  if (!MOMENT_TEXTE[art]) return null;
  if (art !== 'serie' && m.heute.includes(art)) return null;
  if (!m.heute.includes(art)) m.heute.push(art);
  if (art === 'voll') {
    m.vollTag = tag;
    if (!m.vollStufen.includes(stufe)) m.vollStufen.push(stufe);
  }
  m.anzahl[art] = (m.anzahl[art] || 0) + 1;
  const eintrag = { art, tag, stufe, titel: MOMENT_TEXTE[art].titel(daten), text: MOMENT_TEXTE[art].chronik(daten) };
  m.liste.push(eintrag);
  if (m.liste.length > CHRONIK_MAX) m.liste.splice(0, m.liste.length - CHRONIK_MAX);
  return eintrag;
}

// ---------------------------------------------------------------------------- Vorher-Nachher (W2-27)
// Die Bilder für "Tag 1" gegen "Heute" kommen aus einer festen Sicht (Kamera von Süden, Neigung wie die
// Startansicht, Bild 3:2). Gespeichert werden bis zu drei Bilder: nah (Plätze der Stufen 1 und 2), weit (alle
// Plätze bis zur Abschlussstufe der Region) und spät (alle Plätze bis zur letzten Stufe, aufgenommen, sobald die
// Abschlussstufe erreicht ist). Die Feier schneidet aus dem passenden Bild den Teil um die Plätze der neuen Stufe
// und zeichnet "Heute" aus genau demselben Ausschnitt.

export const BILD_ARTEN = ['bild', 'bildWeit', 'bildSpaet'];
export const AUSSCHNITT_MIN = 0.5;   // kleinster Ausschnitt (Anteil der Bildbreite), sonst wird das alte Bild zu grob
export const AUSSCHNITT_RAND = 0.04; // Rand um die Plätze im Ausschnitt (Anteil der Bildbreite)

/** Rahmen { x, z, w } (Weltmeter) um Punkte [{ x, z }]: alle Plätze und etwas Ufer drumherum. */
export function rahmenAus(pts) {
  const ok = (pts || []).filter((p) => p && Number.isFinite(p.x + p.z));
  if (!ok.length) return null;
  const xs = ok.map((p) => p.x), zs = ok.map((p) => p.z);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 + 6, w: Math.max(80, maxX - minX + 60, (maxZ - minZ + 50) * 1.5) };
}

/** Welche Stufen ein Bild umfasst: nah 1-2, weit 1 bis Abschlussstufe, spät 1 bis letzte Stufe. */
export function bildStufen(art, regionStufe = 6, maxStufe = 9) {
  const bis = art === 'bild' ? Math.min(2, maxStufe) : art === 'bildWeit' ? regionStufe : maxStufe;
  return Array.from({ length: Math.max(1, bis) }, (_, i) => i + 1);
}

/**
 * Ausschnitt { x, y, f, drin } in Bildanteilen (0..1, y nach unten) aus Bildpunkten [{ u, v }] (0..1).
 * f ist die Breite und Höhe des Ausschnitts als Anteil (das Seitenverhältnis bleibt 3:2), mindestens minAnteil.
 * drin: Anteil der Punkte, die im ganzen Bild liegen (1 = das Neue ist ganz zu sehen).
 */
export function ausschnittAus(pts, minAnteil = AUSSCHNITT_MIN, rand = AUSSCHNITT_RAND) {
  const ok = (pts || []).filter((p) => p && Number.isFinite(p.u + p.v));
  if (!ok.length) return { x: 0, y: 0, f: 1, drin: 0 };
  const drin = ok.filter((p) => p.u >= -0.01 && p.u <= 1.01 && p.v >= -0.01 && p.v <= 1.01).length / ok.length;
  const us = ok.map((p) => Math.min(1, Math.max(0, p.u))), vs = ok.map((p) => Math.min(1, Math.max(0, p.v)));
  const u0 = Math.min(...us) - rand, u1 = Math.max(...us) + rand, v0 = Math.min(...vs) - rand, v1 = Math.max(...vs) + rand;
  const f = Math.min(1, Math.max(minAnteil, u1 - u0, v1 - v0));
  const lage = (a, b) => Math.min(1 - f, Math.max(0, (a + b) / 2 - f / 2));
  return { x: lage(u0, u1), y: lage(v0, v1), f, drin };
}

/**
 * Welches gespeicherte Bild für den Aufstieg passt: das erste (engste), auf dem die neuen Plätze ganz zu
 * sehen sind, sonst das mit dem größten sichtbaren Anteil. kandidaten: [{ art, ausschnitt }].
 */
export function bildWahl(kandidaten) {
  const l = (kandidaten || []).filter((k) => k?.ausschnitt);
  return l.find((k) => k.ausschnitt.drin >= 0.999) ?? l.reduce((a, b) => (b.ausschnitt.drin > (a?.ausschnitt.drin ?? -1) ? b : a), null);
}
