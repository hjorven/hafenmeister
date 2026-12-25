// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Kasse und Ausbau: Ausgaben, Bauten, Services, Hafenbüro, Stufenausbau, Stegprojekte.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { regelAn } from '../data/herausforderungen.js';
import { guestInfo } from './abreise.js';
import { waitSpotCount, freeWaitSpot, selfBerth, turnAway } from './ankuenfte.js';
import { syncDredge } from './baggern.js';
import { dropVanishedReservations } from './funk-anmeldung.js';
import { mooredBoats, collect, waitingBoats } from './hafengeld.js';
import { berthAvailable, availableBerths, isFree, fits, hookWhyNotFit } from './liegeplaetze.js';
import { modifiers } from './modifikatoren.js';
import { isRaftBerth, raftInner } from './paeckchen.js';
import { reputation, ratingParts, pushRating } from './ruf.js';
import { heute } from './tagesabschluss.js';
import { endTrip } from './tagestoern.js';
import { relocateGuest, moor } from './zuweisen.js';

// Kasse und Ausbau

/** Bezahlt einen Betrag, wenn genug Geld da ist. */
export function spend(state, amount, zweck = 'bau') {
  if (!(amount >= 0) || state.money < amount) return false;
  state.money -= amount;
  if (amount > 0) {
    const a = heute(state).ausgaben;
    a[zweck] = (a[zweck] || 0) + amount;
  }
  return true;
}

/**
 * Bauprojekt oder Anlage bezahlen und eintragen, zum Beispiel build(state, 'steg-d', 4000) oder
 * build(state, 'mole', 9000, 3). Schaltet Plätze mit requires frei. Stufe 1 ist der erste Ausbau.
 */
export function build(state, projectId, cost, level = 1) {
  const current = state.buildings[projectId] || 0;
  if (current >= level) return { ok: false, reason: 'built' };
  if (!spend(state, cost)) return { ok: false, reason: 'money' };
  state.buildings[projectId] = level;
  return { ok: true, events: [{ type: 'built', id: projectId, level, cost }] };
}

/** Nächste Stufe eines Services (Toilette, Dusche ...) und ob sie gerade gekauft werden kann. */
export function facilityUpgrade(state, ctx, key) {
  const f = ctx.rules.facilities[key];
  if (!f) return null;
  const next = (state.facilities[key] || 0) + 1;
  if (f.cost[next] == null) return { key, level: next, available: false, reason: 'max' };
  const cost = f.cost[next];
  if (state.stage < f.fromStage[next]) return { key, level: next, cost, available: false, reason: 'stage' };
  if (state.money < cost) return { key, level: next, cost, available: false, reason: 'money' };
  return { key, level: next, cost, available: true };
}

export function upgradeFacility(state, ctx, key) {
  const u = facilityUpgrade(state, ctx, key);
  if (!u || !u.available) return { ok: false, reason: u ? u.reason : 'unknown' };
  spend(state, u.cost);
  state.facilities[key] = u.level;
  return { ok: true, events: [{ type: 'built', id: key, level: u.level, cost: u.cost }] };
}

export function upgradeOffice(state, ctx) {
  const o = ctx.rules.office;
  const next = state.office + 1;
  if (!o.cost[next]) return { ok: false, reason: 'max' };
  if (state.stage < o.fromStage[next]) return { ok: false, reason: 'stage' };
  // Herausforderung "Ohne Hafenbüro" (P42)
  if (regelAn(state, 'ohneBuero')) return { ok: false, reason: 'herausforderung' };
  if (!spend(state, o.cost[next])) return { ok: false, reason: 'money' };
  state.office = next;
  return { ok: true, events: [{ type: 'built', id: 'office', level: next, cost: o.cost[next] }] };
}

/** Stufe, in der das Abschlussziel der Region gilt (P67: rules.regionStage, ältere Regeln ohne: letzte Stufe). */
export function regionStage(ctx) {
  return Math.min(ctx.rules.maxStage, ctx.rules.regionStage ?? ctx.rules.maxStage);
}

/** true, solange der Spielstand in (oder über) der Abschlussstufe steht und die Region noch nicht abgeschlossen ist. */
function regionOffen(state, ctx) {
  // Kreativmodus (P45): keine Ziele, also auch keine Sperre bis zum Regionsabschluss (Entscheidung P70)
  if (state.modules?.kreativ?.an === true) return false;
  return !!ctx.rules.regionGoal && state.stage >= regionStage(ctx) && !state.regionDone;
}

