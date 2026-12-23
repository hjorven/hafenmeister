// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Liegeplätze und Passregel: Tiefe, frei, passt, Ablegen, Haken für Platz-Eigenschaften, Grün-Rot-Schild.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { liegeGeometrie, platzGrenzen, nachbarFrei } from '../data/liegelage.js';
import { RULES } from '../data/rules.js';
import { flotillaScore, flotillaHoldScore } from './flottillen.js';
import { reservedFor } from './funk-anmeldung.js';

// Kürzere Höchstlänge je Stufe, wo ein längeres Boot an Steg, Pfahl oder festes Gerät stoßen würde
// (data/liegelage.js platzGrenzen; zum Beispiel die letzte Box vor einem Stegkopf).
export function grenzenVon(harbor, p) {
  const out = {};
  for (const s of p.stufen ?? []) {
    let g;
    try { g = platzGrenzen(harbor, s).get(p.id); } catch { g = null; }
    if (g && g.laenge < p.maxLaenge) out[s] = g.laenge;
  }
  return Object.keys(out).length ? { maxLengthAt: out } : {};
}

/** Höchstlänge eines Platzes in einer Stufe (maxLengthAt kürzt, wo ein Steg im Weg ist). */
export function berthMaxLength(berth, stage = 99) {
  const at = berth.maxLengthAt;
  if (!at) return berth.maxLength;
  if (at[stage] != null) return Math.min(berth.maxLength, at[stage]);
  // ohne bekannte Stufe (Tests, Werkzeuge) die strengste Grenze
  if (stage === 99) return Math.min(berth.maxLength, ...Object.values(at));
  return berth.maxLength;
}

// ---------------------------------------------------------------------------
// Liegeplätze und Passregel

/**
 * Wassertiefe eines Platzes in einer Ausbaustufe. Der Stufenausbau baggert das Becken (Tiefe je Stufe
 * aus data/harbor.js), dazu kann der Spieler einzelne Stege ausbaggern (P29, berth.gebaggert, siehe syncDredge).
 */
export function berthDepth(berth, stage) {
  return Math.max(naturalDepth(berth, stage), berth.gebaggert || 0);
}

/** Wassertiefe ohne ausgebaggerten Steg (nur die Stufe). */
export function naturalDepth(berth, stage) {
  if (typeof berth.depth === 'number') return berth.depth;
  if (!berth.depth) return 0;
  if (berth.depth[stage] != null) return berth.depth[stage];
  // Nächste bekannte Stufe darunter
  const known = Object.keys(berth.depth).map(Number).filter((s) => s <= stage).sort((a, b) => b - a);
  return known.length ? berth.depth[known[0]] : 0;
}

/** Ist der Liegeplatz im aktuellen Hafen vorhanden? */
export function berthAvailable(state, berth) {
  const inStage = berth.stages ? berth.stages.includes(state.stage) : berth.stage <= state.stage;
  // ohne: Platz entfällt, solange einer dieser Umbauten steht (zwei Boxen als Doppelbox, P59)
  return inStage && (!berth.requires || !!state.buildings[berth.requires]) && !berth.ohne?.some((k) => state.buildings[k]);
}

/** Alle Liegeplätze des aktuellen Hafens. */
export function availableBerths(state, ctx) {
  return ctx.berths.filter((b) => berthAvailable(state, b));
}

/**
 * Die Passregel: Ein Boot passt an einen Platz, wenn es nicht länger und nicht breiter ist als der Platz
 * und die Wassertiefe mindestens 0,3 m größer ist als sein Tiefgang. Fest vergebene Plätze und
 * Plätze nur für bestimmte Größen sind für andere Boote gesperrt.
 * Gibt null zurück, wenn es passt, sonst den Grund: 'reserved', 'size', 'length', 'beam', 'draft'.
 * @param {number} [stage] Ausbaustufe für die Wassertiefe, ohne Angabe die höchste bekannte
 */
export function whyNotFit(boat, berth, rules = RULES, stage = 99) {
  if (berth.reserved && !boat.stationed) return 'reserved';
  if (berth.sizes && !berth.sizes.includes(boat.size)) return 'size';
  if (boat.length > berthMaxLength(berth, stage)) return 'length';
  if (boat.beam > berth.maxBeam) return 'beam';
  // Kleine Rundung, damit 1.7 + 0.3 nicht an 2.0 scheitert
  if (boat.draft + rules.underKeelClearance > berthDepth(berth, stage) + 1e-9) return 'draft';
  return null;
}

