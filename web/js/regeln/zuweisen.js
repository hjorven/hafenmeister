// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Zuweisen: Festmachen, Wunschplätze, Platzwert, Hafenbüro mit Vorschlägen und Automatik, Umlegen.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { isShortStay, offerWishMet, selfBerth } from './ankuenfte.js';
import { flotillaMoored, flotillaTargets, jettyOf, flotillaExpect } from './flottillen.js';
import { keepReservation, waitsForReservation } from './funk-anmeldung.js';
import { chargeFee, facilityCapacity, walkShare, nightlyFee } from './hafengeld.js';
import { berthAvailable, isFree, whyNotFit, hookWhyNotFit, availableBerths, fits, berthHas, fittingBerths, berthWishHits } from './liegeplaetze.js';
import { modifiers } from './modifikatoren.js';
import { raftInner, raftWhyNot, raftPenalty, raftBlocked, isRaftBerth } from './paeckchen.js';
import { rateBoat } from './ruf.js';
import { heute } from './tagesabschluss.js';

// Zuweisen

// hand: Der Spieler hat die Box selbst gewählt (Ziehen, Antippen). Tagesziele zählen nur solche Boote.
// wer: Wer hat den Platz gewählt? 'spieler', 'leitstelle' oder 'selbst' (Gast sucht selbst, Anmeldung). Zählt
// je Tag in heute(state).zuweisung (P93: wie viel weist der Spieler ab der Leitstelle noch selbst zu?).
export function moor(state, ctx, boat, berthId, events, hand = false, wer = 'selbst') {
  state.queue = state.queue.filter((id) => id !== boat.id);
  const kept = keepReservation(state, ctx, boat, berthId, events);
  boat.status = 'moored';
  boat.berthId = berthId;
  boat.waitingSince = null;
  boat.waitSpot = null;
  boat.snug = !boat.stationed && isSnug(state, ctx, boat, ctx.berthById[berthId]);
  state.berths[berthId] = boat.id;
  if (!boat.stationed) {
    const h = heute(state);
    h.angelegt++;
    h.zuweisung ??= { spieler: 0, leitstelle: 0, selbst: 0 };
    h.zuweisung[wer] = (h.zuweisung[wer] || 0) + 1;
  }
  const ev = { type: 'moored', boatId: boat.id, berthId };
  // Spätankömmling (P53): noch in der Nacht aufgenommen; die Nacht wartet, bis er sichtbar fest ist
  if (boat.spaet === state.day && state.phase === 'evening') {
    boat.spaetDank = true;
    if (ctx.ansichtMeldetFest?.()) boat.spaetFest = false;
    ev.spaet = true;
  }
  // Päckchen (P27): außen höchstens rules.raft.maxNights Nächte, beide Crews merken es sich
  const inner = raftInner(berthId);
  if (inner) {
    boat.paeckchen = inner;
    if (boat.nights > 0) boat.nights = Math.min(boat.nights, ctx.rules.raft?.maxNights ?? 1);
    const innen = state.boats[state.berths[inner]];
    if (innen) innen.paeckchenInnen = true;
    ev.paeckchen = inner;
    if (innen) ev.innen = innen.id;
  }
  if (hand) ev.hand = true;
  if (boat.snug) ev.passgenau = true;
  if (boat.flotte) ev.flotte = boat.flotte.id;
  events.push(ev);
  const seen = (state.logbook[boat.typeId] ||= []);
  const key = boat.modelId ?? boat.typeId;
  if (!seen.includes(key)) {
    seen.push(key);
    events.push({ type: 'logbookNew', typeId: boat.typeId, modelId: boat.modelId, boatId: boat.id });
  }
  // Kurzhalt: Ablegezeit ab jetzt, spätestens kurz vor Abend (wer abends noch einfährt, bleibt kurz)
  if (isShortStay(boat)) {
    const { dayLength, eveningLength } = ctx.rules;
    const sh = ctx.rules.shortStay || {};
    const want = state.clock + (boat.stay ?? 0.2) * dayLength;
    const latest = state.phase === 'day' ? dayLength * (sh.latest ?? 0.97) : dayLength + eveningLength - 2;
    boat.leaveClock = Math.round(Math.max(state.clock + 5, Math.min(want, latest)) * 10) / 10;
    boat.moorDay = state.day;
    // Mit 3D-Ansicht läuft die Uhr erst, wenn das Boot sichtbar fest ist (shortStayDocked); die Anfahrt
    // von Boje oder Ankerfeld kann länger dauern als der ganze Halt
    if (ctx.ansichtMeldetFest?.()) { boat.wartetFest = true; boat.mooredClock = state.clock; }
  }
  // Wie im echten Hafen: Das Liegegeld für die kommende Nacht wird gleich nach dem Anlegen fällig.
  if (!boat.stationed) chargeFee(state, ctx, boat, modifiers(state, ctx), events);
  if (kept) events.push(kept);
  flotillaMoored(state, ctx, boat, events);
}