/**
 * Ziel für die nächste Ausbaustufe und was noch fehlt ('guests', 'reputation', 'money', 'max' oder
 * 'region': über die Abschlussstufe der Region hinaus geht es erst nach dem Regionsabschluss, P67).
 */
export function canAdvanceStage(state, ctx) {
  const goal = ctx.rules.stageGoals[state.stage];
  if (!goal || state.stage >= ctx.rules.maxStage) return { ok: false, missing: ['max'] };
  // Ohne Regionsabschluss gibt es kein Ziel darüber (kein goal): Bauen, Hafenziel und Tipps zeigen dann
  // weiter das Abschlussziel der Region, wie heute in der letzten Stufe
  if (regionOffen(state, ctx)) return { ok: false, missing: ['region'] };
  const rep = reputation(state);
  const guests = goal.perStage ? state.stageGuests || 0 : state.guests;
  const missing = [];
  // Kreativmodus (P45, features/kreativ.js): ausbauen ohne Gäste- und Rufziel
  const kreativ = state.modules?.kreativ?.an === true;
  if (!kreativ && guests < goal.guests) missing.push('guests');
  if (!kreativ && rep < goal.reputation) missing.push('reputation');
  // Abfahrten der Inselfähre in dieser Stufe (P72, Ziel der Stufe 8 Fährhafen); zählt addStageFerries
  const ferries = state.stageFerries || 0;
  if (!kreativ && ferries < (goal.ferries || 0)) missing.push('ferries');
  if (state.money < goal.cost) missing.push('money');
  return { ok: missing.length === 0, missing, goal, guests, reputation: rep, ferries };
}

/**
 * Abschlussziel der Region in der letzten Stufe: Besuche großer Schiffe (zählt state.bigVisits),
 * Ruf und alle Plätze gebaut. Vorher { active: false }.
 */
export function regionGoal(state, ctx) {
  const goal = ctx.rules.regionGoal;
  if (!goal || state.stage < regionStage(ctx)) return { active: false, ok: false, missing: ['stage'] };
  const rep = reputation(state);
  const visits = state.bigVisits || 0;
  // Doppelboxen (P59) sind ein Umbau, keine fehlenden Plätze; zusammengelegte Einzelboxen auch nicht
  // Das Bojenfeld (P36) ist eine freie Entscheidung, kein fehlender Platz
  const open = ctx.berths.filter((b) => (b.stages ? b.stages.includes(state.stage) : b.stage <= state.stage) && !berthAvailable(state, b)
    && !b.doppel && !b.ohne?.some((k) => state.buildings[k]) && b.kind !== 'boje').length;
  const missing = [];
  if (visits < (goal.bigVisits || 0)) missing.push('bigVisits');
  if (rep < (goal.reputation || 0)) missing.push('reputation');
  if (goal.allBerths && open > 0) missing.push('berths');
  return { active: true, ok: missing.length === 0, missing, goal, visits, reputation: rep, openBerths: open, done: !!state.regionDone };
}

/**
 * Abfahrten der Inselfähre zählen (P72): Ziel der Stufe 8 (economy.js ziel.faehrfahrten). bridge.js ruft es mit
 * jeder Abrechnung der Fährlinie (services:besuch, fahrten). Meldet 'stageReady', wenn das Ziel damit steht.
 */
export function addStageFerries(state, ctx, n = 1) {
  if (!(n > 0)) return [];
  const vorher = canAdvanceStage(state, ctx).ok;
  state.stageFerries = (state.stageFerries || 0) + n;
  return !vorher && canAdvanceStage(state, ctx).ok ? [{ type: 'stageReady', stage: state.stage + 1 }] : [];
}

/** Besuch eines großen Schiffs zählen (Services-Modul). Meldet einmal 'regionDone', wenn das Ziel steht. */
export function addBigVisit(state, ctx, n = 1) {
  if (state.stage < regionStage(ctx)) return [];
  state.bigVisits = (state.bigVisits || 0) + n;
  return checkRegionGoal(state, ctx);
}

function checkRegionGoal(state, ctx) {
  if (state.regionDone || !regionGoal(state, ctx).ok) return [];
  state.regionDone = true;
  return [{ type: 'regionDone', region: state.region, day: state.day }];
}

