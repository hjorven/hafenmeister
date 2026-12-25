// Gretes Geschichte „Hin und Her“ (P148, Paket A aus Issue 610, docs/hin-und-her.md): die Regeln ohne Browser.
//
// Sieben Briefe der Kartenart 'drueben' kommen an die Pinnwand der Gästepost (features/gaestepost.js), je
// Kapitel einer, nie zwei am selben Tag. Keine neue Meldungsart: neue Post steht abends in der Abendzeile.
//   1  Stufe 1, nachdem dort ECONOMY.hinUndHer.gaeste Gäste angelegt haben        Grete
//   2  Stufe 2, ebenso                                                               Grete
//   3  Stufe 3                                                                       Werft gegenüber
//   4  Stufe 4                                                                       Grete
//   5  Stufe 5                                                                       Grete
//   6  hinNach Tage nach Brief 5, oder sobald ein Schiffspass „Hin“ kommt (P149)      Werft gegenüber
//   7  am Tag nach Hins Ankunft, wenn schon ein Schiff mit Pass da war (P149)        Fischer Hinrichs
//   Dazu eine Karte der Werft, sobald der eigene Schiffslift steht (Stufe 9, P150, nr 'lift'), an einem
//   Tag ohne Brief.
// Hin läuft am Morgen nach Brief 6 ein (im Winter erst zum Saisonbeginn) und macht auf Platz zwei fest.
// Ohne Pass endet die Geschichte nach Hins Ankunft mit einem Satz an der Pinnwand (data/hin-und-her.js).
//
// Alte Spielstände und Teststände (?stufe=n): Die Briefe kommen nacheinander, einer am Tag, ab dem ersten,
// der fehlt; Bedingungen früherer Stufen gelten als erfüllt. Nur Ostsee, nicht im Kreativmodus und nicht
// im Wochenhafen. Die Geschichte ändert weder Geld noch Ruf noch Liegeplätze und würfelt nie (der Zufall der
// Regeln bleibt unberührt).
//
// Spielstand: state.modules.hinUndHer = {
//   brief       Nummer des letzten Briefs (0 = noch keiner)
//   tag         Spieltag, an dem der letzte Brief kam
//   stufe       Stufe, in der gaeste zählt; gaeste: Gäste, die in dieser Stufe angelegt haben
//   brief5      Tag von Brief 5; hinTag: Tag, an dem Hin kommen soll; hinDa: Tag, an dem Hin festgemacht hat
//   passDa      ein Schiff mit Pass aus Helling war schon da (P149); hinPass: ein Pass mit dem Namen „Hin“ kam
// }
// Ereignisse: 'postNeu' { art: 'drueben', nr, von, ... } (wie jede Karte), 'hinUndHer' { was: 'hinKommt', tag }.
// Schnittstelle für Paket B: passGekommen(state, { name }) merkt den Pass.

import * as sim from '../sim.js';
import { ECONOMY } from '../data/economy.js';
import { BRIEFE, ABSENDER, LETZTER_BRIEF, HIN, LIFT_KARTE } from '../data/hin-und-her.js';
import { postState, anPinnwand } from './gaestepost.js';
import { wochenhafenVon } from '../data/wochenhafen.js';
import { heute } from '../regeln/tagesabschluss.js';

export const HH = ECONOMY.hinUndHer;

const ganz = (v) => (Number.isInteger(v) && v >= 0 ? v : null);

/** Gibt es die Geschichte in diesem Spiel? Nur Ostsee, kein Kreativmodus, kein Wochenhafen. */
export function aktiv(state) {
  if (!state || !HH) return false;
  if ((state.region ?? 'ostsee') !== 'ostsee') return false;
  if (state.modules?.kreativ?.an === true) return false;
  if (wochenhafenVon(state)) return false;
  return true;
}

/** Modulstand, aufgeräumt (kaputte Werte fallen weg). */
export function hhState(state) {
  state.modules ||= {};
  const h = (state.modules.hinUndHer ||= {});
  h.brief = Math.min(LETZTER_BRIEF, ganz(h.brief) ?? 0);
  for (const k of ['tag', 'stufe', 'brief5', 'hinTag', 'hinDa', 'lift']) if (h[k] != null && ganz(h[k]) == null) delete h[k];
  h.gaeste = ganz(h.gaeste) ?? 0;
  h.passDa = h.passDa === true;
  h.hinPass = h.hinPass === true;
  return h;
}

/** Nur lesen (ohne den Spielstand anzulegen): Stand der Geschichte oder null. */
export function stand(state) {
  const h = state?.modules?.hinUndHer;
  if (!h || !aktiv(state)) return null;
  return { brief: h.brief ?? 0, hinDa: h.hinDa ?? null, hinTag: h.hinTag ?? null, passDa: h.passDa === true, ende: endeOhnePass(state) };
}