export function fits(boat, berth, rules = RULES, stage = 99) {
  return whyNotFit(boat, berth, rules, stage) === null;
}

export function isFree(state, berthId) {
  return !state.berths[berthId] && !state.leaving?.[berthId];
}

/**
 * Ein abreisendes Boot hält seine Box, bis es wirklich heraus ist. Die 3D-Ansicht meldet das mit
 * 'boot:aus-box'; meldet niemand etwas, wird die Box nach rules.leaveMax Sekunden frei.
 */
export function startLeaving(state, boatId, berthId, at = 0) {
  if (berthId == null) return;
  if (!state.leaving) state.leaving = {};
  // at: Spieluhr des neuen Tages, zu der das Boot ablegt (gestaffelte Abreise am Vormittag).
  // Bis dahin liegt es noch in der Box (off: false), danach läuft die Rückfallzeit.
  state.leaving[berthId] = { boatId, elapsed: 0, at, off: !(at > 0) };
}

/**
 * Die 3D-Ansicht meldet: das abreisende Boot liegt noch sichtbar in seiner Box (wartet auf den
 * Ablegetakt, auf seine Leute oder auf ein Nachbarboot). Die Rückfallzeit beginnt dann von vorn,
 * die Box bleibt belegt, bis 'boot:aus-box' kommt. Ohne Ansicht (Tests, Balancing) meldet niemand.
 */
export function holdLeaving(state, boatId) {
  let ok = false;
  for (const l of Object.values(state.leaving || {})) {
    // hoechstens 5 Minuten Spielzeit: haengt die Ansicht, wird die Box trotzdem frei
    if (String(l.boatId) === String(boatId) && l.off && (l.total ?? 0) < 300) { l.elapsed = 0; ok = true; }
  }
  return ok;
}

/** Box freigeben, sobald das abreisende Boot heraus ist (per Boot-id oder Platz-id). */
export function berthCleared(state, ctx, { boatId = null, berthId = null } = {}) {
  const events = [];
  for (const [id, l] of Object.entries(state.leaving || {})) {
    if (id === berthId || (boatId != null && String(l.boatId) === String(boatId))) {
      delete state.leaving[id];
      events.push({ type: 'berthFreed', berthId: id, boatId: l.boatId });
    }
  }
  return { ok: events.length > 0, events };
}

/** Hat der Platz diese Eigenschaft (zum Beispiel 'power')? Strom kann auch über ein Bauwerk kommen. */
export function berthHas(state, ctx, berth, prop) {
  if (!berth) return false;
  if (berth[prop]) return true;
  if (prop === 'power') {
    const building = ctx.rules.jettyPowerBuildings?.[berth.jetty];
    if (building && state.facilities[building] > 0) return true;
  }
  for (const fn of ctx.hooks.berthHas || []) if (fn({ state, ctx, berth, prop })) return true;
  return false;
}

/** Zusätzliche Passregeln aus dem Hook 'fit'. Gibt den ersten Grund zurück oder null. */
export function hookWhyNotFit(state, ctx, boat, berth) {
  // Für ein angemeldetes Boot frei gehalten (Anmeldung per Funk, P28): nur dieses Boot passt
  const r = reservedFor(state, berth.id);
  if (r && r.id !== boat.id) return 'funk';
  // Päckchen (P27): Ein Boot außen im Päckchen liegt im Anfahrweg dieses Platzes (die Ansicht weiß es)
  if (!berth.raft && ctx.berthBlocked?.(berth.id, state)) return 'paeckchen';
  if (!boat.probe && !nachbarPasst(state, ctx, boat, berth)) return 'nachbar';
  for (const fn of ctx.hooks.fit || []) {
    const why = fn({ state, ctx, boat, berth });
    if (why) return why;
  }
  return null;
}

/** Wartet dieses ankommende Boot auf etwas, das ein Modul bestimmt (Hook 'hold', zum Beispiel die Flut)? */
export function holdsForHook(state, ctx, boat) {
  for (const fn of ctx.hooks.hold || []) if (fn({ state, ctx, boat })) return true;
  return false;
}

/** Ab wann (Spieluhr des Tages tag) dieses Boot ablegen kann, nach den Hooks 'departAt' (ohne Hooks: at). */
export function departTime(state, ctx, boat, at, tag = state.day) {
  let t = at;
  for (const fn of ctx.hooks.departAt || []) {
    const n = fn({ state, ctx, boat, at: t, tag });
    if (Number.isFinite(n)) t = n;
  }
  return t;
}