/**
 * Bringt einen frischen Spielstand auf eine Ausbaustufe, zum Ausprobieren mit ?stufe=n:
 * alle Ausbauten bis dahin und alle Stegprojekte der Stufe sind gebaut, dazu die Versorgung
 * der früheren Stufen, passendes Startgeld, ein guter Ruf und die Gästezahl der früheren Stufen. Markiert den Stand als
 * Testmodus (state.testmodus), damit er den echten Spielstand nicht überschreibt.
 */
export function applyTestStage(state, ctx, stage, { buero = null } = {}) {
  const r = ctx.rules;
  const n = Math.max(1, Math.min(r.maxStage, Math.floor(Number(stage)) || 1));
  state.stage = n;
  state.testmodus = true;
  // ?buero=k (W2-18, Welle 1 s45 C6): Bürostufe k, höchstens so weit, wie die Stufe sie erlaubt. Ohne bleibt das
  // Büro bei 0 und seine Gebäude stehen nicht (render/buildings.js), damit Prüfbilder den Spielstand zeigen.
  const b = Math.floor(Number(buero));
  if (Number.isFinite(b) && b > 0) {
    let k = 0;
    for (let i = 1; i <= b && (r.office.fromStage?.[i] ?? Infinity) <= n; i++) k = i;
    state.office = k;
  }
  // Erste-Mal-Hinweise früherer Stufen gelten als gesehen: Ein Spieler in Stufe n kennt sie längst (s45 C6)
  if (n >= 2) {
    state.modules ??= {};
    const e = (state.modules.einstieg ??= { fertig: false, erledigt: [] });
    e.hinweise = [...new Set([...(e.hinweise || []), 'ruf'])];
  }
  // Über der Abschlussstufe der Region (ab P70 Stufe 7) ist die Region schon geschafft, sonst ginge es nie weiter
  if (r.regionGoal && n > regionStage(ctx)) state.regionDone = true;
  let guests = 0;
  for (let k = 1; k < n; k++) {
    const g = r.stageGoals[k];
    if (g?.project) state.buildings[g.project] = 1;
    guests += g?.guests || 0;
  }
  for (const p of r.jettyProjects || []) if (p.stage <= n) state.buildings[p.id] = 1;
  // Versorgung wie bei einem Spieler, der so weit gekommen ist: alles, was es schon in den
  // früheren Stufen gab (in Stufe 1 nichts), damit der Ruf nicht gleich abstürzt.
  for (const [key, f] of Object.entries(r.facilities)) {
    const levels = Object.keys(f.cost || {}).map(Number).filter((lvl) => (f.fromStage?.[lvl] ?? 1) < n);
    if (levels.length) state.facilities[key] = Math.max(...levels);
  }
  state.guests = guests;
  state.stageGuests = 0;
  state.stageFerries = 0;
  state.ratings = Array(r.reputation.minCount ?? r.reputation.window).fill(4);
  state.ratingDays = [];
  const next = r.stageGoals[n];
  const facilityCosts = Object.values(r.facilities).flatMap((f) => Object.entries(f.cost || {}).filter(([lvl]) => (f.fromStage?.[lvl] ?? 1) <= n).map(([, c]) => c));
  state.money = Math.max(500, Math.round((next?.cost || 0) * 0.5), Math.max(0, ...facilityCosts));
  return state;
}

export function advanceStage(state, ctx, opts = {}) {
  syncDredge(state, ctx);   // P29: ausgebaggerte Stege des Spielstands zählen (auch direkt nach dem Laden)
  // prepaid: Ausbau in Bauabschnitten (ui/bauen/, Roadmap P18) ist schon abschnittsweise bezahlt
  // und begonnen; der letzte Abschnitt schliesst ihn ab, ohne Ziel und Kasse erneut zu pruefen.
  const goal = ctx.rules.stageGoals[state.stage];
  if (opts.prepaid) {
    if (!goal || state.stage >= ctx.rules.maxStage) return { ok: false, missing: ['max'] };
    if (regionOffen(state, ctx)) return { ok: false, missing: ['region'] };
  } else {
    const check = canAdvanceStage(state, ctx);
    if (!check.ok) return { ok: false, missing: check.missing };
    spend(state, goal.cost, 'ausbau');
  }
  if (goal.project) state.buildings[goal.project] = 1;
  const from = state.stage;
  state.stage++;
  state.stageGuests = 0;
  state.stageFerries = 0;
  const events = [{ type: 'stageUp', stage: state.stage }];
  clearVanishedBerths(state, ctx, from, events);
  dropVanishedReservations(state, ctx, events);
  return { ok: true, events };
}

