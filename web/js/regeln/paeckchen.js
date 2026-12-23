// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Päckchen (P27, F1): längsseits an einem liegenden Boot, Reihenfolge beim Ablegen.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { isShortStay } from './ankuenfte.js';
import { berthAvailable, fittingBerths, isFree, whyNotFit, hookWhyNotFit, availableBerths } from './liegeplaetze.js';

// Päckchen (P27, F1): Ist keine passende Box frei, darf ein Boot längsseits an ein liegendes Boot,
// das mindestens gleich groß ist. Der Platz außen heißt wie der innere mit RAFT ('B27+'). Er steht in
// ctx.berthById, aber nicht in ctx.berths (Listen, Schilder und Auslastung zählen ihn nicht).

export const RAFT = '+';

const SIZE_RANK = { S: 1, M: 2, L: 3, XL: 4, XXL: 5 };

/** Ist das ein Päckchenplatz (außen an einem anderen Boot)? */
export function isRaftBerth(berthId) {
  return typeof berthId === 'string' && berthId.endsWith(RAFT);
}

/** Der innere Platz zu einem Päckchenplatz ('B27+' -> 'B27'), sonst null. */
export function raftInner(berthId) {
  return isRaftBerth(berthId) ? berthId.slice(0, -RAFT.length) : null;
}

/** Päckchenplätze zu allen Plätzen der Arten aus rules.raft.kinds (außen, ohne Strom und Komfort). */
export function raftBerths(list, rules) {
  const k = rules.raft;
  if (!k?.kinds?.length) return [];
  return list.filter((b) => k.kinds.includes(b.kind) && !b.reserved).map((b) => ({
    id: b.id + RAFT,
    raft: b.id,
    kind: 'paeckchen',
    jetty: b.jetty,
    size: b.size,
    stages: b.stages ? [...b.stages] : undefined,
    stage: b.stage,
    // Länge und Tiefe wie innen (das Boot liegt weiter draußen, also nicht flacher); die Breite
    // begrenzt der Platz nicht, darüber entscheidet die Ansicht (ctx.raftFits: Fahrwasser frei)
    maxLength: b.maxLength,
    maxBeam: 99,
    depth: b.depth,
    comfort: 0,
    power: false,
    exposed: !!b.exposed,
    reserved: false,
    ...(b.requires ? { requires: b.requires } : {}),
    ...(b.ohne ? { ohne: [...b.ohne] } : {}),
  }));
}

/** Boot-id außen an diesem Platz (inneren Platz angeben) oder null. */
export function raftOuter(state, innerBerthId) {
  return state.berths[innerBerthId + RAFT] ?? null;
}

/** Hält ein Boot außen (liegend oder gerade ablegend) das innere Boot an diesem Platz fest? */
export function raftBlocked(state, innerBerthId) {
  if (innerBerthId == null) return false;
  return state.berths[innerBerthId + RAFT] != null || !!state.leaving?.[innerBerthId + RAFT];
}

/**
 * Warum kann dieses wartende Boot nicht an diesen Päckchenplatz? null = es kann.
 * 'raftOff' (keine Päckchen in dieser Stufe), 'boxFree' (eine passende Box ist frei),
 * 'noInner' (innen liegt niemand), 'innerBusy' (innen: fest vergeben, Kurzhalter, Tagestörn, legt ab),
 * 'occupied', 'bigger' (Gast größer als das Boot innen), 'draft', 'fairway' (die Ansicht sieht das Boot
 * außen im Fahrwasser oder an Land), 'funk' und Gründe aus dem Hook 'fit'.
 */
export function raftWhyNot(state, ctx, boat, berthId) {
  const k = ctx.rules.raft;
  const berth = ctx.berthById[berthId];
  if (!k || !berth?.raft || state.stage < k.from) return 'raftOff';
  if (!boat || boat.stationed) return 'raftOff';
  if (!berthAvailable(state, berth)) return 'noBerth';
  if (fittingBerths(state, ctx, boat.id).length) return 'boxFree';
  const innerId = state.berths[berth.raft];
  const inner = state.boats[innerId];
  if (!inner || inner.status !== 'moored' || inner.berthId !== berth.raft) return 'noInner';
  if (inner.stationed || isShortStay(inner) || inner.trip || inner.paeckchen || state.leaving?.[berth.raft]) return 'innerBusy';
  if (!isFree(state, berthId)) return 'occupied';
  if ((SIZE_RANK[boat.size] ?? 9) > (SIZE_RANK[inner.size] ?? 0) || boat.length > inner.length + (k.slack ?? 0) + 1e-9) return 'bigger';
  const why = whyNotFit(boat, berth, ctx.rules, state.stage);
  if (why) return why;
  const hook = hookWhyNotFit(state, ctx, boat, berth);
  if (hook) return hook;
  if (ctx.raftFits && !ctx.raftFits(berth.raft, boat, inner, state)) return 'fairway';
  return null;
}

/** Päckchenplätze, an die dieses wartende Boot jetzt darf (nur wenn keine passende Box frei ist). */
export function raftTargets(state, ctx, boatId) {
  const boat = state.boats[boatId];
  const k = ctx.rules.raft;
  if (!k || !boat || boat.status !== 'waiting' || state.stage < k.from) return [];
  if (fittingBerths(state, ctx, boatId).length) return [];
  const out = [];
  for (const b of availableBerths(state, ctx)) {
    const id = b.id + RAFT;
    if (!ctx.berthById[id] || !state.berths[b.id]) continue;
    if (!raftWhyNot(state, ctx, boat, id)) out.push(id);
  }
  return out;
}

/** Abzug in Ankern fürs Päckchen (beide Crews, rules.raft.rating). */
export function raftPenalty(ctx, boat) {
  return boat?.paeckchen || boat?.paeckchenInnen ? ctx.rules.raft?.rating ?? 0 : 0;
}

/**
 * Päckchen (P27): Legen innen und außen am selben Morgen ab, legt das äußere zuerst ab und das
 * innere frühestens rules.raft.gap Sekunden danach (die Ansicht wartet zusätzlich, bis außen frei ist).
 */
export function raftDepartOrder(state, ctx) {
  const gap = ctx.rules.raft?.gap ?? 20;
  for (const [id, l] of Object.entries(state.leaving || {})) {
    if (!isRaftBerth(id)) continue;
    const innen = state.leaving[raftInner(id)];
    if (!innen || innen.off) continue;
    if (l.off || l.at <= 0) { innen.at = Math.max(innen.at, gap); continue; }
    if (innen.at < l.at + gap) innen.at = Math.round((l.at + gap) * 10) / 10;
  }
}