/**
 * Weist einem wartenden Boot einen Platz zu. Ohne Angabe gilt das als Handlung des Spielers
 * ('moored' mit hand: true); "Einfahren lassen" übergibt { hand: false }.
 * @returns {{ ok: boolean, reason?: string, events: object[] }}
 */
export function assign(state, ctx, boatId, berthId, { hand = true } = {}) {
  const events = [];
  const boat = state.boats[boatId];
  const berth = ctx.berthById[berthId];
  if (!boat || boat.status !== 'waiting') return { ok: false, reason: 'notWaiting', events };
  if (!berth || !berthAvailable(state, berth)) return { ok: false, reason: 'noBerth', events };
  if (!isFree(state, berthId)) return { ok: false, reason: 'occupied', events };
  const why = berth.raft ? raftWhyNot(state, ctx, boat, berthId) : whyNotFit(boat, berth, ctx.rules, state.stage) || hookWhyNotFit(state, ctx, boat, berth);
  if (why) return { ok: false, reason: why, events };
  // Vom Spieler eingewiesen, auch über "Einfahren lassen" (Bewertungsbonus rules.handAssignBonus);
  // Tagesziele zählen nur hand (selbst gewählte Box)
  boat.byHand = true;
  moor(state, ctx, boat, berthId, events, hand, 'spieler');
  return { ok: true, events };
}

/**
 * Passgenau (Review A6): Die Box ist höchstens rules.snug.share (ein Fünftel) länger als das
 * Boot selbst, wie beim Tagesziel "passgenau einweisen". Zählt nur, wenn es im Hafen auch
 * passende Boxen gibt, die zu groß wären, sonst gibt es nichts zu entscheiden. So ist nicht jede
 * Box der kleinsten Klasse passgenau: Ein 6,5-m-Boot in der 9-m-Box ist es nicht, ein 8,5-m-Boot schon.
 */
export function isSnug(state, ctx, boat, berth) {
  const snug = ctx.rules.snug;
  if (!snug || !berth || !boat || !(boat.length > 0)) return false;
  const limit = boat.length * (1 + snug.share) + 1e-9;
  if (berth.maxLength > limit) return false;
  return availableBerths(state, ctx).some((b) => !b.reserved && b.maxLength > limit && fits(boat, b, ctx.rules, state.stage));
}

/** Platz-Wünsche (zum Beispiel Strom), die dieser Platz für das Boot erfüllt. */
export function berthWishesMet(state, ctx, boat, berth) {
  const bw = ctx.rules.berthWishes || {};
  return boat.wishes.filter((w) => bw[w] && berthHas(state, ctx, berth, bw[w]));
}

/**
 * Freie passende Plätze, die mindestens einen Platz-Wunsch des Boots erfüllen (leuchten beim
 * Zuweisen gold).
 */