/**
 * Was der nächste Stufenausbau für liegende Boote bedeutet (Hinweis im Baumenü):
 * gone = Plätze, die wegfallen, guests = Gäste, die dann abreisen (kein passender Platz frei),
 * moving = Gäste, die in eine andere Box umgelegt werden (P33), fixed = feste Boote, die umziehen.
 * Rechnet den Ausbau an einer Kopie des Spielstands durch, damit Vorschau und Ausbau übereinstimmen.
 */
export function stageUpPreview(state, ctx) {
  syncDredge(state, ctx);   // P29: ausgebaggerte Stege des Spielstands zählen (auch direkt nach dem Laden)
  const next = state.stage + 1;
  const inStage = (b, st) => (b.stages ? b.stages.includes(st) : b.stage <= st);
  const gone = ctx.berths.filter((b) => berthAvailable(state, b) && !inStage(b, next)).map((b) => b.id);
  const fixed = gone.map((id) => state.boats[state.berths[id]]).filter((b) => b?.stationed).map((b) => b.id);
  const copy = JSON.parse(JSON.stringify(state));
  copy.stage = next;
  // Ohne Hooks der Module: die Vorschau ändert nichts außerhalb der Kopie
  const quiet = { ...ctx, hooks: { ...ctx.hooks, stageUp: [], relocate: [] } };
  const events = [];
  clearVanishedBerths(copy, quiet, state.stage, events);
  return {
    gone,
    moving: events.filter((e) => e.type === 'relocated' && e.guest).map((e) => e.boatId),
    guests: events.filter((e) => e.type === 'departed' && e.reason === 'rebuild').map((e) => e.boatId),
    fixed,
  };
}

/**
 * Beim Stufenausbau werden manche Stege umgebaut, ihre alten Plätze gibt es dann nicht mehr
 * (zum Beispiel B01, B02 und der T-Kopf an Steg B ab Stufe 3). Damit dort kein Boot im Leeren liegt:
 * - Gäste legen in eine freie passende Box um (P33, 'relocated' mit grund 'umbau'). Ist keine frei,
 *   reisen sie ab, bevor gebaut wird: abgerechnet, bewertet und gezählt wie bei jeder Abreise,
 *   offenes Liegegeld wird noch kassiert, sie legen sofort ab.
 * - Fest liegende Boote (Dauerlieger, Seenotretter, Fischer) ziehen auf einen freien passenden Platz
 *   um ('relocated'). Findet sich keiner, verlassen sie den Hafen ('unstationed').
 * Module mit eigenem Zustand je Platz (Dauerplätze) ziehen über den Hook 'stageUp' mit um.
 */
