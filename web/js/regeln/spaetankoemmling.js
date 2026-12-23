// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Spätankömmling (P53, docs/spaetankoemmling.md) und Abendende.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { isShortStay, arrive } from './ankuenfte.js';
import { hash01, reservedBerthReady } from './funk-anmeldung.js';
import { fittingBerths } from './liegeplaetze.js';

// Spätankömmling (P53, docs/spaetankoemmling.md)
//
// An manchen Saisonabenden (rules.lateArrival.share, ab fromDay) kommt der letzte Übernachter des Tages
// erst nach Sonnenuntergang (boat.spaet = Tag). Er bleibt dafür abends in state.upcoming und läuft
// rules.lateArrival.at Sekunden nach Beginn des Abends ein. Solange er unterwegs ist und eine passende
// Box frei ist, hält die Nacht kurz vor dem Morgen an (state.nachtHalt verlängert den Abend, höchstens
// holdMax Sekunden): Die Uhr läuft weiter, nur der Morgen kommt später. Bekommt er noch in der Nacht
// eine Box, gibt er rules.lateArrival.rating Anker mehr. Es kommt kein Boot mehr als sonst, die Auswahl
// verbraucht keinen Spielzufall (Hash aus Seed und Tag).

/** Ende des Abends (dann kommt die Nacht und der nächste Morgen), mit angehaltener Nacht. */
export function eveningEnd(state, ctx) {
  return ctx.rules.dayLength + ctx.rules.eveningLength + (state.nachtHalt || 0);
}

/** Uhr für Tageslicht und Tagesbalken: steht still, solange die Nacht anhält (Sekunden seit Morgen). */
export function displayClock(state) {
  return Math.max(0, (state.clock || 0) - (state.nachtHalt || 0));
}

export function planLateArrival(state, ctx, list, sea) {
  const s = ctx.rules.lateArrival;
  // nicht am letzten Saisontag (morgen ist Winter, wer an der Boje wartet, müsste weiterfahren)
  if (!s || sea.winter || sea.day >= ctx.rules.seasonDays || state.day < (s.fromDay ?? 1) || list.length < 2) return;
  if (hash01(state, 41) >= (s.share ?? 0)) return;
  // Das letzte Boot des Tages, wenn es ein gewöhnlicher Übernachter ist (keine Flottille, kein Besucher, kein
  // Havarist, nichts Großes, kein Ruder- oder Tretboot). Nur das letzte: so bleibt im Tageslauf keine Lücke,
  // nur der späte Nachmittag wird etwas ruhiger.
  const boat = list.at(-1);
  if (isShortStay(boat) || boat.stationed || boat.flotte || boat.besucher || boat.havarie || boat.jugend || boat.dauer) return;
  if (s.kinds && !s.kinds.includes(boat.kind)) return;
  const [von, bis] = s.at ?? [1, 4];
  list.splice(list.indexOf(boat), 1);
  boat.arriveAt = Math.round((ctx.rules.dayLength + von + hash01(state, 42) * (bis - von)) * 10) / 10;
  boat.spaet = state.day;
  list.push(boat);
}

/** Der Spätankömmling dieses Abends (erwartet, wartend oder schon in der Box), sonst null. */
export function lateArrivalBoat(state) {
  for (const b of state.upcoming || []) if (b.spaet === state.day) return b;
  for (const b of Object.values(state.boats || {})) if (b.spaet === state.day) return b;
  return null;
}

/**
 * Wartet die Nacht noch auf den Spätankömmling? Ja, solange er noch draußen ist, auf der Anfahrt, an der
 * Boje mit einer passenden freien Box, oder schon zugewiesen und noch nicht sichtbar fest.
 * Findet er keinen Platz, wartet er wie jeder andere über Nacht an der Boje (dann hält nichts an).
 */
export function lateArrivalPending(state, ctx) {
  const b = lateArrivalBoat(state);
  if (!b) return false;
  if (b.status === 'expected') return true;
  if (b.status === 'waiting') {
    if (!b.atBuoy || b.held) return true;
    return !!reservedBerthReady(state, ctx, b) || fittingBerths(state, ctx, b.id).length > 0;
  }
  return b.status === 'moored' && b.spaetFest === false;
}

/** Die Ansicht meldet: der Spätankömmling ist sichtbar fest in seiner Box. */
export function lateDocked(state, boatId) {
  const b = state.boats[boatId];
  if (!b || b.status !== 'moored' || b.spaetFest !== false) return false;
  b.spaetFest = true;
  return true;
}

/** Abends: Spätankömmling einlaufen lassen und, solange er unterwegs ist, die Nacht anhalten. */
export function lateArrivalStep(state, ctx, events, step) {
  while (state.upcoming.length && state.upcoming[0].arriveAt <= state.clock) {
    const b = state.upcoming.shift();
    arrive(state, ctx, b, events);
    if (state.boats[b.id]) events.push({ type: 'lateArrival', boatId: b.id });
  }
  const s = ctx.rules.lateArrival;
  if (!s) return;
  const halt = state.nachtHalt || 0;
  if (halt >= (s.holdMax ?? 0) || state.clock + (s.rest ?? 3) < eveningEnd(state, ctx)) return;
  if (!lateArrivalPending(state, ctx)) return;
  if (!halt) events.push({ type: 'nightHold', boatId: lateArrivalBoat(state)?.id ?? null });
  state.nachtHalt = Math.round((halt + Math.min(step, s.holdMax - halt)) * 1000) / 1000;
}