export function wishBerths(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat) return [];
  // Flottille (P32): gold leuchten die Plätze am Steg, an dem die Gruppe zusammen liegen kann
  const ziel = ctx.rules.flotilla ? flotillaTargets(state, ctx, boat) : null;
  if (ziel) return fittingBerths(state, ctx, boatId).filter((id) => ziel.has(jettyOf(ctx.berthById[id])));
  return fittingBerths(state, ctx, boatId).filter((id) => berthWishesMet(state, ctx, boat, ctx.berthById[id]).length > 0);
}

/**
 * Gold nur für die besten Plätze (Welle 1 anlegen C5/I4, W2-17): Erfüllen mehr als die Hälfte der passenden
 * Plätze einen Wunsch (ab Stufe 4 oft alle, weil jede Box Strom hat), verliert Gold seine Bedeutung. Dann bleiben
 * nur die `anzahl` besten nach dem Platzwert gold (mehr Anker, dann mehr Liegegeld, dann die Reihenfolge der
 * Wunschliste), die übrigen leuchten türkis wie jeder passende Platz. Sonst bleibt die Wunschliste, wie sie ist.
 * Rein: gold und passend sind Platz-id-Listen, wert(id) liefert { anchors, fee } oder null.
 */
export const BESTE_GOLD = 3;
export function besteWunschPlaetze(gold, passend, wert, anzahl = BESTE_GOLD) {
  const g = Array.isArray(gold) ? gold : [];
  const p = Array.isArray(passend) ? passend : [];
  if (g.length <= anzahl || g.length * 2 <= p.length) return [...g];
  const bewertet = g.map((id, i) => {
    const w = (typeof wert === 'function' ? wert(id) : null) || {};
    return { id, i, a: Number.isFinite(w.anchors) ? w.anchors : 0, f: Number.isFinite(w.fee) ? w.fee : 0 };
  });
  bewertet.sort((x, y) => (y.a - x.a) || (y.f - x.f) || (x.i - y.i));
  return bewertet.slice(0, anzahl).map((x) => x.id);
}

/**
 * Was ein Platz für ein Boot bringt (Review A3, Bed P2): Liegegeld der ersten Nacht mit
 * Wunschbonus, die erwartete Bewertung in Ankern, ob er passgenau ist und welche Wünsche er
 * erfüllt. Versorgungswünsche (WC, Dusche, Essen, Diesel) zählen, solange heute noch Kapazität frei ist.
 * Ohne berthId: der Mittelwert über die freien passenden Plätze ist nicht gemeint, sondern der
 * Wert ohne Platz-Wünsche (für die Bootskarte "zahlt etwa").
 */
