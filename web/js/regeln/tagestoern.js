// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Tagestörn und Fangfahrt (Box bleibt reserviert) und fest stationierte Boote (Dauerlieger).
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { random } from '../random.js';
import { makeBoat } from './ankuenfte.js';
import { hash01 } from './funk-anmeldung.js';
import { mooredBoats } from './hafengeld.js';
import { berthAvailable, isFree, whyNotFit } from './liegeplaetze.js';
import { raftBlocked } from './paeckchen.js';
import { moor } from './zuweisen.js';

// Tagestörn: Gäste mit mehreren Nächten fahren tagsüber hinaus, die Box bleibt reserviert

export function planTrips(state, ctx, mods, winter) {
  const t = ctx.rules.trips;
  for (const boat of mooredBoats(state)) if (boat.trip) boat.trip = null;
  if (!t || winter || mods.seaArrivals === false) return;
  for (const boat of mooredBoats(state)) {
    // Bootsgeschichten können Anteil und Zeiten je Boot vorgeben (boat.tripPlan, zum Beispiel Angler früh
    // raus); Regattaboote fahren auch am letzten Tag vor der Abreise (minNights 1)
    const p = boat.tripPlan || t;
    if (boat.stationed || boat.nights < (p.minNights ?? 2) || boat.special || boat.paeckchen) continue;
    if (random(state) >= (p.chance ?? t.chance)) continue;
    const at = (range) => Math.round((range[0] + random(state) * (range[1] - range[0])) * ctx.rules.dayLength);
    boat.trip = { out: at(p.out ?? t.out), back: at(p.back ?? t.back), away: false };
    if (p.regatta) boat.trip.regatta = true;
  }
  planFishing(state, ctx);
}

/**
 * Fangfahrt: Fischkutter an fest vergebenen Plätzen laufen früh aus und kommen mittags zurück
 * (rules.fishing aus ECONOMY.fangfahrt). Der Platz bleibt ihrer, Pacht und Geld ändern sich nicht.
 * Die Auswahl verbraucht keinen Spielzufall (hash01), damit Spielstände und das Balancing gleich bleiben.
 */
function planFishing(state, ctx) {
  const f = ctx.rules.fishing;
  if (!f) return;
  for (const boat of mooredBoats(state)) {
    if (!boat.stationed || boat.dauer || ctx.typeById[boat.typeId]?.kind !== 'fischer') continue;
    if (!ctx.berthById[boat.berthId]?.reserved) continue;
    const n = Number(String(boat.id).replace(/\D/g, '')) || 0;
    if (hash01(state, 5000 + n) >= f.chance) continue;
    const at = (range, salt) => Math.round((range[0] + hash01(state, salt + n) * (range[1] - range[0])) * ctx.rules.dayLength);
    boat.trip = { out: at(f.out, 6000), back: at(f.back, 7000), away: false, fang: true };
  }
}

export function tripStep(state, ctx, events) {
  for (const boat of mooredBoats(state)) {
    const t = boat.trip;
    if (!t) continue;
    if (!t.away && !t.done && state.clock >= t.out && state.clock < t.back) {
      // Päckchen (P27): Wer außen liegt oder gerade ablegt, muss erst weg sein
      if (raftBlocked(state, boat.berthId)) continue;
      t.away = true;
      events.push({ type: 'tripOut', boatId: boat.id, berthId: boat.berthId });
    } else if (t.away && state.clock >= t.back) endTrip(boat, events);
  }
}

export function endTrip(boat, events) {
  if (!boat.trip?.away) return;
  boat.trip.away = false;
  boat.trip.done = true;
  events.push({ type: 'tripBack', boatId: boat.id, berthId: boat.berthId });
}

/**
 * Fest stationierte Einheit (Seenotretter, Polizei, Fischer) an einen Platz legen.
 * Sie reist nicht ab, hat keine Wünsche und zahlt jede Nacht eine feste Pacht.
 */
export function stationBoat(state, ctx, typeId, berthId, modelId = null) {
  const type = ctx.typeById[typeId];
  const berth = ctx.berthById[berthId];
  if (!type || !berth) return { ok: false, reason: 'unknown', events: [] };
  if (!berthAvailable(state, berth)) return { ok: false, reason: 'noBerth', events: [] };
  if (!isFree(state, berthId)) return { ok: false, reason: 'occupied', events: [] };
  const model = type.models.find((m) => m.id === modelId) || type.models[0] || null;
  const pick = (k) => (model && model[k] != null ? model[k] : type[k][0]);
  const boat = makeBoat({
    typeId,
    modelId: model ? model.id : null,
    name: model ? model.name : type.name,
    size: type.size,
    kind: type.kind,
    length: pick('length'),
    beam: pick('beam'),
    draft: pick('draft'),
    motor: type.motor,
    special: type.special,
    dayVisitors: type.dayVisitors,
    stationed: true,
    nights: null,
    status: 'waiting',
  });
  const why = whyNotFit(boat, berth, ctx.rules, state.stage);
  if (why) return { ok: false, reason: why, events: [] };
  boat.id = state.nextId++;
  state.boats[boat.id] = boat;
  const events = [];
  moor(state, ctx, boat, berthId, events);
  events.push({ type: 'stationed', boatId: boat.id, berthId });
  return { ok: true, boatId: boat.id, events };
}

/** Stationierte Einheit wieder abziehen. */
export function unstationBoat(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat || !boat.stationed) return { ok: false, events: [] };
  delete state.berths[boat.berthId];
  delete state.boats[boatId];
  return { ok: true, events: [{ type: 'unstationed', boatId, berthId: boat.berthId }] };
}
