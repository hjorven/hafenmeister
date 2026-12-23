// Wochenhafen (Roadmap P42, F42). Beschreibung: docs/wochenhafen.md.
//
// Jede Kalenderwoche gibt es einen festen Hafen: gleicher Startwert, gleiche Küste, gleiches Stegbild und eine
// Sonderregel der Woche (data/herausforderungen.js), für alle Spieler gleich. Gespielt werden WOCHE_TAGE Spieltage,
// danach zeigt eine Ergebniskarte Hafenname, Flagge, ein Bild des Hafens und die Kennzahlen; sie lässt sich als
// Bild sichern. Alles offline; eine Bestenliste kommt erst mit Online (P58), die Kennzahlen sind dafür schon fest.
//
// Spielstand: state.modules.wochenhafen = { jahr, woche, ergebnis: null | { tag, einnahmen, gaeste, ruf, stufe,
// abgewiesen, besterTag } }. Reine Daten und Regeln (ohne DOM), getestet in tests/wochenhafen.test.mjs.

import { REVIERE } from './regions.js';
import { STEGBILDER } from './stegbilder.js';
import { FORMEN } from '../render/landschaft/formen.js';
import { flaggeAusSeed } from './hafenflagge.js';
import { kuesteAngeboten } from './kuesten-sperre.js';

/** Spieltage eines Wochenhafens. */
export const WOCHE_TAGE = 30;

/** Sonderregel je Woche, reihum nach Wochennummer (leer: ohne Sonderregel). */
export const WOCHEN_REGELN = [[], ['segler'], ['doppelt'], ['ohneBuero']];

/** ISO-Kalenderwoche eines Datums (Ortszeit): { jahr, woche } nach ISO 8601 (Woche mit dem Donnerstag). */
export function isoWoche(datum = new Date()) {
  const d = new Date(Date.UTC(datum.getFullYear(), datum.getMonth(), datum.getDate()));
  const tag = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - tag);
  const jahrBeginn = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return { jahr: d.getUTCFullYear(), woche: Math.ceil(((d - jahrBeginn) / 86400000 + 1) / 7) };
}

/** Kleiner fester Zufall (mulberry32) aus einer Zahl. */
function zufallAus(n) {
  let a = n >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const wocheGueltig = (jahr, woche) => Number.isInteger(jahr) && jahr >= 2020 && jahr <= 9999 && Number.isInteger(woche) && woche >= 1 && woche <= 53;

/**
 * Der Hafen einer Woche: { jahr, woche, seed, revier, form, gseed, stegbild, flagge, regeln }.
 * Gleiche Woche, gleicher Hafen, auf jedem Gerät. Immer an der Ostsee (die Nordsee muss erst frei sein).
 */
export function wochenWelt(jahr, woche) {
  if (!wocheGueltig(jahr, woche)) throw new Error('Ungültige Woche');
  const z = zufallAus(Math.imul(jahr, 7919) + woche * 104729 + 0x48616665);
  const seed = Math.floor(z() * 2 ** 32) >>> 0;
  const kuesten = REVIERE.ostsee?.kuesten ?? FORMEN.map((f) => f.nr);
  // Vorübergehend gesperrte Küste (P90, data/kuesten-sperre.js): die nächste freie in der Liste. Die Zahl der
  // Zufallszüge bleibt gleich, Seed, Stegbild und Flagge der Woche ändern sich dadurch nicht
  const ia = Math.floor(z() * kuesten.length);
  let form = kuesten[ia];
  for (let i = 1; i < kuesten.length && !kuesteAngeboten('ostsee', form); i++) form = kuesten[(ia + i) % kuesten.length];
  const gseed = 1 + Math.floor(z() * 99999);
  const stegbild = 1 + Math.floor(z() * STEGBILDER.varianten.length);
  return { jahr, woche, seed, revier: 'ostsee', form, gseed, stegbild, flagge: flaggeAusSeed(seed), regeln: [...WOCHEN_REGELN[woche % WOCHEN_REGELN.length]] };
}

const istObjekt = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const zahl = (v) => (Number.isFinite(v) ? v : 0);

/** Wochenhafen-Daten eines Spielstands oder null (aufgeräumt, präparierte Werte fallen weg). */
export function wochenhafenVon(state) {
  const m = state?.modules?.wochenhafen;
  if (!istObjekt(m) || !wocheGueltig(m.jahr, m.woche)) return null;
  const e = istObjekt(m.ergebnis) ? m.ergebnis : null;
  return {
    jahr: m.jahr,
    woche: m.woche,
    ergebnis: e ? {
      tag: Math.max(0, Math.round(zahl(e.tag))), einnahmen: Math.round(zahl(e.einnahmen)), gaeste: Math.max(0, Math.round(zahl(e.gaeste))),
      ruf: Math.max(0, Math.min(5, zahl(e.ruf))), stufe: Math.max(1, Math.min(20, Math.round(zahl(e.stufe)) || 1)),
      abgewiesen: Math.max(0, Math.round(zahl(e.abgewiesen))), besterTag: Math.round(zahl(e.besterTag)),
    } : null,
  };
}

/**
 * Setzt einen neuen Spielstand als Wochenhafen der Woche (Welt setzt der Aufrufer mit hafencode.weltSetzen).
 * Gleich für alle (Welle 1, kreativ C6): Die Einführung ist immer aus. Sie hält die ersten Boote an, bis der
 * Spieler sie einweist (holdBoat), und verschöbe so den Ablauf gegenüber allen, die ohne sie spielen. Stufe 0
 * gibt es im Wochenhafen nicht (save/index.js startet sie nur ohne Code).
 */
export function wochenhafenSetzen(state, jahr, woche) {
  state.modules ||= {};
  state.modules.wochenhafen = { jahr, woche, ergebnis: null };
  state.modules.einstieg = { fertig: true, erledigt: [] };
  return state;
}

/** Spieltag im Wochenhafen (1 bis WOCHE_TAGE), danach WOCHE_TAGE. */
export const wochenTag = (state) => Math.max(1, Math.min(WOCHE_TAGE, Math.round(zahl(state?.day)) || 1));

/** Kennzahlen aus dem Spielstand (ruf von außen, sim.reputation). */
export function kennzahlen(state, ruf = 0) {
  return {
    tag: Math.min(WOCHE_TAGE, Math.max(0, Math.round(zahl(state?.day)) - (state?.phase === 'day' ? 1 : 0))),
    einnahmen: Math.round(zahl(state?.stats?.totalIncome)),
    gaeste: Math.round(zahl(state?.guests)),
    ruf: Math.round(zahl(ruf) * 10) / 10,
    stufe: Math.round(zahl(state?.stage)) || 1,
    abgewiesen: Math.round(zahl(state?.stats?.turnedAway)),
    besterTag: Math.round(Math.max(zahl(state?.stats?.besterTag?.summe), zahl(state?.stats?.bestDayIncome))),
  };
}

/**
 * Nach einem Tagesabschluss: Ist der letzte Spieltag vorbei, das Ergebnis festschreiben (einmal).
 * tagVorbei: Nummer des gerade beendeten Tages. Gibt das neue Ergebnis zurück oder null.
 */
export function wocheAbschliessen(state, tagVorbei, ruf = 0) {
  const w = wochenhafenVon(state);
  if (!w || w.ergebnis || !(tagVorbei >= WOCHE_TAGE)) return null;
  const e = { ...kennzahlen(state, ruf), tag: WOCHE_TAGE };
  state.modules.wochenhafen.ergebnis = e;
  return e;
}

/** "KW 48 · 2026" */
export const wochenName = (w) => `KW ${w.woche} · ${w.jahr}`;