export function berthValue(state, ctx, boatId, berthId = null) {
  const boat = state.boats[boatId];
  if (!boat) return null;
  const berth = berthId != null ? ctx.berthById[berthId] : null;
  const bw = ctx.rules.berthWishes || {};
  const served = state.served || {};
  const met = [];
  const far = [];
  const full = [];
  let weight = 0;
  const mods = modifiers(state, ctx);
  for (const w of boat.wishes) {
    let ok = false;
    if (bw[w]) ok = !!berth && berthHas(state, ctx, berth, bw[w]);
    else if (ctx.rules.offerWishes?.[w]) ok = offerWishMet(ctx, w, mods);
    else {
      ok = (served[w] || 0) < facilityCapacity(state, ctx, w);
      if (!ok && facilityCapacity(state, ctx, w) > 0) full.push(w); // gebaut, aber heute voll
    }
    if (!ok) continue;
    met.push(w);
    const weg = walkShare(state, ctx, berth, w);
    weight += weg.share;
    if (weg.far) far.push(w);
  }
  // Päckchen (P27): außen nur der Anteil rules.raft.fee, beide Crews geben weniger Anker
  const raft = !!berth?.raft;
  // Bojenfeld (P36): an der Boje nur der Anteil feeFactor
  const night = nightlyFee(state, ctx, boat, met.length, mods.priceFactor * (raft ? ctx.rules.raft?.fee ?? 1 : 1) * (berth?.feeFactor ?? 1));
  // Kurzhalter zahlen das Tagesliegegeld (Anteil vom Nachtpreis), wie chargeFee
  const fee = isShortStay(boat) ? Math.max(1, Math.round(night * (ctx.rules.shortStay?.fee ?? 0.5))) : night;
  const snug = !!berth && isSnug(state, ctx, boat, berth);
  const probe = { ...boat, wishesMet: boat.wishesMet + weight, wishesTotal: boat.wishesTotal + boat.wishes.length, berthId: berth?.id ?? null, snug, byHand: true, paeckchen: raft ? berth.raft : boat.status === 'moored' && berth ? null : boat.paeckchen };
  // Liegt das Boot schon (Umlegen, P33): Liegegeld bleibt, das Umlegen zählt für die Crew
  const relocate = boat.status === 'moored' && !!berth;
  let malus = 0;
  if (relocate) {
    probe.umgelegt = (boat.umgelegt || 0) + 1;
    malus = Math.round((relocatePenalty(ctx, probe) - relocatePenalty(ctx, boat)) * 100) / 100;
  }
  // Flottille (P32): zusammen mit der Gruppe oder getrennt
  const flotte = boat.flotte && berth && ctx.rules.flotilla ? flotillaExpect(state, ctx, boat, berth) : null;
  if (flotte) probe.flotte = { ...boat.flotte, zusammen: flotte.zusammen };
  const anchors = rateBoat(ctx, probe, mods.ratingBonus);
  const out = { fee, wishesMet: met, wishes: [...boat.wishes], anchors, snug, comfort: (berth?.comfort || 0) > 0, far, full };
  if (berth && boat.lieblingsplatz != null && berth.id === boat.lieblingsplatz) out.lieblingsplatz = true;   // P25
  if (flotte) out.flotte = { ...flotte, wert: flotte.zusammen ? ctx.rules.flotilla.together : -ctx.rules.flotilla.apart };
  if (raft) Object.assign(out, { paeckchen: berth.raft, malus: raftPenalty(ctx, probe) });
  if (relocate) Object.assign(out, { relocate: true, malus, mal: probe.umgelegt });
  return out;
}

/**
 * "Einfahren lassen": Ohne Hafenbüro nimmt das Boot dieselbe Box, die es sich selbst suchen
 * würde (selfBerth, ohne Wünsche). Ab der Bürostufe mit 'vorschlag' nimmt es den Vorschlag des
 * Büros (beste Box mit den meisten erfüllten Wünschen).
 */
export function autoEnter(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat || boat.status !== 'waiting') return { ok: false, reason: 'notWaiting', events: [] };
  const best = state.office >= (ctx.rules.office.propose ?? 0)
    ? officeProposal(state, ctx, boatId) ?? fittingBerths(state, ctx, boatId)[0]
    : selfBerth(state, ctx, boatId);
  if (!best) return { ok: false, reason: 'noFreeBerth', events: [] };
  return assign(state, ctx, boatId, best, { hand: false });
}

/**
 * Vorschläge des Hafenbüros für alle Wartenden (ab der Bürostufe mit 'vorschlag'): Wer zuerst
 * kam, bekommt die beste freie Box; jede Box wird nur einmal vorgeschlagen. Für Sonderfälle macht
 * das Büro keinen Vorschlag und hält ihnen auch keine Box frei. Liefert { bootId: platzId }.
 */
export function officeProposals(state, ctx) {
  const out = {};
  if (state.office < (ctx.rules.office.propose ?? Infinity)) return out;
  const vergeben = new Set();
  for (const id of state.queue) {
    const boat = state.boats[id];
    if (!boat || boat.status !== 'waiting' || waitsForReservation(state, ctx, boat)) continue;
    const fitting = fittingBerths(state, ctx, id);
    // Für eine Flottille schlägt das Büro trotzdem vor (Steg der Gruppe), weist aber nicht selbst zu
    const sonder = fitting.length ? officeSpecialCase(state, ctx, id, fitting) : null;
    if (!fitting.length || (sonder && sonder !== 'flottille')) continue;
    const frei = fitting.find((p) => !vergeben.has(p));
    if (!frei) continue;
    out[id] = frei;
    vergeben.add(frei);
  }
  return out;
}