function clearVanishedBerths(state, ctx, from, events) {
  const exists = (b) => (b.stages ? b.stages.includes(state.stage) : b.stage <= state.stage);
  const gone = ctx.berths.filter((b) => (b.stages ? b.stages.includes(from) : b.stage <= from) && !exists(b)).map((b) => b.id);
  const goneSet = new Set(gone);
  const mods = modifiers(state, ctx);
  // like: der alte Platz. War er fest vergeben (Fischer, Retter), kommt nur ein Platz derselben Art in Frage.
  // ausser: Plätze, die nicht in Frage kommen (Set von Platz-Ids), zum Beispiel Dauerplätze abwesender Boote
  const findBerth = (boat, like = null, ausser = null) => {
    const slack = (b) => b.maxLength * b.maxBeam - boat.length * boat.beam;
    const probe = { ...boat, stationed: true };
    const list = availableBerths(state, ctx)
      .filter((b) => isFree(state, b.id) && !ausser?.has(b.id) && fits(probe, b, ctx.rules, state.stage))
      .filter((b) => (like?.reserved ? b.reserved && b.kind === like.kind : !b.reserved))
      .sort((a, b) => slack(a) - slack(b) || String(a.id).localeCompare(String(b.id)));
    return list[0]?.id ?? null;
  };
  // Freier Platz für einen Gast, dessen Box es noch gibt, die aber nach dem Umbau nicht mehr passt
  const findGuestBerth = (boat) => availableBerths(state, ctx)
    .filter((b) => isFree(state, b.id) && fits(boat, b, ctx.rules, state.stage) && !hookWhyNotFit(state, ctx, boat, b))
    .sort((a, b) => (a.maxLength * a.maxBeam) - (b.maxLength * b.maxBeam) || String(a.id).localeCompare(String(b.id)))[0]?.id ?? null;
  const moves = [];
  // Fest liegende Boote zuerst: Gäste können notfalls abreisen, Dauerlieger und Fischer nicht.
  // Danach die äußeren Boote im Päckchen (P27): Sie verholen in eine Box oder reisen ab, bevor das
  // innere Boot umgelegt werden kann.
  const rang = (b) => (b.stationed ? 0 : isRaftBerth(b.berthId) ? 1 : 2);
  const order = mooredBoats(state).sort((a, b) => rang(a) - rang(b));
  const mussWeg = (boat) => {
    const berth = ctx.berthById[boat.berthId];
    // Platz bleibt, passt aber nicht mehr (zum Beispiel flacher nach dem Umbau)
    return goneSet.has(boat.berthId) || !!(berth && fits(boat, berth, ctx.rules, from) && !fits(boat, berth, ctx.rules, state.stage));
  };
  for (const boat of order) {
    let weg = mussWeg(boat);
    // Außen im Päckchen: muss mit weg, wenn das innere Boot weg muss oder fehlt
    if (!weg && isRaftBerth(boat.berthId)) {
      const innen = state.boats[state.berths[raftInner(boat.berthId)]];
      weg = !innen || goneSet.has(raftInner(boat.berthId)) || mussWeg(innen);
    }
    if (!weg) continue;
    const old = boat.berthId;
    if (!boat.stationed) {
      // Der Hafenmeister legt den Gast um (P33): gleiche Nächte, gleiche Rechnung, neue Box.
      // Das zählt für die Crew wie jedes Umlegen.
      const to = findGuestBerth(boat);
      if (to) {
        const r = relocateGuest(state, ctx, boat.id, to, { grund: 'umbau', unterwegs: true });
        if (r.ok) { events.push(...r.events); continue; }
      }
      // kein Platz frei: reist ab, abgerechnet, bewertet und gezählt wie bei jeder Abreise
      if (boat.pendingFee > 0) events.push(...collect(state, ctx, boat.id).events);
      endTrip(boat, events);
      const parts = ratingParts(ctx, boat, mods.ratingBonus);
      const rating = parts.value;
      pushRating(state, ctx, rating);
      state.guests++;
      state.stageGuests = (state.stageGuests || 0) + 1;
      delete state.berths[old];
      delete state.boats[boat.id];
      events.push({ type: 'departed', boatId: boat.id, berthId: old, typeId: boat.typeId, rating, leaveAt: 0, reason: 'rebuild', parts, guest: guestInfo(boat), day: state.day });
      continue;
    }
    delete state.berths[old];
    const to = findBerth(boat, ctx.berthById[old]);
    if (to) {
      boat.berthId = to;
      state.berths[to] = boat.id;
      moves.push({ boatId: boat.id, from: old, to });
      events.push({ type: 'relocated', boatId: boat.id, from: old, to });
    } else {
      delete state.boats[boat.id];
      events.push({ type: 'unstationed', boatId: boat.id, berthId: old, reason: 'rebuild' });
    }
  }
  for (const id of gone) if (state.leaving?.[id]) delete state.leaving[id];
  settleWaitSpots(state, ctx, events);
  for (const fn of ctx.hooks.stageUp) fn({ state, ctx, from, to: state.stage, gone, moves, findBerth, events });
}

/**
 * Prüfung beim Laden eines Spielstands (save/, bridge.js): Liegt ein Gast in einer Box, die es in
 * der aktuellen Stufe nicht gibt oder die für ihn zu flach, zu kurz oder zu schmal ist (alter Stand
 * aus einer Zeit mit anderen Tiefen, Stegbildern oder Regeln), legt er in eine freie passende Box um.
 * Findet sich keine, reist er ohne Rechnung und ohne Bewertung ab (er hätte nie dort liegen dürfen).
 * Fest liegende Boote (Dauerlieger, Fischer, Retter) bleiben unberührt, ihre Plätze verwalten die Module.
 * Gibt die Liste der Änderungen zurück: [{ boatId, from, to }] (to = null: abgereist).
 */
