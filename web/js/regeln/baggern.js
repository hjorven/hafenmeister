// Spielregeln ohne Grafik, Teil von sim.js (docs/grundgeruest.md, Dateiplan der Regeln):
// Baggern (P29, docs/baggern.md): ausgebaggerte Stege, Wasserstand, Tiefe der Gastplätze.
// Kennt weder Three.js noch das DOM. Von außen nur über sim.js benutzen (game.sim.*, import * as sim).

import { availableBerths, isFree, whyNotFit, berthDepth, hookWhyNotFit } from './liegeplaetze.js';

// Baggern (P29, docs/baggern.md): Ein ausgebaggerter Steg steht als state.buildings['bagger:B'] im Spielstand.
// Seine Gastplätze der Platzarten rules.dredge.kinds sind dann mindestens rules.dredge.depth[Klasse] tief,
// auch Plätze, die später an diesem Steg dazukommen. Die Passregel (whyNotFit) bekommt keinen Spielstand,
// darum trägt syncDredge die Tiefe als berth.gebaggert an die Plätze des Kontexts. tick() ruft es bei jedem
// Schritt (kostet nur einen Blick auf die Bauten), Bauen, Rückgängig und Laden rufen es sofort.

export const DREDGE_PREFIX = 'bagger:';

/** Zieltiefe eines Platzes, wenn sein Steg ausgebaggert wird (0: Baggern ändert hier nichts). */
export function dredgeTarget(rules, berth) {
  const d = rules?.dredge;
  if (!d || !berth?.jetty || berth.reserved || berth.raft) return 0;
  if (d.kinds && !d.kinds.includes(berth.kind)) return 0;
  return d.depth?.[berth.size] ?? 0;
}

/**
 * Stege, an denen dieses Boot einen freien Platz hätte, wenn der Steg ausgebaggert wäre (P29): Der Platz ist
 * frei und passt in allem außer der Tiefe. Für das Baumenü ("Boote fanden kein tiefes Wasser").
 */
export function dredgeWouldHelp(state, ctx, boat) {
  const d = ctx.rules.dredge;
  if (!d || !boat || boat.stationed || state.stage < (d.fromStage ?? 1)) return [];
  const fertig = new Set(dredgedJetties(state));
  const out = new Set();
  const lvl = waterLevel(ctx);
  const clr = ctx.rules.underKeelClearance ?? 0;
  for (const b of availableBerths(state, ctx)) {
    if (out.has(b.jetty) || fertig.has(b.jetty) || !isFree(state, b.id)) continue;
    const t = dredgeTarget(ctx.rules, b);
    if (!(t > 0)) continue;
    // Zu flach: immer (Passregel) oder heute bei Niedrigwasser
    const why = whyNotFit(boat, b, ctx.rules, state.stage);
    const heute = why === null && boat.draft + clr > berthDepth(b, state.stage) + lvl + 1e-9;
    if (why !== 'draft' && !heute) continue;
    // Passt in allem anderen, und ausgebaggert wäre genug Wasser (auch heute)
    if (whyNotFit(boat, { ...b, gebaggert: 99 }, ctx.rules, state.stage) || boat.draft + clr > t + lvl + 1e-9) continue;
    const h = hookWhyNotFit(state, ctx, boat, b);
    if (h && h !== 'niedrigwasser') continue;
    out.add(b.jetty);
  }
  return [...out].sort();
}

/**
 * Wasserstand gegenüber Mittelwasser in Metern, höchstens 0 (P29: Niedrigwasser bei starkem Westwind,
 * features/baggern.js setzt ctx.waterLevel jeden Tag aus dem Wetter). Gilt für neue Zuweisungen über den
 * Hook 'fit' (Grund 'niedrigwasser'), nicht für die Passregel selbst: Beim Laden muss niemand umziehen.
 */
export function waterLevel(ctx) {
  return Math.min(0, Number(ctx?.waterLevel) || 0);
}

/** Ausgebaggerte Stege laut Spielstand. */
export function dredgedJetties(state) {
  const out = [];
  for (const k of Object.keys(state?.buildings || {})) if (k.startsWith(DREDGE_PREFIX) && state.buildings[k]) out.push(k.slice(DREDGE_PREFIX.length));
  return out.sort();
}

/** Tiefe aus dem Spielstand an die Plätze tragen (berth.gebaggert). Gibt true zurück, wenn sich etwas änderte. */
export function syncDredge(state, ctx) {
  const stege = dredgedJetties(state);
  const key = stege.join(',');
  if (ctx._dredgeKey === key && ctx._dredgeState === state) return false;
  ctx._dredgeKey = key;
  ctx._dredgeState = state;
  const set = new Set(stege);
  for (const b of ctx.berths) {
    const t = set.has(b.jetty) ? dredgeTarget(ctx.rules, b) : 0;
    if (t > 0) b.gebaggert = t;
    else delete b.gebaggert;
  }
  return true;
}