/** Vorschlag des Hafenbüros für ein wartendes Boot (officeProposals) oder null. */
export function officeProposal(state, ctx, boatId) {
  return officeProposals(state, ctx)[boatId] ?? null;
}

/** Automatik des Hafenbüros für eine Größenklasse an oder aus (state.officeAuto, Standard an). */
export function setOfficeAuto(state, size, on) {
  state.officeAuto = { ...(state.officeAuto || {}), [size]: !!on };
  return { ok: true, events: [{ type: 'officeAuto', size, on: !!on }] };
}

/**
 * Muss der Spieler Boote dieser Klasse selbst zuweisen (sonst fahren sie selbst ein)? Sonderfälle
 * (officeSpecialCase) bleiben immer beim Spieler. Für Tagesziele und Hinweise.
 */
export function handAssignFor(state, ctx, size) {
  return !officeAutoFor(state, ctx, size);
}

/** Muss der Spieler das Liegegeld von Booten dieser Klasse selbst einstreichen? */
export function handCollectFor(state, ctx, size) {
  const o = ctx.rules.office;
  return !(state.office >= o.autoCollect && (!o.autoCollectSizes || o.autoCollectSizes.includes(size)));
}

/** Weist das Büro Boote dieser Größenklasse selbst zu? */
export function officeAutoFor(state, ctx, size) {
  return officeAutomatic(state, ctx) && state.officeAuto?.[size] !== false;
}

/**
 * Sonderfall fürs Hafenbüro (plan.md Abschnitt 3): Die Automatik lässt diese Boote dem Spieler.
 * Liefert den Grund oder null: 'mehrrumpf' | 'gross' | 'sondergast' | 'einzigerPlatz'.
 * Welche Fälle zählen, steht in ECONOMY.hafenbuero.sonderfaelle (rules.office.special).
 */
export function officeSpecialCase(state, ctx, boatId, fitting = null) {
  const sp = ctx.rules.office?.special;
  const boat = state.boats[boatId];
  if (!sp || !boat || boat.stationed) return null;
  if (sp.kinds?.includes(boat.kind)) return 'mehrrumpf';
  if (sp.sizes?.includes(boat.size)) return 'gross';
  if (sp.specialGuests && boat.special) return 'sondergast';
  // Flottille (P32): die Gruppe soll zusammen liegen, das entscheidet der Spieler (mit frei gehaltener Box nicht)
  if (sp.flotilla && boat.flotte && !boat.funk?.platz && ctx.rules.flotilla) return 'flottille';
  // Nur noch eine passende Box: jedes Mal neu bewertet. Ist sie belegt, gibt es nichts zu
  // entscheiden; werden mehr frei, ist das Boot wieder ein Standardfall für die Leitstelle.
  // Warten mehrere Boote auf dieselbe Box, gibt die Leitstelle sie dem, der am längsten wartet
  // (Entscheidung 13.11.: keine leere Box, während Boote warten).
  const f = sp.onlyBerth ? (fitting ?? fittingBerths(state, ctx, boatId)) : null;
  if (f?.length === 1 && wartendeAufBox(state, ctx, f[0], boatId) === 0) return 'einzigerPlatz';
  return null;
}

/** Wie viele andere wartende Boote passen in diese Box? */
export function wartendeAufBox(state, ctx, berthId, ausser) {
  let n = 0;
  for (const id of state.queue) {
    if (id === ausser || state.boats[id]?.status !== 'waiting') continue;
    if (fittingBerths(state, ctx, id).includes(berthId)) n++;
  }
  return n;
}

/** Hat das Hafenbüro die Automatik (Stufe mit 'automatik')? */
export function officeAutomatic(state, ctx) {
  return state.office >= ctx.rules.office.autoAssign;
}

/**
 * Weist wartenden Booten den besten freien Platz zu. Das Hafenbüro (standardOnly) lässt dabei
 * Sonderfälle aus; ohne Option (Hafen schauen, Tests) bekommt jedes Boot seinen Platz.
 */
