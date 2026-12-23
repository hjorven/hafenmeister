// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Abreise und Nacht: Gäste reisen ab und bewerten, Kurzhalter, Nachtwechsel zum neuen Tag.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { random } from '../random.js';
import { shortStayCutoff, isShortStay, turnAway, startDay } from './ankuenfte.js';
import { canAdvanceStage } from './ausbau.js';
import { rateFlotillas } from './flottillen.js';
import { mooredBoats, collectOnRound, nightlyFee, addIncome } from './hafengeld.js';
import { startLeaving, departTime } from './liegeplaetze.js';
import { modifiers } from './modifikatoren.js';
import { isRaftBerth, raftOuter, raftInner, raftDepartOrder } from './paeckchen.js';
import { ratingParts, pushRating } from './ruf.js';
import { heute, tagesbericht, VERLAUF_TAGE } from './tagesabschluss.js';

/** Kurzbeschreibung eines Gastes für Bewertungsereignisse (Gästebuch). */
export function guestInfo(boat) {
  const g = { typeId: boat.typeId, modelId: boat.modelId, name: boat.name, size: boat.size, kind: boat.kind };
  for (const k of ['bootsname', 'heimathafen', 'stammId', 'besuche', 'stamm', 'lieblingsplatz']) if (boat[k] != null) g[k] = boat[k];
  return g;
}

/**
 * Gast reist ab: Bewertung, Gast zählt, Box wird frei, sobald das Boot heraus ist. leaveAt = Spieluhr
 * (des nächsten Tages), zu der abgelegt wird; 0 = sofort. kurz: Kurzhalter am selben Tag.
 */
function departBoat(state, ctx, boat, mods, events, leaveAt, kurz) {
  const parts = ratingParts(ctx, boat, mods.ratingBonus);
  const rating = parts.value;
  pushRating(state, ctx, rating, boat);
  const h = heute(state);
  h.abgereist++;
  if (kurz) h.kurzhalt = (h.kurzhalt || 0) + 1;
  h.bewertungen.push(rating);
  state.guests++;
  state.stageGuests = (state.stageGuests || 0) + 1;
  delete state.berths[boat.berthId];
  delete state.boats[boat.id];
  startLeaving(state, boat.id, boat.berthId, leaveAt);
  const ev = { type: 'departed', boatId: boat.id, berthId: boat.berthId, typeId: boat.typeId, rating, leaveAt, parts, guest: guestInfo(boat), day: state.day };
  if (kurz) ev.kurz = true;
  events.push(ev);
}

/**
 * Saisonschluss (W2-31, regeln/ankuenfte.js): ein Gast, der am ersten Wintermorgen noch liegt, rechnet ab
 * (offenes Liegegeld wie nachts in die Kasse des Vertrauens) und legt am Vormittag ab. Gibt die Ereignisse zurück.
 */
export function abreiseAmMorgen(state, ctx, boat, mods) {
  const events = [];
  if (boat.pendingFee > 0) {
    const r = collectOnRound(state, ctx, boat.id, { night: true });
    events.push(...r.events);
    const amount = r.events[0]?.amount || 0;
    if (amount > 0) events.push({ type: 'honestyBox', amount, boatId: boat.id });
  }
  const w = ctx.rules.departWindow;
  const leaveAt = w ? Math.round((w[0] + random(state) * (w[1] - w[0])) * ctx.rules.dayLength * 10) / 10 : 0;
  departBoat(state, ctx, boat, mods, events, leaveAt, false);
  return events;
}

/**
 * Kurzhalter legen ab, sobald ihre Zeit um ist (nicht während eines Ausflugs). Münzen, die noch über
 * dem Boot liegen, landen wie nachts in der Kasse des Vertrauens (Anteil des Rundgangs).
 */
export function shortStayStep(state, ctx, events) {
  let mods = null;
  // Nach 'spätestens' fährt kein Kurzhalter mehr ein: wer noch an der Boje wartet, fährt weiter (ohne Bewertung)
  if (state.phase === 'day' && state.clock >= shortStayCutoff(ctx)) {
    for (const id of [...state.queue]) if (state.boats[id] && isShortStay(state.boats[id])) turnAway(state, ctx, state.boats[id], events, 'spaet');
  }
  for (const boat of mooredBoats(state)) {
    if (!isShortStay(boat) || boat.leaveClock == null || state.clock < boat.leaveClock || boat.trip?.away) continue;
    // noch nicht sichtbar fest: warten (Notfall: nach einem Viertel Tag geht es trotzdem los)
    if (boat.wartetFest && state.clock < (boat.mooredClock ?? 0) + ctx.rules.dayLength * 0.25 + (boat.stay ?? 0.2) * ctx.rules.dayLength) continue;
    // Ein Modul hält das Boot noch in der Box (Hook 'departAt', zum Beispiel bis genug Wasser in der Zufahrt ist)
    if (ctx.hooks.departAt?.length && departTime(state, ctx, boat, state.clock) > state.clock) continue;
    if (boat.pendingFee > 0) {
      const r = collectOnRound(state, ctx, boat.id, { night: true });
      events.push(...r.events);
      const amount = r.events[0]?.amount || 0;
      if (amount > 0) events.push({ type: 'honestyBox', amount, boatId: boat.id, kurz: true });
    }
    mods ||= modifiers(state, ctx);
    departBoat(state, ctx, boat, mods, events, 0, true);
  }
}

