// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Anmeldung per Funk (P28, docs/funk-anmeldung.md): Reservierungen frei gehaltener Boxen.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { announceFlotilla } from './flottillen.js';
import { nightlyFee, addIncome } from './hafengeld.js';
import { availableBerths, fits, hookWhyNotFit, berthScore, berthAvailable, isFree, whyNotFit } from './liegeplaetze.js';

// Anmeldung per Funk (P28, docs/funk-anmeldung.md)
//
// Ab der Bürostufe mit 'anmeldung' melden sich morgens ein bis zwei der heute erwarteten Boote
// per Funk an (boat.funk = { platz: null }). Der Spieler kann ihnen eine passende Box frei halten
// (reserveBerth): Bis das Boot da ist, passt kein anderes Boot hinein (hookWhyNotFit, Grund 'funk'),
// das Schild am Platz steht auf rot. Kommt das Boot, fährt es ohne Halt an der Boje direkt hinein
// und zahlt einen Bonus (rules.funk.bonusShare des Liegegelds einer Nacht ohne Wünsche) und gibt
// rules.funk.rating Anker mehr. Legt der Spieler es woanders hin, verfällt die Reservierung ohne Bonus.
// Die Auswahl verbraucht keinen Spielzufall (Hash aus Seed und Tag), damit Spielstände und das
// Balancing gleich bleiben.

