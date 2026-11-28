// Grenzen der Ausbaustufen an einer Stelle (Paket P67, docs/ausbau-stufe-7-20.md Abschnitt 6.1).
// Bisher stand an vielen Stellen fest "die letzte Stufe ist 6". Jetzt kommt die Grenze aus den Daten:
// - BILD_MAX_STUFE: höchste Stufe, für die harbor.js einen gezeichneten Hafen hat (Stege, Plätze,
//   Lagen). Gelände, Dorf, Gebäude, Menschen und Stege zeigen höchstens diese Stufe. Kommt mit P70
//   die Stufe 7 in harbor.js, wächst die Grenze mit, ohne dass jede Stelle angepasst werden muss.
// - Die Regeln (Ausbauziele, Abschluss der Region) lesen ihre Grenzen aus economy.js über
//   data/rules.js: rules.maxStage (letzte Stufe in den Daten) und rules.regionStage (Stufe, in der
//   das Abschlussziel der Region gilt, verbund.abschlussStufe, heute 6).
import { HAFEN } from './harbor.js';
export { hoechsteStufe, stufenWert } from './stufen-werte.js';

/** Höchste Stufe mit gezeichnetem Hafen in harbor.js (heute 6). */
export const BILD_MAX_STUFE = Math.max(1, ...Object.keys(HAFEN.stufen || {}).map(Number).filter(Number.isFinite));

/**
 * Stufe für Bild und Gelände: ganze Zahl von 1 bis zur höchsten gezeichneten Stufe
 * (oder bis max, wenn eine Tabelle weniger Stufen kennt). Unsinn (null, NaN, Text) wird 1.
 */
export function bildStufe(s, max = BILD_MAX_STUFE) {
  return Math.max(1, Math.min(Math.min(max, BILD_MAX_STUFE), Math.round(Number(s) || 1)));
}