/** Liegt Hinrichs mit seinem Ruderboot neben Platz zwei? Ab Brief 2. */
export const hinrichsDa = (state) => (stand(state)?.brief ?? 0) >= 2;
/** Liegt Hin auf Platz zwei? */
export const hinDa = (state) => stand(state)?.hinDa != null;
/** Endet die Geschichte hier ohne Pass (Hin ist da, aber kein Schiff aus Helling war im Hafen)? */
export function endeOhnePass(state) {
  const h = state?.modules?.hinUndHer;
  return !!h && h.hinDa != null && h.brief < LETZTER_BRIEF && h.passDa !== true;
}

/**
 * Ist Brief nr fällig, wenn morgen früh der Tag morgen beginnt? Bedingungen früherer Stufen gelten als
 * erfüllt (alte Spielstände, Aufstieg vor dem Brief).
 */
export function faellig(h, nr, stufe, morgen) {
  const stufeBrief = (n) => stufe > n || (stufe === n && (n > 2 || h.gaeste >= HH.gaeste));
  if (nr >= 1 && nr <= 5) return stufeBrief(nr);
  if (nr === 6) return h.brief5 != null && (morgen >= h.brief5 + HH.hinNach || h.hinPass);
  if (nr === 7) return h.hinDa != null && morgen > h.hinDa && h.passDa;
  return false;
}

/** Karte für die Pinnwand (Kartenart 'drueben'); der Text kommt immer frisch aus data/hin-und-her.js. */
function karteFuer(p, nr, tag) {
  return { id: `drueben-${nr}`, art: 'drueben', nr, von: BRIEFE[nr].von, bootsname: null, heimathafen: null, geschrieben: tag, ankunft: tag, gelesen: false, stand: 'brief' };
}

/**
 * Hook 'night' (der neue Tag ist state.day + 1): Gäste zählen, höchstens einen Brief an die Pinnwand,
 * Hin einplanen und einlaufen lassen.
 */
export function nachtHook({ state, ctx, events }) {
  if (!aktiv(state)) return;
  const h = hhState(state);
  const stufe = state.stage ?? 1;
  if (h.stufe !== stufe) { h.stufe = stufe; h.gaeste = 0; }
  h.gaeste += heute(state).angelegt || 0;
  const morgen = state.day + 1;
  const winter = !!sim.season(state, ctx)?.winter;

  // Hin läuft ein (am Morgen nach Brief 6, im Winter erst zur neuen Saison); die Ankunft zeigt das Bild
  if (h.hinTag != null && h.hinDa == null && morgen >= h.hinTag && !winter) {
    h.hinDa = morgen;
    events.push({ type: 'hinUndHer', was: 'hinKommt', tag: morgen });
  }

  // Höchstens ein Brief am Tag, und nie an dem Morgen, an dem Hin einläuft
  if (h.tag != null && h.tag >= morgen) return;
  if (h.hinDa === morgen) return;
  const nr = h.brief + 1;
  if (nr > LETZTER_BRIEF || !faellig(h, nr, stufe, morgen)) { liftKarte(state, h, morgen, events); return; }
  const p = postState(state);
  const k = karteFuer(p, nr, morgen);
  anPinnwand(p, k);
  h.brief = nr;
  h.tag = morgen;
  if (nr === 5) h.brief5 = morgen;
  if (nr === 6) h.hinTag = morgen + 1;
  const a = ABSENDER[BRIEFE[nr].von];
  events.push({ type: 'postNeu', karteId: k.id, art: 'drueben', nr, von: a.dativ, bootsname: null, heimathafen: null });
}

/** Werfthafen (P150): Steht der eigene Schiffslift (Service werft), schreibt die Werft gegenüber einmal eine Karte. */
export function liftGebaut(state) {
  return (state.modules?.services?.gebaut?.werft ?? 0) >= 1;
}
function liftKarte(state, h, morgen, events) {
  if (h.lift != null || !liftGebaut(state)) return;
  const p = postState(state);
  const k = { id: 'drueben-lift', art: 'drueben', nr: 'lift', von: LIFT_KARTE.von, bootsname: null, heimathafen: null, geschrieben: morgen, ankunft: morgen, gelesen: false, stand: 'brief' };
  anPinnwand(p, k);
  h.lift = morgen;
  h.tag = morgen;
  events.push({ type: 'postNeu', karteId: k.id, art: 'drueben', nr: 'lift', von: ABSENDER[LIFT_KARTE.von].dativ, bootsname: null, heimathafen: null });
}

/**
 * Paket B (P149): Ein Schiff mit Pass aus Helling hat festgemacht. Ein Pass mit dem Namen „Hin“ holt
 * Brief 6 nach vorn, jeder Pass macht Brief 7 möglich.
 */
export function passGekommen(state, { name } = {}) {
  if (!aktiv(state)) return;
  const h = hhState(state);
  h.passDa = true;
  if (typeof name === 'string' && name.trim().toLowerCase() === HIN.toLowerCase()) h.hinPass = true;
}

export function haengeEin(addHook) {
  const ab = [addHook('night', nachtHook)];
  return () => ab.forEach((f) => f());
}