/** Feste Zahl von 0 bis unter 1 aus Seed, Tag und Salz (verbraucht keinen Zufall). */
export function hash01(state, salt) {
  let h = (state.seed >>> 0) ^ Math.imul(state.day + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Ist die Anmeldung per Funk freigeschaltet (Bürostufe) und gibt es die Regel? */
export function announcementsOpen(state, ctx) {
  return !!ctx.rules.funk && state.office >= (ctx.rules.office?.announce ?? Infinity);
}

/** Morgens: ein bis zwei der heute erwarteten Boote melden sich an (nur Gäste, die nicht zu früh kommen). */
export function announce(state, ctx, events) {
  if (!announcementsOpen(state, ctx)) return;
  const f = ctx.rules.funk;
  const ab = (f.leadShare ?? 0) * ctx.rules.dayLength;
  // Schon angemeldete Boote (seltener Besuch, P40) zählen nicht mit
  const pool = state.upcoming.filter((b) => !b.stationed && !b.flotte && !b.funk && b.arriveAt >= ab);
  // Eine Flottille (P32) meldet sich immer an, als Gruppe
  announceFlotilla(state, ctx, events);
  if (!pool.length) return;
  const n = Math.min(pool.length, hash01(state, 1) < (f.twoShare ?? 0) ? 2 : 1);
  const ids = [];
  for (let i = 0; i < n; i++) {
    const rest = pool.filter((b) => !b.funk);
    const b = rest[Math.floor(hash01(state, 2 + i) * rest.length)];
    b.funk = { platz: null };
    ids.push(b.id);
  }
  events.push({ type: 'announced', boatIds: ids });
}

/** Angemeldete Boote des Tages, die noch nicht liegen (erwartet oder an der Boje), nach Ankunft sortiert. */
export function announcedBoats(state) {
  const out = state.upcoming.filter((b) => b.funk);
  for (const id of state.queue) if (state.boats[id]?.funk) out.push(state.boats[id]);
  return out.sort((a, b) => a.arriveAt - b.arriveAt);
}

/** Welches angemeldete Boot hat diese Box frei gehalten bekommen? (oder null) */
export function reservedFor(state, berthId) {
  for (const b of state.upcoming || []) if (b.funk?.platz === berthId) return b;
  for (const id of state.queue || []) {
    const b = state.boats[id];
    if (b?.status === 'waiting' && b.funk?.platz === berthId) return b;
  }
  return null;
}

function announcedBoat(state, boatId) {
  const id = Number(boatId);
  const b = state.upcoming.find((x) => x.id === id) ?? state.boats[id];
  if (!b || !b.funk || (b.status !== 'expected' && b.status !== 'waiting')) return null;
  return b;
}

/**
 * Boxen, die man einem angemeldeten Boot frei halten kann, die beste zuerst (Wünsche, Komfort, knapp):
 * frei oder gerade beim Ablegen (der Gast reist heute ab), das Boot passt, kein anderes Boot hat sie.
 */
export function reservableBerths(state, ctx, boatId) {
  const boat = announcedBoat(state, boatId);
  if (!boat) return [];
  return availableBerths(state, ctx)
    .filter((b) => !state.berths[b.id] && fits(boat, b, ctx.rules, state.stage) && !hookWhyNotFit(state, ctx, boat, b))
    .sort((a, b) => berthScore(state, ctx, boat, b) - berthScore(state, ctx, boat, a))
    .map((b) => b.id);
}

/** Box für ein angemeldetes Boot frei halten. Ohne berthId die beste. */
export function reserveBerth(state, ctx, boatId, berthId = null) {
  const events = [];
  const boat = announcedBoat(state, boatId);
  if (!boat) return { ok: false, reason: 'notAnnounced', events };
  if (boat.funk.platz && boat.funk.platz === berthId) return { ok: true, berthId, events };
  const alt = boat.funk.platz;
  boat.funk.platz = null;                       // die eigene alte Box zählt beim Suchen nicht
  const frei = reservableBerths(state, ctx, boat.id);
  const ziel = berthId ?? frei[0];
  if (!ziel || !frei.includes(ziel)) {
    boat.funk.platz = alt;
    return { ok: false, reason: berthId ? 'notReservable' : 'noFreeBerth', events };
  }
  boat.funk.platz = ziel;
  if (alt) events.push({ type: 'reservationReleased', boatId: boat.id, berthId: alt, reason: 'moved' });
  events.push({ type: 'reserved', boatId: boat.id, berthId: ziel });
  return { ok: true, berthId: ziel, events };
}

/** Frei gehaltene Box wieder freigeben (der Spieler braucht sie doch). Ohne Folgen für die Bewertung. */
export function releaseBerth(state, ctx, boatId) {
  const events = [];
  const boat = announcedBoat(state, boatId);
  if (!boat?.funk?.platz) return { ok: false, events };
  dropReservation(boat, events, 'released');
  return { ok: true, events };
}

export function dropReservation(boat, events, reason) {
  if (!boat?.funk?.platz) return;
  events.push({ type: 'reservationReleased', boatId: boat.id, berthId: boat.funk.platz, reason });
  boat.funk.platz = null;
}

/** Nach einem Stufenausbau: Reservierungen auf Plätzen, die es nicht mehr gibt, fallen weg. */
export function dropVanishedReservations(state, ctx, events) {
  for (const b of announcedBoats(state)) {
    const berth = ctx.berthById[b.funk.platz];
    if (b.funk.platz && (!berth || !berthAvailable(state, berth) || !fits(b, berth, ctx.rules, state.stage))) dropReservation(b, events, 'rebuild');
  }
}

/** Frei gehaltene Box des Boots, wenn sie jetzt frei ist und es hineinpasst, sonst null. */
export function reservedBerthReady(state, ctx, boat) {
  const id = boat?.funk?.platz;
  if (!id) return null;
  const berth = ctx.berthById[id];
  if (!berth || !berthAvailable(state, berth) || !isFree(state, id)) return null;
  if (whyNotFit(boat, berth, ctx.rules, state.stage) || hookWhyNotFit(state, ctx, boat, berth)) return null;
  return id;
}

/** Wartet das Boot an der Boje auf seine frei gehaltene Box (die gerade noch abgelegt wird)? */
export function waitsForReservation(state, ctx, boat) {
  const id = boat?.funk?.platz;
  if (!id) return false;
  const berth = ctx.berthById[id];
  return !!berth && berthAvailable(state, berth);
}

/** Bonus, wenn das Boot in seine frei gehaltene Box einläuft (Anteil des Liegegelds einer Nacht ohne Wünsche). */
export function reservationBonus(state, ctx, boat) {
  return boat ? Math.round(nightlyFee(state, ctx, boat, 0) * (ctx.rules.funk?.bonusShare ?? 0)) : 0;
}

/** Beim Anlegen: eigene Box -> Bonus, andere Box -> Reservierung verfällt. Gibt das Bonus-Ereignis zurück. */
export function keepReservation(state, ctx, boat, berthId, events) {
  if (!boat.funk) return null;
  if (!boat.funk.platz) return null;
  if (boat.funk.platz !== berthId) { dropReservation(boat, events, 'elsewhere'); return null; }
  boat.funk.kept = true;
  const amount = reservationBonus(state, ctx, boat);
  addIncome(state, amount, 'liegegeld', 'funk');
  boat.funk.bonus = amount;
  return { type: 'reservationKept', boatId: boat.id, berthId, amount };
}