export function autoAssign(state, ctx, { standardOnly = false } = {}) {
  const events = [];
  for (const id of [...state.queue]) {
    if (waitsForReservation(state, ctx, state.boats[id])) continue;
    const fitting = fittingBerths(state, ctx, id);
    if (!fitting.length) continue;
    if (standardOnly) {
      const b = state.boats[id];
      if (state.officeAuto?.[b.size] === false) continue;
      const why = officeSpecialCase(state, ctx, id, fitting);
      if (why) continue;
    }
    leitstelleMoor(state, ctx, state.boats[id], fitting, events);
  }
  return events;
}

/**
 * Die Leitstelle legt ein Boot auf den besten Platz nach berthScore (fitting[0]). Hat sie dabei einen Platz-Wunsch
 * nicht erfüllt, obwohl ein anderer freier Platz ihn erfüllt hätte (zum Beispiel weil der Belegungsplan den Steg
 * einer anderen Gruppe gibt), merkt sich das Boot das (boat.leitstelleStatt, P93): Die Wunschreihe über dem Boot
 * zeigt dann ein kleines Zeichen, die Bootskarte nennt den besseren Platz. Kein Abzug, nur ein Hinweis.
 */
export function leitstelleMoor(state, ctx, boat, fitting, events) {
  const chosen = fitting[0];
  const treffer = (id) => berthWishHits(state, ctx, boat, ctx.berthById[id]);
  const hier = treffer(chosen);
  let besser = null, bestN = hier;
  for (const id of fitting) {
    const n = treffer(id);
    if (n > bestN) { bestN = n; besser = id; }
  }
  if (besser) boat.leitstelleStatt = { platz: besser, wuensche: bestN - hier };
  else delete boat.leitstelleStatt;
  moor(state, ctx, boat, chosen, events, false, 'leitstelle');
  if (besser) {
    const ev = events.find((e) => e.type === 'moored' && e.boatId === boat.id);
    if (ev) ev.leitstelleStatt = besser;
    if (!boat.stationed) { const z = heute(state).zuweisung; z.statt = (z.statt || 0) + 1; }
  }
}

/**
 * Spieler hält ein wartendes Boot fest (ausgewählt, im Schlepp): es fährt nicht von selbst ein.
 * opts.geduld === false (Einstieg, features/einstieg.js): Solange es gehalten wird, läuft auch seine
 * Geduld nicht ab, sonst führe es weiter, während ein neuer Spieler noch liest. Beim Loslassen
 * zählt die Geduld von vorn (geduldAb).
 */
export function holdBoat(state, boatId, held = true, opts = {}) {
  const b = state.boats[boatId];
  if (!b || b.status !== 'waiting') return;
  b.held = !!held;
  if (held && opts.geduld === false) b.geduldRuht = true;
  else if (!held && b.geduldRuht) { delete b.geduldRuht; b.geduldAb = state.clock; }
}

/**
 * Bestandteile einer Bewertung, damit Gästebuch und Oberfläche sie erklären können:
 * base (aus den Wünschen), comfort (Platzart), special (Sondergast), bonus (Services, Ereignisse),
 * penalty (Abzug, zum Beispiel ungeschützter Platz bei Sturm), missed ({ wunsch: Nächte ohne }),
 * value (Ergebnis wie rateBoat).
 */
/** Abzug in Ankern, weil die Crew öfter umgelegt wurde, als sie hinnimmt (P33, rules.relocate). */
export function relocatePenalty(ctx, boat) {
  const r = ctx.rules.relocate;
  if (!r || !boat) return 0;
  return Math.max(0, (boat.umgelegt || 0) - (r.free ?? 1)) * (r.rating || 0);
}

/**
 * Kann dieses liegende Boot gerade umgelegt werden (P33)? Nur Gäste, die sichtbar in ihrer Box
 * liegen: nicht auf Tagestörn, keine Dauerlieger, Fischer oder Retter (deren Plätze verwalten
 * eigene Module).
 */