export function repairBerths(state, ctx) {
  syncDredge(state, ctx);   // P29: ausgebaggerte Stege des Spielstands zählen (auch direkt nach dem Laden)
  const changes = [];
  const exists = (b) => b && berthAvailable(state, b);
  // Päckchen (P27): äußere Boote zuletzt, sie brauchen ihr inneres Boot noch an seinem Platz
  const innenDa = (berth) => !berth?.raft || state.boats[state.berths[berth.raft]]?.berthId === berth.raft;
  const order = mooredBoats(state).sort((a, b) => Number(isRaftBerth(a.berthId)) - Number(isRaftBerth(b.berthId)));
  for (const boat of order) {
    if (boat.stationed) continue;
    const berth = ctx.berthById[boat.berthId];
    if (exists(berth) && fits(boat, berth, ctx.rules, state.stage) && innenDa(berth)) continue;
    const old = boat.berthId;
    if (state.berths[old] === boat.id) delete state.berths[old];
    const to = availableBerths(state, ctx)
      .filter((b) => isFree(state, b.id) && fits(boat, b, ctx.rules, state.stage) && !hookWhyNotFit(state, ctx, boat, b))
      .sort((a, b) => (a.maxLength * a.maxBeam) - (b.maxLength * b.maxBeam) || String(a.id).localeCompare(String(b.id)))[0]?.id ?? null;
    if (to) {
      boat.berthId = to;
      state.berths[to] = boat.id;
      if (isRaftBerth(old)) boat.paeckchen = null;
    } else {
      delete state.boats[boat.id];
    }
    changes.push({ boatId: boat.id, from: old, to });
  }
  // Einträge in berths, die auf kein liegendes Boot mehr zeigen
  for (const [id, boatId] of Object.entries(state.berths)) {
    const b = state.boats[boatId];
    if (!b || b.berthId !== id) delete state.berths[id];
  }
  return changes;
}

/**
 * Hat die neue Stufe weniger Wartebojen, liegen Boote mit zu hoher Bojennummer an einer Boje, die es
 * nicht mehr gibt. Sie verholen an die kleinste freie Boje ('waitSpotChanged'). Ist keine frei, fahren
 * sie in eine passende freie Box oder, wenn es auch die nicht gibt, ohne Bewertung weiter.
 */
function settleWaitSpots(state, ctx, events) {
  const count = waitSpotCount(state, ctx);
  for (const boat of waitingBoats(state)) {
    if (!state.boats[boat.id] || boat.waitSpot < count) continue; // mit der Flottille weitergefahren
    const from = boat.waitSpot;
    boat.waitSpot = null;
    const spot = freeWaitSpot(state, ctx);
    if (spot != null) {
      boat.waitSpot = spot;
      events.push({ type: 'waitSpotChanged', boatId: boat.id, from, waitSpot: spot });
      continue;
    }
    boat.waitSpot = from;
    const berth = selfBerth(state, ctx, boat.id);
    if (berth != null) {
      boat.selfEntered = true;
      moor(state, ctx, boat, berth, events);
      events.push({ type: 'selfEntered', boatId: boat.id, berthId: berth, direct: true });
    } else {
      turnAway(state, ctx, boat, events, 'rebuild');
    }
  }
}

/** Stegprojekte, die in der aktuellen Stufe gebaut werden können und noch fehlen. */
export function openJettyProjects(state, ctx) {
  return (ctx.rules.jettyProjects || []).filter((p) => p.stage <= state.stage && !state.buildings[p.id] && projectHasBerths(state, ctx, p.id));
}

/**
 * Hat ein Projekt in der aktuellen Stufe mindestens einen Liegeplatz? Manche Stege werden beim Ausbau
 * umgebaut, ihre alten Plätze gibt es dann nicht mehr (z. B. T-Kopf an Steg B nur in Stufe 2).
 * Projekte ohne zugeordnete Plätze (reine Bauprojekte) gelten als sinnvoll.
 */
export function projectHasBerths(state, ctx, id) {
  const own = ctx.berths.filter((b) => b.requires === id);
  if (!own.length) return true;
  return own.some((b) => (b.stages ? b.stages.includes(state.stage) : b.stage <= state.stage));
}

/** Stegprojekt bauen (Kosten aus den Regeln). */
export function buildJettyProject(state, ctx, id) {
  const p = (ctx.rules.jettyProjects || []).find((x) => x.id === id);
  if (!p) return { ok: false, reason: 'unknown', events: [] };
  if (p.stage > state.stage) return { ok: false, reason: 'stage', events: [] };
  if (!projectHasBerths(state, ctx, id)) return { ok: false, reason: 'noBerths', events: [] };
  const r = build(state, id, p.cost);
  return { ...r, events: r.events || [] };
}