export function night(state, ctx, events) {
  const mods = modifiers(state, ctx);
  // Liegengebliebene Münzen (der Rundgang kam nicht mehr vorbei): der Hafenmeister holt sie
  // nachts, mit demselben Anteil wie beim Rundgang
  let honesty = 0;
  for (const boat of mooredBoats(state)) {
    if (boat.pendingFee > 0) {
      const r = collectOnRound(state, ctx, boat.id, { night: true });
      honesty += r.events[0]?.amount || 0;
      events.push(...r.events);
    }
  }
  if (honesty > 0) events.push({ type: 'honestyBox', amount: honesty });
  // Bojengeld (Review A9): Wer über Nacht an der Warteboje bleibt, zahlt einen kleinen Betrag
  const buoyShare = ctx.rules.queue.buoyFee ?? 0;
  if (buoyShare > 0 && state.queue.length) {
    let buoy = 0;
    const perBoat = {};
    for (const id of state.queue) {
      const b = state.boats[id];
      if (!b) continue;
      perBoat[id] = Math.round(nightlyFee(state, ctx, b, 0) * buoyShare);
      buoy += perBoat[id];
    }
    if (buoy > 0) {
      addIncome(state, buoy, 'liegegeld', 'boje');
      events.push({ type: 'buoyFee', amount: buoy, boats: state.queue.length, perBoat });
    }
  }
  // Flottillen (P32): Liegt die Gruppe zusammen? Vor der Abreise, solange alle noch da sind
  rateFlotillas(state, ctx);
  // Abreise (Kurzhalter, die noch liegen, legen spätestens jetzt ab)
  // Päckchen (P27): Reist das innere Boot ab, muss das äußere vorher weg (es reist mit ab)
  const innenFort = new Set();
  for (const boat of mooredBoats(state)) {
    if (!boat.stationed && !isRaftBerth(boat.berthId) && raftOuter(state, boat.berthId) != null && (isShortStay(boat) || boat.nights <= 1)) innenFort.add(boat.berthId);
  }
  for (const boat of mooredBoats(state)) {
    if (boat.stationed) continue;
    if (isShortStay(boat)) { departBoat(state, ctx, boat, mods, events, 0, true); continue; }
    boat.nights -= 1;
    if (boat.nights > 0 && !(isRaftBerth(boat.berthId) && innenFort.has(raftInner(boat.berthId)))) continue;
    // Abgerechnet wird nachts, abgelegt am nächsten Vormittag zu einer eigenen Zeit je Boot
    const w = ctx.rules.departWindow;
    let leaveAt = w ? Math.round((w[0] + random(state) * (w[1] - w[0])) * ctx.rules.dayLength * 10) / 10 : 0;
    // Module können die Abreise verschieben (Hook 'departAt', zum Beispiel bis die Flut kommt)
    if (ctx.hooks.departAt?.length) leaveAt = Math.round(departTime(state, ctx, boat, leaveAt, state.day + 1) * 10) / 10;
    departBoat(state, ctx, boat, mods, events, leaveAt, false);
  }
  raftDepartOrder(state, ctx);
  for (const fn of ctx.hooks.night) fn({ state, ctx, events });
  const s = state.stats;
  const bericht = tagesbericht(state, ctx);
  events.push({ type: 'dayEnd', day: state.day, income: s.dayIncome, turnedAway: s.turnedAwayToday, bericht });
  s.bestDayIncome = Math.max(s.bestDayIncome, s.dayIncome);
  if (bericht.rekord) s.besterTag = { tag: bericht.tag, summe: bericht.summe };
  s.verlauf = [...(s.verlauf || []), bericht].slice(-VERLAUF_TAGE);
  s.heute = null;
  s.dayIncome = 0;
  s.turnedAwayToday = 0;

  state.day++;
  state.phase = 'day';
  state.clock = 0;
  state.nachtHalt = 0;
  // Wer über Nacht an der Boje lag, macht morgens mit frischer Geduld weiter
  for (const id of state.queue) {
    const b = state.boats[id];
    if (!b) continue;
    b.waitingSince = 0;
    if (b.atBuoy) b.atBuoySince = 0;
    b.overnight = (b.overnight || 0) + 1;
  }
  state.queue.sort((a, b) => (state.boats[b]?.overnight || 0) - (state.boats[a]?.overnight || 0));
  startDay(state, ctx, events);
  if (canAdvanceStage(state, ctx).ok) events.push({ type: 'stageReady', stage: state.stage + 1 });
}