export function canRelocate(state, boatId) {
  const boat = state.boats[boatId];
  return !!boat && boat.status === 'moored' && !boat.stationed && !boat.trip?.away && boat.berthId != null && !raftBlocked(state, boat.berthId);
}

/** Freie Boxen, in die ein liegender Gast umgelegt werden kann (die beste zuerst, ohne seine eigene). */
export function relocateTargets(state, ctx, boatId) {
  if (!canRelocate(state, boatId)) return [];
  const own = state.boats[boatId].berthId;
  return fittingBerths(state, ctx, boatId).filter((id) => id !== own);
}

/**
 * Liegenden Gast in eine andere freie Box umlegen (verholen, P33, F4). Er behält Nächte und
 * Rechnung: Bezahltes Liegegeld bleibt, offenes bleibt offen. Wünsche an den Platz (Strom) gelten
 * ab dem nächsten Morgen für die neue Box. Passgenau gilt neu. Jedes Umlegen zählt für die Crew
 * (boat.umgelegt); ab dem zweiten Mal sinkt ihre Bewertung (rules.relocate).
 * opts.grund: 'hand' (Spieler zieht), 'dauer' (Dauerlieger kommt zurück), 'umbau' (Stufenausbau)
 * opts.zaehlt: false = zählt nicht (zum Beispiel Sturm: das Verholen schützt die Crew)
 * @returns {{ ok: boolean, reason?: string, events: object[] }}
 */
export function relocateGuest(state, ctx, boatId, berthId, { grund = 'hand', zaehlt = true, unterwegs = false } = {}) {
  const events = [];
  const boat = state.boats[boatId];
  if (!boat || boat.status !== 'moored' || boat.berthId == null) return { ok: false, reason: 'notMoored', events };
  if (boat.stationed) return { ok: false, reason: 'stationed', events };
  if (boat.trip?.away && !unterwegs) return { ok: false, reason: 'away', events };
  if (berthId === boat.berthId) return { ok: false, reason: 'same', events };
  if (raftBlocked(state, boat.berthId)) return { ok: false, reason: 'raftOuter', events };
  const berth = ctx.berthById[berthId];
  if (!berth || !berthAvailable(state, berth) || berth.raft) return { ok: false, reason: 'noBerth', events };
  if (!isFree(state, berthId)) return { ok: false, reason: 'occupied', events };
  const why = whyNotFit(boat, berth, ctx.rules, state.stage) || hookWhyNotFit(state, ctx, boat, berth);
  if (why) return { ok: false, reason: why, events };
  const from = boat.berthId;
  if (state.berths[from] === boat.id) delete state.berths[from];
  state.berths[berthId] = boat.id;
  boat.berthId = berthId;
  boat.snug = isSnug(state, ctx, boat, berth);
  delete boat.leitstelleStatt;   // P93: der Spieler hat selbst umgelegt, das Zeichen der Leitstelle gilt nicht mehr
  // Aus dem Päckchen in eine Box verholt (P27): der Abzug der äußeren Crew entfällt
  const ausPaeckchen = isRaftBerth(from);
  if (ausPaeckchen) boat.paeckchen = null;
  const vorher = relocatePenalty(ctx, boat);
  if (zaehlt && !ausPaeckchen) boat.umgelegt = (boat.umgelegt || 0) + 1;
  const malus = Math.round((relocatePenalty(ctx, boat) - vorher) * 100) / 100;
  const ev = { type: 'relocated', boatId: boat.id, from, to: berthId, guest: true, grund, mal: boat.umgelegt || 0 };
  if (malus > 0) ev.malus = malus;
  if (boat.snug) ev.passgenau = true;
  if (ausPaeckchen) ev.ausPaeckchen = raftInner(from);
  events.push(ev);
  flotillaMoored(state, ctx, boat, events);
  for (const fn of ctx.hooks.relocate || []) fn({ state, ctx, boat, from, to: berthId, grund, events });
  return { ok: true, events };
}