// Längsseits am selben Steg (Kai, Yachtsteg): Ein Boot, das länger ist als sein Abschnitt, braucht Platz
// vom Nachbarn. Es passt nur, wenn das Boot dort (oder das, das gerade ablegt) nicht im Weg ist.
function nachbarPasst(state, ctx, boat, berth) {
  if (!ctx.harbor || !(boat.length > 0) || berth.kind === 'box' || berth.kind === 'finger') return true;
  let geo;
  try { geo = liegeGeometrie(ctx.harbor, state.stage); } catch { return true; }
  const g = geo.get(berth.id);
  if (!g?.nachbarn?.length) return true;
  const belegt = new Map();
  for (const nid of g.nachbarn) {
    const id = state.berths[nid] ?? state.leaving?.[nid]?.boatId;
    const o = id != null && id !== boat.id ? state.boats[id] : null;
    if (o && o.length > 0) belegt.set(nid, { length: o.length, beam: o.beam });
  }
  return !belegt.size || nachbarFrei(geo, berth.id, { length: boat.length, beam: boat.beam }, belegt);
}

/** Wie viele Wünsche des Boots dieser Platz selbst erfüllt (Strom, ruhige Lage und so weiter). */
export function berthWishHits(state, ctx, boat, berth) {
  const bw = ctx.rules.berthWishes;
  return (boat.wishes || []).filter((w) => bw[w] && berthHas(state, ctx, berth, bw[w])).length;
}

export function berthScore(state, ctx, boat, berth) {
  // Höher ist besser: erfüllte Platz-Wünsche zuerst, dann Komfort, dann möglichst knapper Platz,
  // damit große Plätze für große Boote frei bleiben.
  const wishHits = berthWishHits(state, ctx, boat, berth);
  const slack = berth.maxLength * berth.maxBeam - boat.length * boat.beam;
  return wishHits * 1000 + (berth.comfort || 0) * 100 - slack + hookScore(state, ctx, boat, berth);
}

/** Zusätzliche Vorliebe für einen Platz aus den Hooks 'score' (0 ohne Hooks) */
export function hookScore(state, ctx, boat, berth) {
  let n = flotillaScore(state, ctx, boat, berth) - flotillaHoldScore(state, ctx, boat, berth);
  // Bojenfeld (P36): Büro, "Einfahren lassen" und Selbst-Einfahren nehmen eine Boje erst, wenn keine Box passt
  if (berth.kind === 'boje') n -= ctx.rules.buoyField?.lastChoice ?? 0;
  for (const fn of ctx.hooks.score ?? []) n += fn({ state, ctx, boat, berth }) || 0;
  return n;
}

/** Freie Plätze, an die das Boot passt, der beste zuerst. Diese Plätze leuchten beim Antippen auf. */
export function fittingBerths(state, ctx, boatId) {
  const boat = state.boats[boatId];
  if (!boat) return [];
  return availableBerths(state, ctx)
    .filter((b) => isFree(state, b.id) && fits(boat, b, ctx.rules, state.stage) && !hookWhyNotFit(state, ctx, boat, b))
    .sort((a, b) => berthScore(state, ctx, boat, b) - berthScore(state, ctx, boat, a))
    .map((b) => b.id);
}

/** Passt das Boot an irgendeinen Platz des aktuellen Hafens, frei oder belegt? */
export function couldEverFit(state, ctx, boat) {
  return availableBerths(state, ctx).some((b) => fits(boat, b, ctx.rules, state.stage));
}

/**
 * Zustand eines Liegeplatzes für das Grün-Rot-Schild:
 * 'frei' (grün), 'belegt', 'ausflug' (Gast auf Tagestörn, Box reserviert), 'reserviert'
 * (fest vergeben, legt gerade ab oder von einem Modul gesperrt), 'aus' (in dieser Stufe nicht da).
 */
export function berthState(state, ctx, berthId) {
  const berth = ctx.berthById[berthId];
  if (!berth || !berthAvailable(state, berth)) return 'aus';
  const boat = state.boats[state.berths[berthId]];
  if (boat) return boat.trip?.away ? 'ausflug' : 'belegt';
  if (state.leaving?.[berthId]) return 'belegt';
  if (berth.reserved) return 'reserviert';
  if (hookWhyNotFit(state, ctx, { stationed: false, nights: 1, wishes: [], probe: true }, berth)) return 'reserviert';
  return 'frei';
}

/** Zustände aller Plätze der aktuellen Stufe: { A01: 'frei', ... } */
export function berthStates(state, ctx) {
  return Object.fromEntries(availableBerths(state, ctx).map((b) => [b.id, berthState(state, ctx, b.id)]));
}
